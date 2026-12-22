// REDE: leva as mensagens do jogo. Movimento e tiros vão em binário; eventos raros vão em JSON. Dois caminhos:
// 1. Direto (padrão): quem cria a sala roda a partida (sala.js) e os outros se ligam nele por WebRTC. O salas.php só apresenta um ao outro.
// 2. Servidor (servidor.php): por WebSocket. Vale quando a página tem <meta name="servidor"> preenchido.
class Relogio { // descobre a diferença entre o relógio de quem envia e o nosso, e quanto a chegada oscila
  constructor() { this.dif = null; this.osc = 0; }
  chega(t) { const d = performance.now() - t; if (this.dif === null || d < this.dif || Math.abs(d - this.dif) > 2000) this.dif = d; else this.dif += (d - this.dif) * .002; this.osc += (Math.min(200, d - this.dif) - this.osc) * .08; }
  hora(passo) { return performance.now() - this.dif - Math.min(220, passo * 1.1 + this.osc * 2); } // o menor atraso que ainda dá movimento liso
}
class Trilha { // últimas posições recebidas; devolve a posição em um instante qualquer
  constructor(giro) { this.q = []; this.giro = giro; } // giro: índice do ângulo, ou -1
  poe(t, v) { const q = this.q, u = q[q.length - 1]; if (u && t <= u.t) return; if (u && t - u.t > 180) q.push({ t: t - 40, v: u.v }); q.push({ t, v }); if (q.length > 12) q.shift(); }
  em(t) {
    const q = this.q, n = q.length; if (!n) return null; let i = n - 1; while (i > 0 && q[i].t > t) i--; const a = q[i], b = q[i + 1];
    if (!b) { const p = q[n - 2]; if (!p || t < a.t || n < 2) return a.v; const k = Math.min(80, t - a.t) / Math.max(20, a.t - p.t); return this.mistura(p.v, a.v, 1 + k); } // pacote atrasou: segue reto por até 80 ms
    return this.mistura(a.v, b.v, Math.max(0, (t - a.t) / (b.t - a.t)));
  }
  mistura(a, b, k) { if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 4) return b; const r = b.slice(); for (let i = 0; i < 3; i++) r[i] = a[i] + (b[i] - a[i]) * k; const g = this.giro; if (g >= 0) { let d = b[g] - a[g]; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; r[g] = a[g] + d * Math.min(k, 1); } return r; }
}
const rede = (() => {
  const SERV = document.querySelector('meta[name=servidor]')?.content || '', DIRETO = !SERV, MAX = 4, ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
  let ws = null, H = {}, indo = null, sala = null, meu = null, pc0 = null, canais = null, ocupado = 0, passo = null, credencial = null, ouvido = 0; const cli = new Set(), rel = new Relogio(), volta = Math.PI * 2, i16 = v => Math.max(-32768, Math.min(32767, Math.round(v * 100)));
  const giro = y => Math.round(((y % volta) + volta) % volta / volta * 65535), dorme = ms => new Promise(r => setTimeout(r, ms));
  function manda(d) {
    if (sala) { if (typeof d == 'string') sala.evento(meu, JSON.parse(d)); else sala.binario(meu, d); return; }
    if (canais) { const c = typeof d == 'string' ? canais.ev : canais.mov; if (c && c.readyState == 'open') c.send(d); return; } if (ws && ws.readyState == 1) ws.send(d);
  }
  function recebe(e) {
    ouvido = performance.now(); if (typeof e.data == 'string') { const m = JSON.parse(e.data); if (m.t == 'entrou') { eu.sala = m.sala; eu.id = m.id; rel.dif = null; ocupado = 0; } H.evento(m); return; }
    const d = new DataView(e.data), k = d.getUint8(0);
    if (k == 4) { const p = (performance.now() - d.getUint32(1, true)) | 0; eu.ping = eu.ping ? Math.round(eu.ping * .7 + p * .3) : p; return; }
    if (!eu.sala) return;
    if (k == 1) H.jogador(d.getUint8(1), d.getUint32(2, true), [d.getInt16(6, true) / 100, d.getInt16(8, true) / 100, d.getInt16(10, true) / 100, d.getUint16(12, true) / 65535 * volta, d.getInt8(14) / 90, d.getUint8(15), d.getUint8(16)]);
    if (k == 2) H.disparo(d.getUint8(1), d.getUint8(2), d.getInt16(3, true) / 100, d.getInt16(5, true) / 100, d.getInt16(7, true) / 100, d.getUint16(9, true) / 65535 * volta, d.getInt8(11) / 90);
    if (k == 3) { const t = d.getUint32(1, true), l = []; for (let i = 0, o = 6; i < d.getUint8(5); i++, o += 10) l.push([d.getUint16(o, true), d.getUint8(o + 2), d.getInt16(o + 3, true) / 100, d.getInt16(o + 5, true) / 100, d.getInt16(o + 7, true) / 100, d.getUint8(o + 9)]); rel.chega(t); H.monstros(t, l); }
  }
  // ---------- caminho 2: servidor ----------
  function conecta() {
    if (DIRETO) { if (location.protocol.startsWith('http')) return Promise.resolve(true); H.evento({ t: 'erro', m: 'Para jogar em equipe, abra o jogo pelo site (ou ligue o iniciar.bat e use o endereço que ele mostra).' }); return Promise.resolve(false); }
    if (ws && ws.readyState == 1) return Promise.resolve(true); if (indo) return indo;
    return indo = new Promise(ok => {
      const fim = v => { indo = null; ok(v); };
      ws = new WebSocket(SERV[0] == '/' ? (location.protocol == 'https:' ? 'wss://' : 'ws://') + location.host + SERV : SERV); ws.binaryType = 'arraybuffer'; ws.onmessage = recebe; ws.onopen = () => fim(true);
      ws.onclose = () => { ws = null; eu.sala = null; eu.ping = 0; H.evento({ t: 'caiuRede', m: 'A conexão com o servidor caiu.' }); fim(false); };
    });
  }
  // ---------- caminho 1: direto ----------
  async function api(m, o = {}) { const r = await fetch('salas.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m), ...o }), j = await r.json().catch(() => ({ erro: 'O site não respondeu direito. Tente de novo.' })); if (j.erro) throw Object.assign(Error(j.erro), { st: r.status }); return j; }
  const reune = pc => new Promise(ok => { // espera os endereços da conexão, sem enrolar: o público basta
    if (pc.iceGatheringState == 'complete') return ok(); setTimeout(ok, 3000); pc.addEventListener('icecandidate', e => { if (!e.candidate) ok(); else if (e.candidate.type == 'srflx') setTimeout(ok, 350); });
  });
  const aviso = m => H.evento({ t: 'aviso', m });
  function encerra() { // fecha tudo do modo direto
    ocupado = 0; if (passo) passo.terminate(); passo = null; if (sala && credencial) api({ t: 'fecha', ...credencial }, { keepalive: true }).catch(() => { }); credencial = null; sala = null; for (const c of cli) c.pc.close(); cli.clear(); canais = null; if (pc0) pc0.close(); pc0 = null; eu.sala = null; eu.ping = 0;
  }
  async function hospeda(m) {
    const vez = ocupado = Date.now(); aviso('Criando a sala…'); const s = await api({ t: 'cria' }); if (vez != ocupado) return; credencial = s; sala = new Sala(s.sala, m.dif, MAX);
    // o microtask evita que uma resposta chegue no meio do código que fez o pedido
    meu = { manda: d => queueMicrotask(() => { if (sala) recebe({ data: d }); }) }; let ant = performance.now(), prox = 0, lendo = false;
    // o relógio fica em um worker: assim a partida continua para os outros se o anfitrião trocar de aba
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'])); passo = new Worker(url); URL.revokeObjectURL(url);
    passo.onmessage = () => {
      const t = performance.now(); if (!sala) return; sala.tick(Math.min(.1, (t - ant) / 1000)); ant = t; for (const c of cli) if (t - c.visto > 15000) tira(c);
      if (t > prox && !lendo) { prox = t + (sala.jog.size >= MAX ? 6000 : 1500); lendo = true; api({ t: 'le', ...s, info: { aberta: m.aberta !== false, n: sala.jog.size, dif: sala.dif, nome: sala.jog.get(0)?.nome } }).then(r => { for (const x of r.m) atende(x, s); }, () => { }).finally(() => { lendo = false; }); }
    };
    sala.evento(meu, m);
  }
  const tira = c => { if (!cli.delete(c)) return; c.pc.close(); if (sala) sala.sai(c); };
  async function atende(x, s) { // alguém quer entrar
    if (cli.size >= 8) return; const pc = new RTCPeerConnection(ICE), c = { pc, visto: performance.now() + 15000, ev: null, mov: null }; cli.add(c);
    c.manda = d => { const k = typeof d == 'string' ? c.ev : c.mov; if (k && k.readyState == 'open' && (k == c.ev || k.bufferedAmount < 20000)) k.send(d); };
    pc.ondatachannel = e => { const k = e.channel; if (k.label != 'ev' && k.label != 'mov') return; c[k.label] = k; k.binaryType = 'arraybuffer'; k.onclose = () => tira(c); k.onmessage = e => { if (!sala || !cli.has(c)) return; c.visto = performance.now(); try { if (typeof e.data == 'string') { if (e.data.length < 8192) sala.evento(c, JSON.parse(e.data)); } else if (e.data.byteLength && e.data.byteLength < 64) sala.binario(c, e.data); } catch (x) { console.warn('Mensagem recusada', x); tira(c); } }; };
    pc.onconnectionstatechange = () => { if (pc.connectionState == 'failed') tira(c); };
    try { await pc.setRemoteDescription(JSON.parse(x.d)); await pc.setLocalDescription(await pc.createAnswer()); await reune(pc); await api({ t: 'manda', ...s, para: x.de, d: JSON.stringify(pc.localDescription) }); } catch (e) { tira(c); }
  }
  async function visita(m) {
    const vez = ocupado = Date.now(), vale = () => vez == ocupado; aviso('Procurando a sala…'); const s = await api({ t: 'entra', sala: m.sala }); if (!vale()) return; aviso('Ligando você a quem criou a sala…');
    const pc = pc0 = new RTCPeerConnection(ICE), ev = pc.createDataChannel('ev'), mov = pc.createDataChannel('mov', { ordered: false, maxRetransmits: 0 }); canais = { ev, mov }; let dentro = false, veio = false;
    const caiu = t => { if (pc0 != pc) return; const j = !!eu.sala; encerra(); H.evento({ t: j ? 'caiuRede' : 'erro', m: t }); };
    for (const k of [ev, mov]) { k.binaryType = 'arraybuffer'; k.onmessage = recebe; k.onclose = () => caiu('Quem criou a sala saiu, ou a conexão caiu.'); k.onopen = () => { if (ev.readyState == 'open' && mov.readyState == 'open' && !dentro) { dentro = true; ouvido = performance.now(); manda(JSON.stringify(m)); } }; }
    pc.onconnectionstatechange = () => { if (pc.connectionState == 'failed') caiu('As redes não deixaram ligar vocês dois direto. Tente outra rede; teste.html mostra como está a sua.'); };
    const cuida = setInterval(() => { if (pc0 != pc) clearInterval(cuida); else if (dentro && performance.now() - ouvido > 10000) caiu('A conexão com quem criou a sala caiu.'); }, 1000);
    await pc.setLocalDescription(await pc.createOffer()); await reune(pc); await api({ t: 'manda', ...s, para: 0, d: JSON.stringify(pc.localDescription) });
    const ate = Date.now() + 30000; while (vale() && !dentro && Date.now() < ate) { if (!veio) for (const x of (await api({ t: 'le', ...s })).m) { veio = true; await pc.setRemoteDescription(JSON.parse(x.d)); } await dorme(700); }
    if (vale() && !dentro) caiu(veio ? 'As redes não deixaram ligar vocês dois direto. Tente outra rede; teste.html mostra como está a sua.' : 'Quem criou a sala não respondeu. Peça para conferir se o jogo ainda está aberto.');
  }
  addEventListener('pagehide', () => { if (sala || pc0) encerra(); });
  setInterval(() => { if (sala) return; const b = new DataView(new ArrayBuffer(7)); b.setUint8(0, 4); b.setUint32(1, performance.now(), true); b.setUint16(5, eu.ping, true); manda(b.buffer); }, 1000);
  const eu = {
    sala: null, id: 0, ping: 0, direto: DIRETO, conecta, get anfitriao() { return !!sala; }, get ligada() { return !!ws && ws.readyState == 1; }, ouve: h => { H = h; }, horaMonstros: () => rel.hora(50),
    envia(m) {
      if (DIRETO && m.t == 'entra') { if (ocupado) return; (m.sala ? visita(m) : hospeda(m)).catch(e => { encerra(); H.evento({ t: 'erro', m: e.message }); }); return; }
      if (DIRETO && m.t == 'lista') { if (!ocupado) api(m).then(r => H.evento({ t: 'salas', l: r.l }), () => H.evento({ t: 'salas', l: null })); return; }
      if (DIRETO && m.t == 'sai') { encerra(); return; } manda(JSON.stringify(m));
    },
    estado(J, caido) { const b = new DataView(new ArrayBuffer(16)); b.setUint8(0, 1); b.setUint32(1, performance.now(), true); b.setInt16(5, i16(J.x), true); b.setInt16(7, i16(J.y), true); b.setInt16(9, i16(J.z), true); b.setUint16(11, giro(J.yaw), true); b.setInt8(13, Math.round(J.pit * 90)); b.setUint8(14, J.arma | (caido ? 4 : 0)); b.setUint8(15, Math.min(255, Math.ceil(J.hp))); manda(b.buffer); },
    tiro(arma, x, y, z, yaw, pit) { const b = new DataView(new ArrayBuffer(11)); b.setUint8(0, 2); b.setUint8(1, arma); b.setInt16(2, i16(x), true); b.setInt16(4, i16(y), true); b.setInt16(6, i16(z), true); b.setUint16(8, giro(yaw), true); b.setInt8(10, Math.round(pit * 90)); manda(b.buffer); },
  };
  return eu;
})();
