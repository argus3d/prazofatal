// REDE: conversa com o servidor PHP por WebSocket. Movimento e tiros vão em binário; eventos raros vão em JSON.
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
  let ws = null, H = {}, indo = null; const rel = new Relogio(), volta = Math.PI * 2, i16 = v => Math.max(-32768, Math.min(32767, Math.round(v * 100)));
  const giro = y => Math.round(((y % volta) + volta) % volta / volta * 65535), manda = d => { if (ws && ws.readyState == 1) ws.send(d); };
  function recebe(e) {
    if (typeof e.data == 'string') { const m = JSON.parse(e.data); if (m.t == 'entrou') { eu.sala = m.sala; eu.id = m.id; rel.dif = null; } H.evento(m); return; }
    const d = new DataView(e.data), k = d.getUint8(0);
    if (k == 4) { const p = (performance.now() - d.getUint32(1, true)) | 0; eu.ping = eu.ping ? Math.round(eu.ping * .7 + p * .3) : p; return; }
    if (!eu.sala) return;
    if (k == 1) H.jogador(d.getUint8(1), d.getUint32(2, true), [d.getInt16(6, true) / 100, d.getInt16(8, true) / 100, d.getInt16(10, true) / 100, d.getUint16(12, true) / 65535 * volta, d.getInt8(14) / 90, d.getUint8(15), d.getUint8(16)]);
    if (k == 2) H.disparo(d.getUint8(1), d.getUint8(2), d.getInt16(3, true) / 100, d.getInt16(5, true) / 100, d.getInt16(7, true) / 100, d.getUint16(9, true) / 65535 * volta, d.getInt8(11) / 90);
    if (k == 3) { const t = d.getUint32(1, true), l = []; for (let i = 0, o = 6; i < d.getUint8(5); i++, o += 10) l.push([d.getUint16(o, true), d.getUint8(o + 2), d.getInt16(o + 3, true) / 100, d.getInt16(o + 5, true) / 100, d.getInt16(o + 7, true) / 100, d.getUint8(o + 9)]); rel.chega(t); H.monstros(t, l); }
  }
  function conecta() {
    if (ws && ws.readyState == 1) return Promise.resolve(true); if (indo) return indo;
    return indo = new Promise(ok => {
      const fim = v => { indo = null; ok(v); }; const fora = document.querySelector('meta[name=servidor]')?.content; if (!location.host && !fora) { H.evento({ t: 'erro', m: 'Para jogar em equipe, ligue o servidor (iniciar.bat) e abra o endereço que ele mostra.' }); fim(false); return; }
      ws = new WebSocket(fora || (location.protocol == 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); ws.binaryType = 'arraybuffer'; ws.onmessage = recebe; ws.onopen = () => fim(true);
      ws.onclose = () => { ws = null; eu.sala = null; eu.ping = 0; H.evento({ t: 'caiuRede' }); fim(false); };
    });
  }
  setInterval(() => { const b = new DataView(new ArrayBuffer(7)); b.setUint8(0, 4); b.setUint32(1, performance.now(), true); b.setUint16(5, eu.ping, true); manda(b.buffer); }, 1000);
  const eu = {
    sala: null, id: 0, ping: 0, conecta, get ligada() { return !!ws && ws.readyState == 1; }, ouve: h => { H = h; }, envia: m => manda(JSON.stringify(m)), horaMonstros: () => rel.hora(50),
    estado(J, caido) { const b = new DataView(new ArrayBuffer(16)); b.setUint8(0, 1); b.setUint32(1, performance.now(), true); b.setInt16(5, i16(J.x), true); b.setInt16(7, i16(J.y), true); b.setInt16(9, i16(J.z), true); b.setUint16(11, giro(J.yaw), true); b.setInt8(13, Math.round(J.pit * 90)); b.setUint8(14, J.arma | (caido ? 4 : 0)); b.setUint8(15, Math.min(255, Math.ceil(J.hp))); manda(b.buffer); },
    tiro(arma, x, y, z, yaw, pit) { const b = new DataView(new ArrayBuffer(11)); b.setUint8(0, 2); b.setUint8(1, arma); b.setInt16(2, i16(x), true); b.setInt16(4, i16(y), true); b.setInt16(6, i16(z), true); b.setUint16(8, giro(yaw), true); b.setInt8(10, Math.round(pit * 90)); manda(b.buffer); },
  };
  return eu;
})();
