// SALA: a partida rodando no navegador de quem criou a sala. É a versão JS de src/Sala.php e fala o mesmo protocolo,
// então jogo.js não sabe a diferença. Colisão e caminho vêm do mapa.js. Mudou regra aqui? Mude também no PHP.
class Sala {
  constructor(codigo, dif, max) { this.codigo = codigo; this.dif = Math.max(0, Math.min(2, dif | 0)); this.max = max; this.jog = new Map(); this.prox = 1; this.zera(); }
  zera() {
    this.bichos = new Map(); this.itens = new Map(); this.abertas = new Set(); this.quebrados = new Set(); this.atrasados = []; this.chefe = null; this.maq = maquinas.map(() => 0); this.fundos = estudios.map((e, i) => i); this.tempo = this.tCampo = this.tPlacar = 0; this.t0 = performance.now() >>> 0;
    this.preso = this.chave = this.cracha = this.venceu = this.fim = this.armario = false;
    for (const a of [...MONSTROS, ...(this.dif == 2 ? MONSTROS_SENIOR : [])]) this.bicho(...a); for (const [k, x, z, y] of COISAS) this.itens.set(this.prox++, { k, x, z, y: y ?? terreno(x, z), volta: 0, mapa: true });
  }
  // ---------- rede ----------
  todos(e, menos) { const s = JSON.stringify(e); for (const j of this.jog.values()) if (j != menos) j.manda(s); }
  bin(d, menos) { for (const j of this.jog.values()) if (j != menos) j.manda(d); }
  estado() {
    return { t: this.t0, dif: this.dif, tempo: this.tempo, itens: [...this.itens].filter(([, i]) => !i.volta).map(([id, i]) => [id, i.k, i.x, i.z, i.y]), portas: [...this.abertas], quebrados: [...this.quebrados], chave: this.chave, cracha: this.cracha, venceu: this.venceu, preso: this.preso, fundos: this.fundos, maq: this.maq.map(t => Math.max(0, t - this.tempo)), jog: [...this.jog.values()].map(j => [j.id, j.nome]) };
  }
  entra(c, m) {
    if (this.jog.has(c.id)) return; if (m.h !== assinatura()) { c.manda(JSON.stringify({ t: 'erro', m: 'Vocês estão com versões diferentes do jogo. Os dois precisam recarregar a página.' })); return; }
    if (this.jog.size >= this.max) { c.manda(JSON.stringify({ t: 'erro', m: 'Essa sala está cheia.' })); return; }
    let id = 0; while (this.jog.has(id)) id++; c.id = id; c.nome = String(m.nome ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 14) || 'Estagiário'; c.pts = c.mortes = c.ping = 0; this.limpa(c); if (this.fim) this.reinicia(c); this.jog.set(id, c);
    c.manda(JSON.stringify({ t: 'entrou', id, sala: this.codigo, estado: this.estado() })); this.todos({ t: 'chegou', id, nome: c.nome }, c);
  }
  sai(c) { if (this.jog.get(c.id) != c) return; this.jog.delete(c.id); this.todos({ t: 'saiu', id: c.id }); this.confereFim(); }
  limpa(c) { Object.assign(c, { x: INICIO.x, y: INICIO.y, z: INICIO.z, vivo: true, pronto: false, folego: 600 }); }
  reinicia(por) { this.zera(); for (const j of this.jog.values()) { this.limpa(j); j.pts = j.mortes = 0; } this.todos({ t: 'comeca', por: por.nome, estado: this.estado() }); }
  binario(c, buf) { // repassa na hora, sem esperar o próximo passo
    const d = new DataView(buf), k = d.getUint8(0), n = buf.byteLength, dentro = this.jog.get(c.id) == c;
    if (k == 4 && n == 7) { c.ping = d.getUint16(5, true); c.manda(buf); return; } if (!dentro) return;
    const com = () => { const r = new Uint8Array(n + 1); r[0] = k; r[1] = c.id; r.set(new Uint8Array(buf, 1), 2); return r.buffer; };
    if (k == 1 && n == 16) { if (c.vivo) { c.x = d.getInt16(5, true) / 100; c.y = d.getInt16(7, true) / 100; c.z = d.getInt16(9, true) / 100; } c.pronto = true; this.bin(com(), c); }
    else if (k == 2 && n == 11 && c.vivo) { this.bin(com(), c); for (const b of this.bichos.values()) if (b.est == 'quieto' && Math.hypot(b.x - c.x, b.z - c.z) < 7 && ve(b, b.y + .8, c, c.y + 1.6)) b.est = 'caça'; }
  }
  evento(c, e) {
    if (!e || typeof e != 'object') return; if (e.t == 'entra') { this.entra(c, e); return; } if (this.jog.get(c.id) != c) return;
    if (e.t == 'reinicia') { if (this.fim) this.reinicia(c); return; } if (this.fim) return; const i = Number.isInteger(e.i) ? e.i : -1, perto = (o, r) => Math.hypot(o.x - c.x, o.z - c.z) <= r;
    switch (e.t) {
      case 'h': if (!c.vivo || !Array.isArray(e.l)) return;
        for (const g of e.l.slice(0, 40)) { const b = Array.isArray(g) && this.bichos.get(g[0]); if (!b || !perto(b, 45)) continue; const d = Math.min(100, Math.max(0, +g[1] || 0), c.folego); c.folego -= d; this.fere(b, d, +g[2] || 0, +g[3] || 0, c); } return;
      case 'pega': { const it = this.itens.get(i); if (!it || it.volta || !c.vivo || !perto(it, 3) || it.k == 'cafeteira' || it.k == 'lancador') return;
        if (it.mapa && CONSUMO.includes(it.k)) it.volta = this.tempo + 25; else this.itens.delete(i); this.todos({ t: 'pegou', i, por: c.id }); if (it.k == 'chave' || it.k == 'cracha') { this[it.k] = true; this.todos({ t: it.k, por: c.id }); this.onda(it.k); } return; }
      case 'porta': { const p = portas.find(p => p.nome === e.n); if (!p || this.abertas.has(p.nome) || !perto(p, 4) || (p.nome == 'servidor' && !this.chave) || (p.nome == 'estudio' && (!this.cracha || this.preso))) return;
        if (p.nome == 'saida') { if (this.venceu) this.acaba(true); return; } this.abertas.add(p.nome); this.depois(.5, () => { if (this.abertas.has(p.nome)) p.c.on = false; }); this.todos({ t: 'porta', n: p.nome }, c); return; }
      case 'quebra': if (!alvos[i] || this.quebrados.has(i)) return; this.quebrados.add(i); this.todos({ t: 'quebra', i }, c); return;
      case 'maq': if (!(this.maq[i] <= this.tempo)) return; this.maq[i] = this.tempo + CAFE_ESPERA; this.todos({ t: 'maq', i, por: c.id }); return;
      case 'fundo': if (this.fundos[i] === undefined) return; this.fundos[i] = (this.fundos[i] + 1) % 4; this.todos({ t: 'fundo', i, f: this.fundos[i] }); return;
      case 'armario': if (!this.armario) { this.armario = true; this.item('lancador', -3.7, 12.1); this.item('panetone', -3.7, 11.3); } return;
      case 'pts': c.pts = Math.max(0, Math.min(999999, e.p | 0)); return;
      case 'cai': if (!c.vivo) return; c.vivo = false; this.todos({ t: 'caiu', id: c.id }); this.confereFim();
        this.depois(6, () => { if (this.jog.get(c.id) != c || c.vivo) return; this.limpa(c); c.manda(JSON.stringify({ t: 'renasce' })); });
    }
  }
  depois(s, f) { this.atrasados.push([this.tempo + s, f]); }
  confereFim() { if (this.jog.size && !this.fim && ![...this.jog.values()].some(j => j.vivo)) this.acaba(false); }
  placar() { return [...this.jog.values()].map(j => [j.id, j.pts, j.mortes, j.ping]); }
  acaba(v) { this.fim = true; this.todos({ t: 'fim', v, tempo: this.tempo, placar: this.placar() }); }
  // ---------- jogo ----------
  bicho(tipo, x, z, acorda) {
    const T = TIPOS[tipo], id = this.prox++ & 0xffff, hp = T.hp * DIF[this.dif].hp, b = { id, tipo, n: Object.keys(TIPOS).indexOf(tipo), T, x, y: terreno(x, z) + (T.voa ? 1.3 : 0), z, hp, max: hp, est: acorda ? 'caça' : 'quieto', t: 0, cd: rnd(.5, 1.5), f: rnd(9), s: rnd(TAU), fase: 0, rep: 0, q: 0, alvo: null, ve: false, tve: rnd(.15) }; this.bichos.set(id, b); return b;
  }
  item(k, x, z) { const id = this.prox++, y = terreno(x, z); this.itens.set(id, { k, x, z, y, volta: 0 }); this.todos({ t: 'item', i: [id, k, x, z, y] }); }
  onda(n) { for (const [t, x, z, d = 0] of ONDAS[n]) { this.todos({ t: 'portal', x, z, d }); this.depois(d + .54, () => this.bicho(t, x, z, true)); } }
  fere(b, d, fx, fz, por) {
    b.hp -= d / (1 + .35 * (this.jog.size - 1)); if (b.est == 'quieto') { b.est = 'caça'; this.todos({ t: 'voz', b: b.id }); } // mais gente na sala, monstros mais duros
    if (b.hp > 0) { if (rnd() < (b.tipo == 'chefe' ? .04 : .55)) { b.est = 'dor'; b.t = .22; const n = Math.hypot(fx, fz) || 1; anda(b, fx / n * .15, fz / n * .15, b.T.r, 1, .4); } return; }
    if (!this.bichos.delete(b.id)) return; if (por) por.mortes++; this.todos({ t: 'morreu', b: b.id, por: por ? por.id : -1 });
    if (b.tipo == 'chefe') { this.venceu = true; this.tranca(false); this.todos({ t: 'venceu' }); for (const o of [...this.bichos.values()]) if (naSala(o.x, o.z)) this.fere(o, 9999, 0, 0); this.onda('vitoria'); } else if (por && rnd() < .5) this.item(['grampos', 'graos', 'cafe'][rnd(3) | 0], b.x, b.z);
  }
  tranca(v) { this.preso = v; this.abertas[v ? 'delete' : 'add']('estudio'); portas.find(p => p.nome == 'estudio').c.on = v; } // galpão do Seu Chico
  dispara(e, j, ang = 0) { const y = e.y + e.T.h * .5, a = j.x - e.x, b = j.y + 1.15 - y, c = j.z - e.z, k = e.T.vt / (Math.hypot(a, b, c) || 1), co = Math.cos(ang), s = Math.sin(ang); this.todos({ t: 'tiro', b: e.n, p: [e.x, y, e.z, (a * co - c * s) * k, b * k, (a * s + c * co) * k].map(v => +v.toFixed(2)) }); }
  pensa(e, dt) {
    const T = e.T, chefe = e.tipo == 'chefe', bug = e.tipo == 'bug'; let j = null, m = 1e9; for (const o of this.jog.values()) if (o.vivo && o.pronto) { const k = Math.hypot(o.x - e.x, o.z - e.z) + Math.abs(o.y - e.y) * .5; if (k < m) { m = k; j = o; } }
    e.t -= dt; e.f += dt; if (!j) { e.q = 0; return; } const dx = j.x - e.x, dz = j.z - e.z, d = Math.hypot(dx, dz) || .01; let novo = false;
    if ((e.tve -= dt) < 0 || e.alvo != j) { e.tve = .15; e.alvo = j; novo = true; e.ve = d < (chefe ? 40 : 16) && ve(e, e.y + T.h * (e.est == 'quieto' ? .7 : .6), j, j.y + 1.4); }
    if (chefe && (e.papo = (e.papo ?? 8) - dt) < 0) { e.papo = rnd(9, 14); this.todos({ t: 'chico', i: rnd(CHICO.provoca.length) | 0 }); }
    e.q = 0; if (e.est == 'quieto') { if (novo && d < 15 && e.ve) { e.est = 'caça'; e.cd = rnd(.6, 1.6); this.todos({ t: 'voz', b: e.id }); } e.q = Math.sin(e.f * 3) > 0 ? 1 : 0; return; }
    if (e.est == 'dor') { e.q = 3; if (e.t <= 0) e.est = 'caça'; }
    else if (e.est == 'ataque') {
      e.q = 2; if (e.t <= 0) {
        if (bug) { if (d < 1.5 && Math.abs(j.y - e.y) < 1.2) j.manda(JSON.stringify({ t: 'morde', d: T.dano })); }
        else if (chefe) { const n = e.hp < e.max * .35 ? 3 : e.hp < e.max * .7 ? 2 : 1; for (let i = -n; i <= n; i++) this.dispara(e, j, i * .2); if (e.rep > 0) { e.rep--; e.t = .38; return; } }
        else { this.dispara(e, j, rnd(-.04, .04)); if (e.tipo == 'impressora') { this.dispara(e, j, .13); this.dispara(e, j, -.13); } }
        e.est = 'caça'; e.cd = bug ? .7 : chefe ? rnd(1.1, 1.9) : rnd(1.6, 3);
      }
    } else {
      e.cd -= dt; e.q = (e.f * (T.voa ? 9 : 5) | 0) % 2; const v = e.ve, min = bug ? .95 : chefe ? 3 : 3.2;
      if (bug && d < 1.25 && e.cd <= 0) { e.est = 'ataque'; e.t = .22; } else if (T.alc && v && d < T.alc && e.cd <= 0) { e.est = 'ataque'; e.t = chefe ? .55 : .45; e.rep = e.hp < e.max * .5 ? 1 : 0; if (rnd() < .5) this.todos({ t: 'voz', b: e.id }); }
      if (d > min || !v) { const r = v && d < 2.2 ? [dx / d, dz / d] : rumo(e.x, e.z, T.voa) || (v ? [dx / d, dz / d] : null); if (r) { const s = T.vel * (chefe && e.hp < e.max * .35 ? 1.6 : 1) * dt, l = T.voa ? Math.sin(e.f * 2 + e.s) * .6 : 0; if (!anda(e, (r[0] - r[1] * l) * s, (r[1] + r[0] * l) * s, chefe ? .4 : .22, T.voa ? .5 : 1, .4)) anda(e, r[0] * s, r[1] * s, .15, .6, .4); } }
      else { const l = Math.sin(e.f * .8 + e.s) > 0 ? 1 : -1; anda(e, -dz / d * l * T.vel * .55 * dt, dx / d * l * T.vel * .55 * dt, .3, 1, .4); }
      if (chefe) { const f = e.hp < e.max * .35 ? 2 : e.hp < e.max * .7 ? 1 : 0; if (f > e.fase) { e.fase = f; e.papo = 9; this.todos({ t: 'fase', f }); this.onda('fase' + f); for (const a of CHICO.ajuda) this.item(...a); } e.x = Math.min(e.x, CHICO.limite); }
    }
    for (const o of this.bichos.values()) if (o != e) { const a = e.x - o.x, b = e.z - o.z, r = T.r + o.T.r, k = Math.hypot(a, b); if (k < r && k > .01) anda(e, a / k * (r - k) * .3, b / k * (r - k) * .3, .2, .6, .4); }
    const g = T.voa ? Math.min(0, terreno(e.x, e.z)) + 1.5 + Math.sin(e.f * 2.4 + e.s) * .22 : chao(e.x, e.y, e.z, .1, .4); e.y += (g - e.y) * Math.min(1, dt * 12);
  }
  tick(dt) {
    if (this.fim) return; this.tempo += dt; const vivos = [...this.jog.values()].filter(j => j.vivo && j.pronto); for (const j of this.jog.values()) j.folego = Math.min(600, j.folego + 400 * dt);
    const ja = this.atrasados.filter(a => a[0] <= this.tempo); if (ja.length) { this.atrasados = this.atrasados.filter(a => a[0] > this.tempo); for (const a of ja) a[1](); }
    for (const [id, i] of this.itens) if (i.volta && i.volta <= this.tempo) { i.volta = 0; this.todos({ t: 'item', i: [id, i.k, i.x, i.z, i.y] }); }
    if (!this.chefe && vivos.some(j => j.x < -.4 && j.z > 0 && j.z < 7.6)) { this.chefe = this.bicho('chefe', CHICO.x, CHICO.z, true); this.chefe.cd = 1.8; this.tranca(true); this.todos({ t: 'chefe', b: this.chefe.id }); }
    if (vivos.length && (this.tCampo -= dt) < 0) { this.tCampo = .25; calculaCampo(vivos[0].x, vivos[0].z, vivos.slice(1)); } for (const b of [...this.bichos.values()]) this.pensa(b, dt);
    if ((this.tPlacar -= dt) < 0) { this.tPlacar = 1; this.todos({ t: 'placar', j: this.placar() }); }
    const l = [...this.bichos.values()].slice(0, 110), d = new DataView(new ArrayBuffer(6 + l.length * 10)); d.setUint8(0, 3); d.setUint32(1, performance.now(), true); d.setUint8(5, l.length);
    l.forEach((b, i) => { const o = 6 + i * 10; d.setUint16(o, b.id, true); d.setUint8(o + 2, b.n | b.q << 2 | (b.est == 'quieto' ? 0 : 32)); d.setInt16(o + 3, Math.round(b.x * 100), true); d.setInt16(o + 5, Math.round(b.y * 100), true); d.setInt16(o + 7, Math.round(b.z * 100), true); d.setUint8(o + 9, Math.max(1, Math.min(255, b.hp / b.max * 255 | 0))); }); this.bin(d.buffer);
  }
}
