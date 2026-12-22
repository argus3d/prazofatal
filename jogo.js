// JOGO: jogador, monstros, armas, objetivos e telas.
// Sozinho, tudo roda aqui. Em grupo (rede.sala), o servidor PHP manda nos monstros, itens e portas; aqui ficam seu movimento, mira e vida.
{
const $ = id => document.getElementById(id), calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NOMES = { bug: 'Bug', relogio: 'Prazo', impressora: 'Impressora', chefe: 'Seu Chico' };
const ARMAS = [
  { nome: 'Grampeador', cad: .2, dano: 11, n: 1, esp: .012, max: 200, som: 'grampo' },
  { nome: 'Cafeteira', cad: .8, dano: 9, n: 8, esp: .075, max: 50, som: 'cafe' },
  { nome: 'Lança-panetone', cad: .9, dano: 90, max: 20, som: 'lanca' },
];
const FALAS = {
  mata: ['Bug resolvido.', 'Esse não passou na revisão.', 'Exportado com sucesso.', 'Arquivo excluído. Permanentemente.', 'Vai para a lixeira.', 'Prazo? Que prazo?', 'Ctrl Z não vai te salvar.', 'Feedback anotado.'],
  boom: ['Quem pediu panetone?', 'Com frutas cristalizadas!', 'Isso é que é impacto visual.'],
  dor: ['Isso vai para o RH!', 'Ai! Meu ombro de mouse!'], vidro: ['Desconta do patrimônio.', 'Já estava queimado.', 'Tela trincada é estilo.'],
};

// ---------- cena ----------
const ren = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false }); cena = new THREE.Scene(); cena.background = new THREE.Color('#10112a');
const cam = new THREE.PerspectiveCamera(74, 1, .04, 60); cam.rotation.order = 'YXZ';
const hemi = new THREE.HemisphereLight('#fffaf0', '#c9c4bc', .92), sol = new THREE.DirectionalLight('#fff3dc', .3), clarao = new THREE.PointLight('#ffb347', 0, 9, 1.4); sol.position.set(3, 8, 5); cena.add(hemi, sol, clarao);
montaMapa();
const og = $('over').getContext('2d'), cg = $('cara').getContext('2d'); let W = 320, H = 180;
function ajusta() { const w = innerWidth, h = Math.max(120, innerHeight - 76), k = Math.min(1, 380 / h); ren.setPixelRatio(1); ren.setSize(Math.round(w * k), Math.round(h * k), false); cam.aspect = w / h; cam.fov = w < h ? 88 : 74; cam.updateProjectionMatrix(); H = 180; W = Math.max(120, Math.round(180 * w / h)); $('over').width = W; $('over').height = H; }
addEventListener('resize', ajusta); ajusta();

// ---------- sprites e partículas ----------
const plano = new THREE.PlaneGeometry(1, 1); plano.translate(0, .5, 0); const planoC = new THREE.PlaneGeometry(1, 1);
const quadros = {}; for (const k in DESENHO) { const [w, h, f] = DESENHO[k]; quadros[k] = [0, 1, 2, 3, 4, 5].map(q => textura(w, h, contorno(f(q), w, h))); }
const icone = {}; for (const k in ITENS) icone[k] = textura(64, 64, contorno(ITENS[k], 64, 64)); for (const k in TIROS) icone[k] = textura(64, 64, TIROS[k]);
const sprite = (tex, geo, w, h) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaTest: .5, side: 2 })); m.scale.set(w, h, 1); cena.add(m); return m; };
const tira = m => { cena.remove(m); m.material.dispose(); };
const NP = 420, pinst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), NP), parts = [], M4 = new THREE.Matrix4(), cor = new THREE.Color(); pinst.frustumCulled = false; cena.add(pinst); let ip = 0;
for (let i = 0; i < NP; i++) { parts.push({ v: 0 }); pinst.setColorAt(i, cor.set('#fff')); pinst.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
function solta(x, y, z, c, n, f = 3, t = .05) { for (let i = 0; i < n; i++) { const p = parts[ip]; p.x = x; p.y = y; p.z = z; p.vx = rnd(-f, f); p.vy = rnd(-f * .3, f); p.vz = rnd(-f, f); p.v = p.v0 = rnd(.4, 1.1); p.t = t * rnd(.5, 1.4); pinst.setColorAt(ip, cor.set(Array.isArray(c) ? c[i % c.length] : c)); ip = (ip + 1) % NP; } pinst.instanceColor.needsUpdate = true; }

// ---------- estado ----------
let J, bichos = [], itens = [], tiros = [], efeitos = [], modo = 'inicio', dif = 1, tempo = 0, tCampo = 0, livre = false, tFala = 0, tMsg = 0, alerta = 0, mapaOn = false, tremor = 0, fl = 0, sens = 11, golpes = null, tEnvio = 0, tPts = 0, eu = null, placar = [];
let tMin = 0, auto = false; const mortos = new Set(); // no modo direto, retratos e eventos podem chegar fora de ordem
const colegas = new Map(), porId = new Map(); // outros jogadores e monstros da rede
const tecla = {}, toque = { mx: 0, mz: 0, on: false };
try { const s = JSON.parse(localStorage.getItem('prazofatal') || '{}'); if (s.sens) sens = +s.sens; if (s.nome) $('nome').value = s.nome; if (s.vol !== undefined) $('vol').value = s.vol; } catch (e) { } $('sens').value = sens; som.vol($('vol').value / 10);
const msg = (s, t = 4) => { $('msg').textContent = s; tMsg = t; };
const fala = (s, forca) => { if (Array.isArray(s)) s = s[rnd(s.length) | 0]; if (tFala > 0 && !forca) return; $('fala').textContent = s; tFala = 3; som.fala(s); J.riso = 1.5; };

function bicho(tipo, x, z, acorda) {
  const T_ = TIPOS[tipo], e = { tipo, T: T_, x, z, y: terreno(x, z), hp: T_.hp * DIF[dif].hp, est: acorda ? 'caça' : 'quieto', t: 0, cd: rnd(.5, 1.5), f: rnd(9), m: sprite(quadros[tipo][0], plano, T_.w, T_.h), s: rnd(TAU), fase: 0 };
  e.max = e.hp; if (T_.voa) e.y += 1.3; e.m.position.set(e.x, e.y, e.z); bichos.push(e); return e;
}
function portal(tipo, x, z, espera = 0) { efeitos.push({ k: 'portal', t: -espera, d: .9, x, y: terreno(x, z) + 1, z, m: null, tipo }); }
const onda = n => { for (const a of ONDAS[n]) portal(...a); };
const item = (k, x, z, y, id) => itens.push({ k, x, z, id, y: y ?? terreno(x, z), m: sprite(icone[k], plano, .55, .55) });

function novo(d, est) { // est: estado mandado pelo servidor
  dif = d; porId.clear(); golpes = null; tMin = est?.t || 0; mortos.clear(); bichos.forEach(e => tira(e.m)); itens.forEach(i => tira(i.m)); tiros.forEach(t => tira(t.m)); efeitos.forEach(e => e.m && tira(e.m)); bichos = []; itens = []; tiros = []; efeitos = []; parts.forEach(p => p.v = 0);
  for (const p of portas) { p.a = 0; p.abre = false; p.c.on = true; p.m.position.y = p.y0; } for (const a of alvos) { a.hp = a.hp0; a.g.visible = true; if (a.t) { a.t.material = a.bom; a.g.rotation.x = 0; } } for (const q of maquinas) q.volta = 0; estudios.forEach((e, i) => poeFundo(i, i)); for (const s of soltos) { s.x = s.x0; s.z = s.z0; s.vx = s.vz = s.vr = 0; s.m.position.set(s.x, s.y, s.z); s.m.rotation.set(0, s.r0, 0); }
  J = { ...INICIO, vx: 0, vy: 0, vz: 0, pit: .04, hp: 100, ar: 0, am: [90, 0, 0], tem: [1, 0, 0], arma: 0, cd: 0, tiro: 0, chute: 0, bob: 0, chave: false, cracha: false, takes: 0, chefe: null, preso: false, venceu: false, pts: 0, mortes: 0, seg: {}, dor: 0, riso: 0, chao: true, olho: 1.6, t0: 0 }; tempo = 0; alerta = 0; tremor = 0; fl = 0; clarao.intensity = 0; som.tensao(false);
  if (est) {
    tempo = est.tempo; J.chave = est.chave; J.cracha = est.cracha; J.venceu = est.venceu; J.preso = est.preso; if (J.cracha && !J.venceu) { alerta = 1; som.tensao(true); }
    for (const [id, k, x, z, y] of est.itens) item(k, x, z, y, id); for (const n of est.portas) { const p = portas.find(p => p.nome == n); p.abre = true; p.a = .99; }
    for (const i of est.quebrados) { const a = alvos[i]; a.hp = 0; if (a.t) a.t.material = a.ruim; else a.g.visible = false; } est.fundos.forEach((f, i) => poeFundo(i, f)); est.maq.forEach((v, i) => maquinas[i].volta = tempo + v);
    msg(objetivo(), 7); return;
  }
  for (const a of MONSTROS) bicho(...a); if (d == 2) for (const a of MONSTROS_SENIOR) bicho(...a); for (const a of COISAS) item(...a);
  calculaCampo(J.x, J.z); msg('Os bugs tomaram a sala. ' + objetivo(), 7);
}
function objetivo() { return J.venceu ? 'Saia pela porta vermelha, no canto sudeste.' : J.preso ? naSala(J.x, J.z) ? 'Derrote o Seu Chico: a porta só abre quando ele cair.' : 'O Seu Chico trancou a equipe lá dentro. Aperte E na porta azul para entrar na briga.' : J.cracha ? 'Abra a porta azul no tablado, ao lado dos armários: é o galpão do Seu Chico.' : J.chave ? 'Ache o crachá na sala do servidor, na parede leste do escritório.' : 'Ache a chave do servidor na mesa da diretoria: desça a escada, no canto nordeste.'; }

// ---------- combate ----------
function machuca(d, ox, oz) { if (J.hp <= 0 || J.imune > tempo || !(modo == 'jogo' || (rede.sala && modo == 'pausa'))) return; d *= DIF[dif].d; const a = Math.min(J.ar, d * .6); J.ar -= a; J.hp -= d - a; J.dor = .5; tremor = .25; som.toca('dor'); pisca('#c8102e', .32); if (rnd() < .15) fala(FALAS.dor); if (J.hp <= 0) { J.hp = 0; J.vy = 0; modo = 'morto'; J.tm = 0; if (rede.sala) { solta_(); mostra(); rede.envia({ t: 'cai' }); msg('Você caiu. A equipe segura as pontas: você volta em 6 segundos.', 6); } som.fala('Fim do expediente.'); } }
function morre(e, meu) {
  e.est = 'morto'; e.t = 0; e.vy = 0; if (meu) { J.pts += e.T.pts; J.mortes++; } solta(e.x, e.y + e.T.h * .5, e.z, [e.T.cor, '#fff', '#1b1d2d', '#f6cf1c'], e.tipo == 'chefe' ? 200 : 26, e.tipo == 'chefe' ? 7 : 4, .08); som.toca('morre', longe(e)); if (meu && (rnd() < .3 || J.mortes == 1)) fala(FALAS.mata);
}
const longe = o => { const d = Math.hypot(o.x - J.x, o.y - J.y, o.z - J.z); return Math.max(0, 1 - d / 26) ** 1.5; }; // volume pela distância
function golpe(e, d, fx, fz) { // junta os acertos do mesmo tiro e manda na mesma hora
  solta(e.x, e.y + e.T.h * .55, e.z, [e.T.cor, '#1b1d2d', e.T.cor], Math.min(14, 4 + d / 4), 2.5);
  if (!golpes) { golpes = new Map(); queueMicrotask(() => { if (golpes && rede.sala) rede.envia({ t: 'h', l: [...golpes] .map(([i, g]) => [i, ...g.map(v => +v.toFixed(2))]) }); golpes = null; }); }
  const g = golpes.get(e.id) || [0, fx, fz]; g[0] += d; golpes.set(e.id, g);
}
const pisca = (c, o) => { $('flash').style.background = c; fl = o; };
function ferir(e, d, fx = 0, fz = 0) {
  if (e.est == 'morto') return; if (rede.sala) { golpe(e, d, fx, fz); return; } e.hp -= d; solta(e.x, e.y + e.T.h * .55, e.z, [e.T.cor, '#1b1d2d', e.T.cor], Math.min(14, 4 + d / 4), 2.5); if (e.est == 'quieto') { e.est = 'caça'; som.toca(e.T.voz); }
  if (e.hp <= 0) {
    morre(e, true);
    if (e.tipo == 'chefe') { venceuChefe(e); for (const b of bichos) if (b != e && naSala(b.x, b.z) && b.est != 'morto') ferir(b, 999); onda('vitoria'); }
    else if (rnd() < .5) item(rnd() < .5 ? 'grampos' : J.tem[1] ? 'graos' : 'cafe', e.x, e.z);
  } else if (e.tipo != 'chefe' ? rnd() < .55 : rnd() < .04) { e.est = 'dor'; e.t = .22; const n = Math.hypot(fx, fz) || 1; anda(e, fx / n * .15, fz / n * .15, e.T.r, 1, .4); }
}
function tranca() { // fecha a porta do galpão; quem estava no vão vai para dentro
  J.preso = true; const p = portas.find(p => p.nome == 'estudio'); p.abre = false; p.c.on = true; som.toca('porta'); if (Math.abs(J.x - p.x) < 1 && J.z > 8.2 && J.z < 9.4) J.z = 8.1;
}
function chicoFala(s) { // fala e cai na gargalhada
  $('fala').textContent = `Seu Chico: “${s}” Rá, rá, rá!`; tFala = 6; if (J.chefe) J.chefe.riso = tempo + 4.5; let ja = false; const ri = () => { if (!ja) { ja = true; if (modo != 'inicio') som.toca('riso', Math.max(.5, J.chefe ? longe(J.chefe) : 1)); } }; som.fala(s, true, ri); setTimeout(ri, 5000);
}
function venceuChefe(e) { J.venceu = true; J.preso = false; portas.find(p => p.nome == 'estudio').abre = true; $('chefe').hidden = true; explode(e.x, e.y + 1.4, e.z, 0, 0); tremor = 1; chicoFala(CHICO.cai); msg('O Seu Chico liberou a porta. ' + objetivo(), 8); alerta = 0; som.tensao(false); }
function explode(x, y, z, dano, raio_, alheio) { // alheio: outro jogador causou, o golpe nos monstros vem dele
  efeitos.push({ k: 'boom', t: 0, d: .35, x, y, z, m: sprite(icone.boom, planoC, 1, 1) }); solta(x, y, z, ['#f0542d', '#f6a01c', '#fff3b0', '#333'], 40, 6, .09); clarao.position.set(x, y, z); clarao.intensity = 3; tremor = Math.max(tremor, .5 * longe({ x, y, z })); som.toca('boom', .15 + longe({ x, y, z })); if (!raio_) return;
  if (!alheio) for (const e of bichos) { const d = Math.hypot(e.x - x, e.y + e.T.h / 2 - y, e.z - z); if (e.est != 'morto' && d < raio_ + e.T.r) ferir(e, dano * Math.max(.25, 1 - d / raio_), e.x - x, e.z - z); }
  const d = Math.hypot(J.x - x, J.y + 1 - y, J.z - z); if (d < raio_) machuca(dano * .35 * (1 - d / raio_));
  for (const s of soltos) { const a = s.x - x, b = s.z - z, q = Math.hypot(a, b) || 1; if (q < raio_ + 1) { s.vx += a / q * 9; s.vz += b / q * 9; s.vr += rnd(-12, 12); } }
  for (const a of alvos) if (a.hp > 0 && Math.hypot(a.x - x, a.y - y, a.z - z) < raio_ * .8 && !alheio) quebra(a);
}
function quebra(a, alheio) {
  a.hp = 0; if (rede.sala && !alheio) rede.envia({ t: 'quebra', i: alvos.indexOf(a) }); if (a.tipo == 'monitor') { a.t.material = a.ruim; a.g.rotation.x = rnd(-.25, .1); solta(a.x, a.y, a.z, ['#9fd0ff', '#fff', '#f6cf1c'], 14, 2.5, .03); som.toca('vidro', longe(a)); if (alheio) return; J.pts += 10; J.mon = (J.mon || 0) + 1; if (rnd() < .12) fala(FALAS.vidro); }
  else if (a.tipo == 'agua') { a.g.visible = false; solta(a.x, a.y, a.z, ['#35b8c9', '#c8f4ff'], 40, 3, .06); som.toca('vidro', longe(a)); if (!alheio) J.hp = Math.max(J.hp, Math.min(100, J.hp + 5)); }
  else { a.g.visible = false; setTimeout(() => (modo == 'jogo' || rede.sala) && explode(a.x, a.y, a.z, 75, 2.8, alheio), 60); solta(a.x, a.y, a.z, '#fff', 40, 5, .1); }
}
function acerta(ox, oy, oz, dx, dy, dz, max, dano) { // tiro instantâneo contra monstros, objetos e paredes
  let d = raio(ox, oy, oz, dx, dy, dz, max), quem = null, tipo = 0; const parede = d;
  const esfera = (x, y, z, r) => { const a = x - ox, b = y - oy, c = z - oz, t = a * dx + b * dy + c * dz; if (t < 0) return 99; const q = a * a + b * b + c * c - t * t; return q < r * r ? t - Math.sqrt(r * r - q) : 99; };
  for (const e of bichos) if (e.est != 'morto') { const r = e.T.r * 1.15; for (let y = r; y < e.T.h; y += r * .9) { const t = esfera(e.x, e.y + y, e.z, r); if (t < d) { d = t; quem = e; tipo = 1; } } }
  for (const a of alvos) if (a.hp > 0) { const t = esfera(a.x, a.y, a.z, a.r); if (t < d + (a.tipo == 'monitor' ? .02 : .1)) { d = t; quem = a; tipo = 2; } }
  for (const s of soltos) { const t = esfera(s.x, s.y + .4, s.z, .28); if (t < d) { d = t; quem = s; tipo = 3; } }
  const x = ox + dx * d, y = oy + dy * d, z = oz + dz * d;
  if (tipo == 1) ferir(quem, dano, dx, dz); else if (tipo == 2) { quem.hp -= dano; if (quem.hp <= 0) quebra(quem); } else if (tipo == 3) { quem.vx += dx * dano * .22; quem.vz += dz * dano * .22; quem.vr += rnd(-6, 6); solta(x, y, z, '#444', 3, 1.5, .03); } else if (d < max) solta(x - dx * .04, y, z - dz * .04, ['#fff', '#cfc9bb', '#f6cf1c'], 4, 1.4, .03);
  return tipo || (d < max ? 4 : 0);
}
const mira = () => { const c = Math.cos(J.pit); return [-Math.sin(J.yaw) * c, Math.sin(J.pit), -Math.cos(J.yaw) * c]; };
function atira() {
  if (J.cd > 0 || J.chute > 0) return; const A = ARMAS[J.arma]; if (J.am[J.arma] <= 0) { som.toca('vazio'); J.cd = .3; const k = [2, 1, 0].find(i => J.tem[i] && J.am[i] > 0); if (k !== undefined) J.arma = k; else msg('Sem munição. Use o chute com F.'); return; }
  J.am[J.arma]--; J.cd = A.cad; J.tiro = 1; som.toca(A.som); const [dx, dy, dz] = mira(), y = J.y + J.olho; clarao.position.set(J.x + dx * .8, y, J.z + dz * .8); clarao.intensity = 1.6; if (rede.sala) rede.tiro(J.arma, J.x, y, J.z, J.yaw, J.pit);
  for (const e of bichos) if (e.est == 'quieto' && Math.hypot(e.x - J.x, e.z - J.z) < 7 && ve(e, e.y + .8, J, y)) e.est = 'caça';
  if (J.arma == 2) { tiros.push({ x: J.x + dx * .4, y: y - .12, z: J.z + dz * .4, vx: dx * 15, vy: dy * 15 + 1, vz: dz * 15, meu: 1, v: 4, m: sprite(icone.panetone, planoC, .38, .38) }); if (!calmo) J.pit = Math.min(1.3, J.pit + .03); return; }
  for (let i = 0; i < A.n; i++) { const a = dx + rnd(-A.esp, A.esp), b = dy + rnd(-A.esp, A.esp), c = dz + rnd(-A.esp, A.esp), n = Math.hypot(a, b, c); acerta(J.x, y, J.z, a / n, b / n, c / n, 40, A.dano); }
}
function chuta() { if (J.chute > 0) return; J.chute = .4; som.toca('chute'); const [dx, dy, dz] = mira(); if (acerta(J.x, J.y + 1, J.z, dx, Math.max(dy, -.45), dz, 1.7, 34)) som.toca('pancada'); }
function troca(i) { if (J.tem[i] && i != J.arma) { J.arma = i; J.cd = .25; J.tiro = .4; som.toca('vazio'); } }
const proxima = d => { let i = J.arma; for (let k = 0; k < 3; k++) { i = (i + d + 3) % 3; if (J.tem[i]) break; } troca(i); };
function segredo(k, s) { if (J.seg[k]) return; J.seg[k] = 1; J.pts += 500; som.toca('segredo'); pisca('#f6cf1c', .3); msg('Segredo encontrado: ' + s, 5); }
function usa() {
  const perto = (x, z, r = 1.7) => Math.hypot(J.x - x, J.z - z) < r;
  for (const p of portas) if (!p.abre && perto(p.x, p.z, 1.9)) {
    if (p.nome == 'saida') { if (J.venceu) { if (rede.sala) rede.envia({ t: 'porta', n: 'saida' }); else vence(); return; } som.toca('nega'); msg('Trancada até o Seu Chico cair.'); return; }
    if (p.nome == 'estudio' && J.preso) { if (naSala(J.x, J.z)) { som.toca('nega'); msg('Trancada! Só sai quem derrotar o Seu Chico.'); } else { J.x = p.x; J.z = 7.9; J.y = PISO2; J.vx = J.vz = 0; som.toca('porta'); msg('Você entrou, e a porta trancou de novo.', 3); } return; }
    if (p.nome == 'estudio' && !J.cracha) { som.toca('nega'); msg('Equipamento só com crachá. Ele está na sala do servidor, na parede leste.'); return; }
    if (p.nome == 'servidor' && !J.chave) { som.toca('nega'); msg('Trancada. A chave está na mesa da diretoria, no andar de baixo.'); return; }
    p.abre = true; som.toca('porta'); if (rede.sala) rede.envia({ t: 'porta', n: p.nome }); return;
  }
  for (const [i, q] of maquinas.entries()) if (perto(q.x, q.z, 1.5) && Math.abs(J.y - q.y) < 1.5) {
    if (q.volta > tempo) { som.toca('nega'); msg('Aquecendo a água. Próximo café em ' + Math.ceil(q.volta - tempo) + ' s.', 2); return; }
    if (J.hp >= 100) { msg('Você já tomou café demais.', 2); return; } if (rede.sala) rede.envia({ t: 'maq', i }); else cafezinho(i, true); return;
  }
  for (const [i, e] of estudios.entries()) if (perto(...e.mesa, 1.7)) { if (rede.sala) rede.envia({ t: 'fundo', i }); else poeFundo(i, (e.fundo + 1) % 4); som.toca('pega'); msg('Cenário virtual trocado. Veja no monitor de retorno.', 2.5); return; }
  if (perto(-4.5, 12.1, 1.6) && !J.seg.armario) { segredo('armario', 'alguém esqueceu a chave no armário. Lança-panetone!'); if (rede.sala) rede.envia({ t: 'armario' }); else { item('lancador', -3.7, 12.1); item('panetone', -3.7, 11.3); } return; }
  if (perto(0, 4.5, 1.8) && !J.seg.dino) { segredo('dino', 'o abraço do dinossauro. Vida em 150.'); J.hp = 150; fala('Valeu, parceiro verde.', true); return; }
  if (perto(8.6, 12.5) && !J.bebeu) { J.bebeu = 1; J.hp = Math.min(Math.max(J.hp, 100), J.hp + 40); som.toca('pega'); fala('Agora sim: café e pancadaria.', true); return; }
  if (perto(21.8, 8.4)) { fala('Centrado no usuário. E o usuário sou eu.'); return; } if (perto(5.4, 12.4) || perto(6.7, 12.4)) { fala('Descansar? Só depois da entrega.'); return; } som.toca('vazio');
}
function cafezinho(i, meu) { const q = maquinas[i]; q.volta = tempo + CAFE_ESPERA; som.toca('maquina', meu ? 1 : longe(q)); solta(q.x, q.y + 1.3, q.z, ['#fff', '#e9e4d8'], 8, .6, .04); if (meu) { J.hp = Math.max(J.hp, Math.min(100, J.hp + CAFE_VIDA)); msg('Café passado na hora: +' + CAFE_VIDA + ' de vida', 2.5); } }
function poeFundo(i, f) { const e = estudios[i]; e.fundo = f; e.mat.uniforms.fundo.value = X.fundos[f]; }
const cabe = k => k == 'cafe' || k == 'garrafa' ? J.hp < 100 : k == 'sipat' ? J.ar < 100 : k == 'grampos' ? J.am[0] < ARMAS[0].max : k == 'graos' ? J.am[1] < ARMAS[1].max : k == 'panetone' ? J.am[2] < ARMAS[2].max : true;
function encosta(i) { // na rede, o servidor decide quem pegou primeiro; armas valem para todos
  if (!rede.sala || i.k == 'cafeteira' || i.k == 'lancador') return pega(i); if (cabe(i.k) && !(i.ped > tempo)) { i.ped = tempo + .3; rede.envia({ t: 'pega', i: i.id }); }
}
function achouCracha() { J.cracha = true; alerta = 1; som.tensao(true); }
function pega(i) {
  const m = (k, n) => { if (J.am[k] >= ARMAS[k].max) return false; J.am[k] = Math.min(ARMAS[k].max, J.am[k] + n); return true; }; let ok = true, s = '';
  if (i.k == 'cafe') { if (J.hp >= 100) ok = false; else { J.hp = Math.min(100, J.hp + 20); s = 'Cafezinho: +20 de vida'; } } else if (i.k == 'garrafa') { if (J.hp >= 100) ok = false; else { J.hp = Math.min(100, J.hp + 50); s = 'Garrafa térmica: +50 de vida'; } } else if (i.k == 'sipat') { if (J.ar >= 100) ok = false; else { J.ar = 100; s = 'Caneca da SIPAT: proteção completa'; } }
  else if (i.k == 'grampos') { ok = m(0, 40); s = 'Caixa de grampos'; } else if (i.k == 'graos') { ok = m(1, 8); s = 'Café em grão'; } else if (i.k == 'panetone') { ok = m(2, 4); s = 'Panetones'; } else if (i.k == 'meta') { J.pts += 250; s = 'Bônus de fim de ano: +250'; }
  else if (i.k == 'cafeteira') { const n = !J.tem[1]; J.tem[1] = 1; m(1, 12); if (n) { J.arma = 1; som.toca('arma'); fala('Um expresso duplo, sem açúcar.', true); } s = 'Cafeteira de cano duplo'; } else if (i.k == 'lancador') { const n = !J.tem[2]; J.tem[2] = 1; m(2, 5); if (n) { J.arma = 2; som.toca('arma'); fala('Ho, ho, ho.', true); } s = 'Lança-panetone'; }
  else if (i.k == 'chave') { J.chave = true; s = 'Chave do servidor! ' + objetivo(); som.toca('arma'); fala('TI, abre aí.', true); if (!rede.sala) onda('chave'); }
  else if (i.k == 'claquete') { J.pts += 500; J.takes++; s = `Claquete ${J.takes} de 3: +500`; if (J.takes == 3) { J.hp = Math.max(J.hp, 150); s = 'As três aulas estão gravadas. Vida em 150!'; fala('Corta! Valeu, gravou.', true); } }
  else if (i.k == 'cracha') { achouCracha(); s = 'Crachá! ' + objetivo(); som.toca('arma'); fala('Acesso liberado.', true); if (!rede.sala) onda('cracha'); }
  if (ok) { tira(i.m); i.fora = 1; som.toca('pega'); pisca('#f6cf1c', .14); msg(s, i.k == 'cracha' || i.k == 'chave' ? 7 : 2.5); }
}

// ---------- monstros ----------
function dispara(e, ang = 0, alt = 0) { const y = e.y + e.T.h * .5, a = J.x - e.x, b = J.y + 1.15 - y + alt, c = J.z - e.z, d = Math.hypot(a, b, c) || 1, co = Math.cos(ang), s = Math.sin(ang), v = e.T.vt; tiros.push({ x: e.x, y, z: e.z, vx: (a * co - c * s) / d * v, vy: b / d * v, vz: (a * s + c * co) / d * v, dano: e.T.dano, v: 5, m: sprite(icone[e.T.tiro], planoC, e.tipo == 'chefe' ? .5 : .36, e.tipo == 'chefe' ? .5 : .36) }); }
function pensa(e, dt) {
  if (rede.sala && e.est != 'morto') { segue(e, dt); return; }
  const T_ = e.T, dx = J.x - e.x, dz = J.z - e.z, d = Math.hypot(dx, dz) || .01; e.t -= dt; e.f += dt; let q = 0;
  if (e.tipo == 'chefe' && e.est != 'morto' && J.hp > 0 && (e.papo = (e.papo ?? 8) - dt) < 0) { e.papo = rnd(9, 14); chicoFala(CHICO.provoca[rnd(CHICO.provoca.length) | 0]); }
  if (e.est == 'morto') { e.vy -= 12 * dt; const g = terreno(e.x, e.z); e.y = Math.max(g, e.y + e.vy * dt); q = e.t > -.12 ? 3 : 4; }
  else if (e.est == 'quieto') { if (d < 15 && ve(e, e.y + T_.h * .7, J, J.y + 1.5)) { e.est = 'caça'; som.toca(T_.voz); e.cd = rnd(.6, 1.6); } q = Math.sin(e.f * 3) > 0 ? 1 : 0; }
  else if (e.est == 'dor') { q = 3; if (e.t <= 0) e.est = 'caça'; }
  else if (e.est == 'ataque') {
    q = 2; if (e.t <= 0) {
      if (e.tipo == 'bug') { if (d < 1.5 && Math.abs(J.y - e.y) < 1.2) machuca(T_.dano); }
      else if (e.tipo == 'chefe') { const n = e.hp < e.max * .35 ? 3 : e.hp < e.max * .7 ? 2 : 1; for (let i = -n; i <= n; i++) dispara(e, i * .2); som.toca('tiroini'); if (e.rep > 0) { e.rep--; e.t = .38; return; } }
      else { dispara(e, rnd(-.04, .04)); if (e.tipo == 'impressora') { dispara(e, .13); dispara(e, -.13); } som.toca('tiroini'); }
      e.est = 'caça'; e.cd = e.tipo == 'bug' ? .7 : e.tipo == 'chefe' ? rnd(1.1, 1.9) : rnd(1.6, 3);
    }
  } else {
    e.cd -= dt; q = (e.f * (T_.voa ? 9 : 5) | 0) % 2; const v = d < (e.tipo == 'chefe' ? 40 : 16) && ve(e, e.y + T_.h * .6, J, J.y + 1.3), min = e.tipo == 'bug' ? .95 : e.tipo == 'chefe' ? 3 : 3.2;
    if (e.tipo == 'bug' && d < 1.25 && e.cd <= 0) { e.est = 'ataque'; e.t = .22; som.toca('bug'); } else if (T_.alc && v && d < T_.alc && e.cd <= 0) { e.est = 'ataque'; e.t = e.tipo == 'chefe' ? .55 : .45; e.rep = e.hp < e.max * .5 ? 1 : 0; if (rnd() < .5) som.toca(T_.voz); }
    if (d > min || !v) { const r = v && d < 2.2 ? [dx / d, dz / d] : rumo(e.x, e.z, T_.voa) || (v ? [dx / d, dz / d] : null); if (r) { const s = T_.vel * (e.tipo == 'chefe' && e.hp < e.max * .35 ? 1.6 : 1) * dt, l = T_.voa ? Math.sin(e.f * 2 + e.s) * .6 : 0; if (!anda(e, (r[0] - r[1] * l) * s, (r[1] + r[0] * l) * s, e.tipo == 'chefe' ? .4 : .22, T_.voa ? .5 : 1, .4)) anda(e, r[0] * s, r[1] * s, .15, .6, .4); } }
    else { const l = Math.sin(e.f * .8 + e.s) > 0 ? 1 : -1; anda(e, -dz / d * l * T_.vel * .55 * dt, dx / d * l * T_.vel * .55 * dt, .3, 1, .4); }
    if (e.tipo == 'chefe') { const f = e.hp < e.max * .35 ? 2 : e.hp < e.max * .7 ? 1 : 0; if (f > e.fase) { e.fase = f; e.papo = 9; faseChefe(f); onda('fase' + f); for (const a of CHICO.ajuda) item(...a); } e.x = Math.min(e.x, CHICO.limite); }
  }
  if (e.est != 'morto') { for (const o of bichos) if (o != e && o.est != 'morto') { const a = e.x - o.x, b = e.z - o.z, k = Math.hypot(a, b), r = T_.r + o.T.r; if (k < r && k > .01) anda(e, a / k * (r - k) * .3, b / k * (r - k) * .3, .2, .6, .4); } const g = T_.voa ? Math.min(0, terreno(e.x, e.z)) + 1.5 + Math.sin(e.f * 2.4 + e.s) * .22 : chao(e.x, e.y, e.z, .1, .4); e.y += (g - e.y) * Math.min(1, dt * 12); }
  veste(e, q);
}
function veste(e, q) {
  if (e.tipo == 'chefe' && q < 4) { const r = e.riso > tempo; if (r && q < 2) q = (tempo * 7 | 0) % 2 ? 5 : 1; const k = r && !calmo ? Math.abs(Math.sin(tempo * 16)) * .05 : 0; e.m.scale.set(e.T.w * (1 + k), e.T.h * (1 - k), 1); }
  e.m.material.map = quadros[e.tipo][q]; e.m.position.set(e.x, e.y - (q == 4 ? .03 * e.T.h : 0), e.z); e.m.rotation.y = Math.atan2(cam.position.x - e.x, cam.position.z - e.z);
}

function faseChefe(f) { som.toca('chefe'); chicoFala(CHICO.fase[f - 1]); msg(f == 1 ? 'O Seu Chico chamou reforço.' : 'Agora ele ficou bravo de verdade. Falta pouco!'); }
function chegaChefe(c) { J.chefe = c; $('chefe').hidden = modo != 'jogo'; som.toca('chefe'); som.tensao(true); solta(CHICO.x, 2, CHICO.z, ['#f08a24', '#fff'], 80, 6, .08); tranca(); chicoFala(CHICO.entra); msg('A porta trancou! ' + objetivo(), 6); }

// ---------- passo do jogo ----------
function passoJogo(dt) {
  tempo += dt; J.cd -= dt; J.tiro = Math.max(0, J.tiro - dt / Math.max(.18, ARMAS[J.arma].cad * .8)); J.chute = Math.max(0, J.chute - dt); J.dor -= dt; J.riso -= dt;
  if (modo == 'jogo') {
    const g = (tecla.ArrowLeft ? 1 : 0) - (tecla.ArrowRight ? 1 : 0); J.yaw += g * 2.4 * dt;
    let f = (tecla.KeyW || tecla.ArrowUp ? 1 : 0) - (tecla.KeyS || tecla.ArrowDown ? 1 : 0) - toque.mz, l = (tecla.KeyD ? 1 : 0) - (tecla.KeyA ? 1 : 0) + toque.mx; const n = Math.max(1, Math.hypot(f, l)), v = (tecla.ShiftLeft || tecla.ShiftRight ? 7 : 5) / n, s = Math.sin(J.yaw), c = Math.cos(J.yaw), k = Math.min(1, dt * (J.chao ? 12 : 4));
    J.vx += ((-s * f + c * l) * v - J.vx) * k; J.vz += ((-c * f - s * l) * v - J.vz) * k; anda(J, J.vx * dt, J.vz * dt, .28, 1.7, .36);
    if ((tecla.Space || toque.pula) && J.chao) { J.vy = 4.9; J.chao = false; } toque.pula = 0; J.vy -= 13 * dt; const ny = J.y + J.vy * dt, ch = chao(J.x, J.y, J.z, .22, .36);
    if (ny <= ch) { if (J.chao || J.vy < 0) { J.y = ch > J.y ? Math.min(ch, J.y + dt * 6) : J.chao && J.y - ch < .4 ? Math.max(ch, J.y - dt * 6) : ch; J.vy = 0; J.chao = true; } else J.y = ny; } else if (J.y + 1.7 > teto(J.x, J.z) && J.vy > 0) J.vy = 0; else { J.y = ny; if (ny > ch + .05) J.chao = false; }
    J.bob += Math.hypot(J.vx, J.vz) * dt * 1.7 * (J.chao ? 1 : 0); if (tecla.fogo || tecla.ControlLeft || tecla.ControlRight) atira();
    for (const i of itens) if (!i.fora && Math.hypot(i.x - J.x, i.z - J.z) < (i.k == 'cracha' || i.k == 'chave' ? 1.35 : .75) && Math.abs(i.y - J.y) < 1.2) encosta(i); itens = itens.filter(i => !i.fora);
    if (J.z > 13.4 && J.x < .5 && J.x > -5) segredo('natal', 'o depósito de Natal, atrás do festão verde.');
    if (!rede.sala && !J.chefe && J.x < -.4 && J.z > 0 && J.z < 7.6) { const c = bicho('chefe', CHICO.x, CHICO.z, true); c.cd = 1.8; chegaChefe(c); }
  } else if (modo == 'morto') { J.tm += dt; J.olho = Math.max(.25, J.olho - dt * 1.6); if (J.tm > 1.8 && !rede.sala) encerra(false); }
  if (!rede.sala && (tCampo -= dt) < 0) { tCampo = .25; calculaCampo(J.x, J.z); }
  for (const e of bichos) pensa(e, dt);
  for (const p of portas) if (p.abre && p.a < 1) { p.a = Math.min(1, p.a + dt * 1.5); p.m.position.y = p.y0 + p.a * (p.h - .06); if (p.a > .75) p.c.on = false; } else if (!p.abre && p.a > 0) { p.a = Math.max(0, p.a - dt * 4); p.m.position.y = p.y0 + p.a * (p.h - .06); }
  for (const s of soltos) {
    const a = s.x - J.x, b = s.z - J.z, d = Math.hypot(a, b); if (d < s.r + .28 && d > .01 && Math.abs(J.y - s.y) < .4) { s.vx += a / d * dt * 40; s.vz += b / d * dt * 40; } for (const e of bichos) if (!e.T.voa && e.est == 'caça') { const u = s.x - e.x, w = s.z - e.z, k = Math.hypot(u, w); if (k < s.r + e.T.r && k > .01) { s.vx += u / k * dt * 25; s.vz += w / k * dt * 25; } }
    const v = Math.hypot(s.vx, s.vz); if (v > .02) { if (v > 9) { s.vx *= 9 / v; s.vz *= 9 / v; } const y = s.y + .1, l = s.lim; if (!bloqueia(s.x, y, s.z, s.r * .6, .4, 0)) { if (bloqueia(s.x + s.vx * dt, y, s.z, s.r * .6, .4, 0)) s.vx *= -.5; if (bloqueia(s.x, y, s.z + s.vz * dt, s.r * .6, .4, 0)) s.vz *= -.5; } s.x = Math.min(l[2], Math.max(l[0], s.x + s.vx * dt)); s.z = Math.min(l[3], Math.max(l[1], s.z + s.vz * dt)); const k = Math.max(0, 1 - dt * 3); s.vx *= k; s.vz *= k; s.vr *= k; s.m.position.set(s.x, s.y, s.z); s.m.rotation.y += (s.vr + s.vx) * dt; }
  }
  for (const t of tiros) {
    const v = Math.hypot(t.vx, t.vy, t.vz) || 1, p = v * dt; t.v -= dt; if (t.meu) t.vy -= 5 * dt; let fim = t.v < 0 || raio(t.x, t.y, t.z, t.vx / v, t.vy / v, t.vz / v, p) < p; if (!fim) { t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt; }
    if (t.meu) { for (const e of bichos) if (e.est != 'morto' && Math.hypot(e.x - t.x, e.z - t.z) < e.T.r + .2 && t.y > e.y - .1 && t.y < e.y + e.T.h) fim = 1; if (fim) { t.amigo ? explode(t.x, t.y, t.z, 0, 0) : explode(t.x, t.y, t.z, 95, 3); if (!t.amigo && rnd() < .2) fala(FALAS.boom); } }
    else if (Math.hypot(J.x - t.x, J.z - t.z) < .38 && t.y > J.y && t.y < J.y + 1.8) { machuca(t.dano); fim = 1; } else if (fim) solta(t.x, t.y, t.z, '#ffd0a0', 5, 1.5, .03);
    t.fim = fim; t.m.position.set(t.x, t.y, t.z); t.m.quaternion.copy(cam.quaternion); t.m.rotateZ(tempo * 9); if (fim) tira(t.m);
  } tiros = tiros.filter(t => !t.fim);
  for (const f of efeitos) { f.t += dt; if (f.k == 'portal') { if (f.t > 0 && !f.m) { f.m = sprite(icone.portal, planoC, .1, .1); som.toca('portal'); } if (f.m) { const s = Math.sin(Math.min(1, f.t / f.d) * 2.6) * 1.9 + .05; f.m.scale.set(s, s, 1); if (f.t > f.d * .6 && f.tipo) { bicho(f.tipo, f.x, f.z, true); f.tipo = 0; } } } else f.m.scale.setScalar(.6 + f.t * 9); if (f.m) { f.m.position.set(f.x, f.y, f.z); f.m.quaternion.copy(cam.quaternion); if (f.k == 'portal') f.m.rotateZ(f.t * 7); } if (f.t > f.d) tira(f.m); } efeitos = efeitos.filter(f => f.t <= f.d);
  for (const i of itens) { i.m.position.set(i.x, i.y + .08 + (calmo ? 0 : Math.sin(tempo * 3 + i.x) * .05), i.z); i.m.rotation.y = Math.atan2(cam.position.x - i.x, cam.position.z - i.z); }
  for (let i = 0; i < NP; i++) { const p = parts[i]; if (p.v > 0) { p.v -= dt; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const g = terreno(p.x, p.z) + .02; if (p.y < g) { p.y = g; p.vy *= -.3; p.vx *= .6; p.vz *= .6; } const s = p.v > 0 ? p.t * Math.min(1, p.v / p.v0 * 2) : 0; M4.makeScale(s, s, s); M4.setPosition(p.x, p.y, p.z); pinst.setMatrixAt(i, M4); } } pinst.instanceMatrix.needsUpdate = true;
  clarao.intensity = Math.max(0, clarao.intensity - dt * 14); tremor = Math.max(0, tremor - dt * 1.6); fl = Math.max(0, fl - dt * 1.4); tFala -= dt; tMsg -= dt;
  const al = alerta && !J.venceu ? (calmo ? .5 : .5 + .5 * Math.sin(tempo * 4)) : 0; hemi.color.setRGB(1, .98 - al * .42, .94 - al * .45); hemi.intensity = .92 - al * .14;
}
// ---------- jogadores em 3D e monitor de retorno dos estúdios ----------
const CORES = ['#f6cf1c', '#1f6fc4', '#c81d5a', '#1f8a3b', '#f0542d', '#35b8c9', '#7a2f8a', '#e8e4da'];
function boneco(id, nome) {
  const g = new THREE.Group(), c = CORES[id % 8], pele = ['#c98a63', '#7a4a35', '#e9a889', '#a96a55'][id % 4], b = f => { const B = new Bloco(); f(B); return B.malha(); };
  const corpo = b(B => B.caixa(0, .78, 0, .46, .6, .26, c).caixa(0, 1.38, 0, .12, .06, .12, pele).caixa(0, 1.05, -.135, .12, .16, .01, '#fff').caixa(0, 1.43, 0, .27, .28, .27, pele).caixa(0, 1.63, .02, .3, .12, .3, '#2c1a14').caixa(-.07, 1.57, -.14, .05, .04, .01, '#111').caixa(.07, 1.57, -.14, .05, .04, .01, '#111').caixa(-.17, 1.5, 0, .06, .14, .14, '#1b1d4d').caixa(.17, 1.5, 0, .06, .14, .14, '#1b1d4d').caixa(0, 1.72, 0, .36, .04, .08, '#1b1d4d'));
  const perna = () => b(B => B.caixa(0, -.78, 0, .17, .78, .2, '#24386b').caixa(0, -.78, -.05, .18, .1, .3, '#e8e4da')), p1 = perna(), p2 = perna(); p1.position.set(-.12, .78, 0); p2.position.set(.12, .78, 0);
  const braco = new THREE.Group(); braco.position.set(0, 1.28, 0); braco.add(b(B => B.caixa(.25, -.1, -.22, .13, .13, .5, c).caixa(-.25, -.1, -.2, .13, .13, .46, c).caixa(.16, -.1, -.5, .13, .12, .12, pele).caixa(-.08, -.1, -.44, .34, .12, .12, pele)));
  const armas = [B => B.caixa(.1, -.02, -.62, .08, .12, .4, '#c81d5a').caixa(.1, -.07, -.62, .07, .05, .4, '#8f959c'), B => B.caixa(.1, -.02, -.58, .16, .16, .34, '#a3182a').caixa(.06, .02, -.88, .06, .06, .34, '#c6ccd2').caixa(.14, .02, -.88, .06, .06, .34, '#c6ccd2'), B => B.caixa(.1, -.02, -.68, .22, .22, .6, '#1f6a34').caixa(.1, -.03, -.72, .24, .24, .08, '#f6cf1c')].map(b); armas.forEach(a => braco.add(a));
  g.add(corpo, p1, p2, braco); cena.add(g); const o = { g, p1, p2, braco, armas, passo: 0, nome };
  if (nome) { const w = Math.max(80, nome.length * 13 + 16); o.tag = new THREE.Mesh(planoC, new THREE.MeshBasicMaterial({ map: textura(w, 32, q => { R(q, '#0f1033cc', 0, 0, w, 32); R(q, c, 0, 28, w, 4); T(q, '#fff', nome, w / 2, 21, 'bold 20px "Barlow Condensed", sans-serif', 'center'); }), transparent: true, depthTest: false })); o.tag.scale.set(w / 32 * .2, .2, 1); o.tag.renderOrder = 9; cena.add(o.tag); }
  return o;
}
function poe(o, x, y, z, yaw, pit, arma, caido, dt) {
  const v = Math.hypot(x - o.g.position.x, z - o.g.position.z) / Math.max(dt, .001); o.passo += Math.min(v, 8) * dt * 2.2; const k = v > .4 ? Math.sin(o.passo) * .7 : 0;
  o.g.position.set(x, y + (caido ? .2 : 0), z); o.g.rotation.set(caido ? Math.PI / 2 : 0, yaw, 0, 'YXZ'); o.p1.rotation.x = k; o.p2.rotation.x = -k; o.braco.rotation.x = pit; o.armas.forEach((a, i) => a.visible = i == arma);
  if (o.tag) { o.tag.position.set(x, y + (caido ? .7 : 2.05), z); o.tag.quaternion.copy(cam.quaternion); }
}
const desfaz = o => { cena.remove(o.g); o.g.traverse(m => m.geometry && m.geometry.dispose()); if (o.tag) { cena.remove(o.tag); o.tag.material.map.dispose(); o.tag.material.dispose(); } };
const alvoTv = new THREE.WebGLRenderTarget(320, 180, { minFilter: THREE.LinearFilter, magFilter: THREE.NearestFilter }), camTv = new THREE.PerspectiveCamera(42, 16 / 9, .1, 12); camTv.rotation.y = Math.PI; let tTv = 0;
function retorno(dt) { // filma o fundo verde a 15 quadros por segundo, só para quem está dentro do estúdio
  const e = estudios.find(e => J.x > e.x0 && J.x < e.x1 && J.z > e.z0 && J.z < e.z1); for (const o of estudios) o.mat.uniforms.vivo.value = o == e ? 1 : 0; if (!e || (tTv -= dt) > 0) return; tTv = 1 / 15;
  eu = eu || boneco(rede.sala ? rede.id : 0); poe(eu, J.x, J.y, J.z, J.yaw, J.pit, J.arma, modo == 'morto', 1 / 15); eu.g.visible = true; for (const b of bichos) b.m.rotation.y = Math.atan2(e.cx - b.x, 19.7 - b.z); for (const c of colegas.values()) if (c.o.tag) c.o.tag.visible = false;
  camTv.position.set(e.cx, 1.5, 19.75); e.mat.uniforms.feed.value = alvoTv.texture; ren.setRenderTarget(alvoTv); ren.render(cena, camTv); ren.setRenderTarget(null);
  eu.g.visible = false; for (const b of bichos) b.m.rotation.y = Math.atan2(cam.position.x - b.x, cam.position.z - b.z); for (const c of colegas.values()) if (c.o.tag) c.o.tag.visible = true;
}

// ---------- multiplayer ----------
function segue(e, dt) { // posição do monstro entre os dois últimos retratos do servidor
  e.f += dt; const p = e.tr.em(rede.horaMonstros()); if (!p) return; e.x = p[0]; e.y = p[1]; e.z = p[2]; if (e.est != 'quieto' && !p[4]) e.est = 'quieto'; else if (p[4]) e.est = 'caça'; e.hp = p[5] / 255 * e.max; veste(e, p[3]);
}
function atualizaRede(dt) {
  const t = performance.now(); if (t - tEnvio > 30) { tEnvio = t; rede.estado(J, modo == 'morto'); } if ((tPts -= dt) < 0) { tPts = 1; rede.envia({ t: 'pts', p: J.pts }); }
  for (const c of colegas.values()) { const p = c.tr.em(c.rel.hora(33)); c.o.g.visible = !!p; if (c.o.tag) c.o.tag.visible = !!p; if (!p) continue; [c.x, c.y, c.z, c.yaw] = p; c.hp = p[6]; poe(c.o, p[0], p[1], p[2], p[3], p[4], p[5] & 3, p[5] & 4, dt); }
}
const quem = id => id == rede.id ? 'Você' : colegas.get(id)?.nome || 'Alguém';
const poeColega = (id, nome) => { tiraColega(id); colegas.set(id, { id, nome, tr: new Trilha(3), rel: new Relogio(), o: boneco(id, nome), x: 0, y: -99, z: 0, hp: 100 }); };
const tiraColega = id => { const c = colegas.get(id); if (c) { desfaz(c.o); colegas.delete(id); } };
function comecaRede(est) { novo(est.dif, est); $('fim').hidden = true; for (const k in tecla) tecla[k] = 0; modo = 'jogo'; mostra(); trava(true); }
const chegou = {
  entrou(m) { avisa(''); som.liga(); if (eu) { desfaz(eu); eu = null; } for (const id of [...colegas.keys()]) tiraColega(id); for (const [id, nome] of m.estado.jog) if (id != m.id) poeColega(id, nome); comecaRede(m.estado); fala('Hora extra em equipe? Só se for na pancada.', true); msg('Sala ' + m.sala + '. Passe o código para a equipe. ' + objetivo(), 9); },
  comeca(m) { comecaRede(m.estado); msg(m.por + ' começou outra rodada. ' + objetivo(), 6); },
  chegou(m) { poeColega(m.id, m.nome); msg(m.nome + ' entrou na sala.', 3); som.toca('pega'); }, saiu(m) { msg(quem(m.id) + ' saiu.', 3); tiraColega(m.id); },
  placar(m) { placar = m.j; }, voz(m) { const e = porId.get(m.b); if (e) som.toca(e.T.voz, longe(e)); },
  morreu(m) { mortos.add(m.b); const e = porId.get(m.b); if (!e) return; porId.delete(m.b); if (e.tipo == 'chefe') J.chefe = e, e.hp = 0; morre(e, m.por == rede.id); }, venceu() { venceuChefe(J.chefe || { x: CHICO.x, y: PISO2, z: CHICO.z }); },
  tiro(m) { const T_ = Object.values(TIPOS)[m.b], [x, y, z, vx, vy, vz] = m.p, s = T_.alc == 30 ? .5 : .36; tiros.push({ x, y, z, vx, vy, vz, dano: T_.dano, v: 5, m: sprite(icone[T_.tiro], planoC, s, s) }); som.toca('tiroini', longe({ x, y, z })); },
  morde(m) { som.toca('bug'); machuca(m.d); }, portal(m) { portal(0, m.x, m.z, m.d); }, item(m) { const [id, k, x, z, y] = m.i; item(k, x, z, y, id); },
  pegou(m) { const i = itens.find(i => i.id == m.i); if (!i) return; if (m.por == rede.id) pega(i); if (!i.fora) { tira(i.m); i.fora = 1; } itens = itens.filter(i => !i.fora); },
  chave(m) { if (m.por != rede.id) { J.chave = true; som.toca('arma'); msg(quem(m.por) + ' achou a chave. ' + objetivo(), 7); } }, cracha(m) { if (m.por != rede.id) { achouCracha(); som.toca('arma'); msg(quem(m.por) + ' achou o crachá. ' + objetivo(), 7); } },
  porta(m) { const p = portas.find(p => p.nome == m.n); if (p && !p.abre) { p.abre = true; som.toca('porta', longe({ x: p.x, y: J.y, z: p.z })); } }, quebra(m) { const a = alvos[m.i]; if (a && a.hp > 0) quebra(a, true); },
  chefe(m) { chegaChefe(porId.get(m.b) || bichoRede(m.b, 'chefe', CHICO.x, PISO2, CHICO.z)); }, fase(m) { faseChefe(m.f); }, chico(m) { if (CHICO.provoca[m.i]) chicoFala(CHICO.provoca[m.i]); },
  fundo(m) { poeFundo(m.i, m.f); }, maq(m) { cafezinho(m.i, m.por == rede.id); }, caiu(m) { if (m.id != rede.id) msg(quem(m.id) + ' caiu. Volta em 6 segundos.', 3); },
  renasce() { Object.assign(J, INICIO, { hp: 100, vx: 0, vy: 0, vz: 0, olho: 1.6, dor: 0, pit: 0, imune: tempo + 3 }); J.am[0] = Math.max(J.am[0], 60); modo = 'jogo'; mostra(); trava(true); msg('De volta ao trabalho. ' + objetivo(), 4); },
  fim(m) { placar = m.placar; tempo = m.tempo; if (m.v) som.toca('fim'); encerra(m.v); },
  salas(m) { listaSalas(m.l); }, erro(m) { avisa(m.m); }, aviso(m) { avisa(m.m); }, caiuRede(m) { const j = modo != 'inicio'; for (const id of [...colegas.keys()]) tiraColega(id); if (j) inicio(); avisa(j ? m.m : 'Sem conexão com o servidor. O modo solo funciona normalmente.'); },
};
function bichoRede(id, tipo, x, y, z) { const e = bicho(tipo, x, z); e.id = id; e.y = y; e.tr = new Trilha(-1); porId.set(id, e); if (tipo == 'chefe' && !J.chefe) { J.chefe = e; $('chefe').hidden = modo != 'jogo'; } return e; }
rede.ouve({
  evento(m) { chegou[m.t]?.(m); },
  jogador(id, t, v) { const c = colegas.get(id); if (c) { c.rel.chega(t); c.tr.poe(t, v); } },
  disparo(id, arma, x, y, z, yaw, pit) {
    const c = colegas.get(id), co = Math.cos(pit), dx = -Math.sin(yaw) * co, dy = Math.sin(pit), dz = -Math.cos(yaw) * co, A_ = ARMAS[arma]; if (!c || !A_) return; som.toca(A_.som, longe({ x, y, z }) * .7); solta(x + dx * .8, y - .25, z + dz * .8, ['#ffe27a', '#f0542d'], 3, 1, .04);
    if (arma == 2) { tiros.push({ x: x + dx * .4, y: y - .12, z: z + dz * .4, vx: dx * 15, vy: dy * 15 + 1, vz: dz * 15, meu: 1, amigo: 1, v: 4, m: sprite(icone.panetone, planoC, .38, .38) }); return; }
    for (let i = 0; i < Math.min(4, A_.n); i++) { const e = A_.esp, a = dx + rnd(-e, e), b = dy + rnd(-e, e), k = dz + rnd(-e, e), n = Math.hypot(a, b, k), d = raio(x, y, z, a / n, b / n, k / n, 40); if (d < 40) solta(x + a / n * (d - .05), y + b / n * (d - .05), z + k / n * (d - .05), ['#fff', '#cfc9bb', '#f6cf1c'], 3, 1.4, .03); }
  },
  monstros(t, l) {
    if (t < tMin) return; tMin = t; const vivos = new Set(); for (const [id, b, x, y, z, hp] of l) { vivos.add(id); if (mortos.has(id)) continue; const e = porId.get(id) || bichoRede(id, Object.keys(TIPOS)[b & 3], x, y, z); e.some = 0; e.tr.poe(t, [x, y, z, b >> 2 & 7, b & 32, hp]); }
    for (const [id, e] of porId) if (!vivos.has(id) && (e.some = e.some || t) < t - 1500) { tira(e.m); porId.delete(id); bichos = bichos.filter(b => b != e); }
  },
});
function camera() { const b = calmo ? 0 : Math.sin(J.bob * 2) * .035, t = calmo ? 0 : tremor * .06; cam.position.set(J.x + rnd(-t, t), J.y + J.olho + b + rnd(-t, t), J.z + rnd(-t, t)); cam.rotation.set(J.pit, J.yaw, modo == 'morto' ? Math.min(.9, J.tm * .8) : 0); }
const escreve = (id, v) => { if ($(id).textContent != v) $(id).textContent = v; };
function painel() {
  escreve('hp', Math.ceil(J.hp)); escreve('ar', Math.ceil(J.ar)); escreve('am', J.am[J.arma]); escreve('an', ARMAS[J.arma].nome); escreve('pt', J.pts); $('cracha').className = J.cracha ? 'tem' : ''; $('chaveh').className = J.chave ? 'tem' : ''; if (rede.sala) escreve('rede', `Sala ${rede.sala} · ${colegas.size + 1} na equipe · ${rede.anfitriao ? 'anfitrião' : rede.ping + ' ms'}`); desenhaCara(cg, J.hp, J.dor > 0, J.riso > 0); $('flash').style.opacity = calmo ? fl * .4 : fl; if (J.chefe) $('chefeb').style.width = Math.max(0, J.chefe.hp / J.chefe.max * 100) + '%'; if (tFala <= 0) escreve('fala', ''); if (tMsg <= 0) escreve('msg', objetivo());
  og.clearRect(0, 0, W, H); if (modo != 'jogo') return; if (J.chute > 0) desenhaChute(og, 1 - J.chute / .4, W, H); desenhaArma(og, J.arma, J.tiro, calmo ? 0 : J.bob, W, H);
  const cx = W >> 1, cy = H >> 1; og.fillStyle = '#f6cf1c'; for (const [a, b, c, d] of [[-6, 0, 3, 1], [4, 0, 3, 1], [0, -6, 1, 3], [0, 4, 1, 3]]) og.fillRect(cx + a, cy + b, c, d);
  if (mapaOn) { const bx = J.z < -.3, [mx, mz, mw, mh] = bx ? [-.6, -21.6, 31.2, 21.6] : [-31, -.8, 62, 24.6], aqui = z => z < -.3 == bx, e = Math.min((W - 20) / mw, (H - 20) / mh), px = x => (W - mw * e) / 2 + (x - mx) * e, pz = z => (H - mh * e) / 2 + (z - mz) * e, p0 = bx ? PB : 0; og.fillStyle = '#0f1033d8'; og.fillRect(0, 0, W, H); for (const c of colis) if (aqui((c.z0 + c.z1) / 2) && c.on && c.x1 - c.x0 + c.z1 - c.z0 < 47 && (c.esc || (c.y1 - p0 > .5 && c.y0 - p0 < 1.6))) { og.fillStyle = c.esc ? '#1f8a3b' : c.y1 - p0 > 2.1 ? '#f4f1ea' : '#6f76b8'; og.fillRect(px(c.x0), pz(c.z0), Math.max(1, (c.x1 - c.x0) * e), Math.max(1, (c.z1 - c.z0) * e)); } const pt = (x, z, c, r = 2) => { if (!aqui(z)) return; og.fillStyle = c; og.fillRect(px(x) - r, pz(z) - r, r * 2, r * 2); }; pt(24, 12, '#c81d5a', 3); pt(-2, 8.85, '#1f6fc4', 3); if (!J.chave) { pt(26.8, -4.2, '#f6cf1c', 3); pt(22.2, .3, '#54d46a', 3); } else if (!J.cracha) pt(29.2, 6, '#f6cf1c', 3); for (const q of maquinas) pt(q.x, q.z, '#b8742c', 1.5); for (const c of colegas.values()) pt(c.x, c.z, CORES[c.id % 8], 2.5); for (const b of bichos) if (b.est != 'morto' && b.est != 'quieto') pt(b.x, b.z, '#f0542d', 1.5); og.save(); og.translate(px(J.x), pz(J.z)); og.rotate(-J.yaw); P(og, '#54d46a', [[0, -6], [4, 4], [-4, 4]]); og.restore();
    if (rede.sala) placar.forEach(([id, p, m, g], i) => { R(og, '#0f1033', 4, 4 + i * 11, 118, 10); T(og, CORES[id % 8], `${quem(id)}  ${p} pts  ${m} ✕  ${g} ms`, 6, 12 + i * 11, '8px sans-serif'); });
  }
}

// ---------- telas e controles ----------
const mostra = id => { for (const s of ['inicio', 'pausa', 'fim']) $(s).hidden = s != id; const j = !id; for (const s of ['hud', 'msg', 'fala', 'over']) $(s).style.visibility = j ? '' : 'hidden'; $('toque').hidden = !(j && toque.on); $('rede').hidden = !rede.sala || !j; if (!j) $('chefe').hidden = true; else $('chefe').hidden = !(J && J.chefe && J.chefe.hp > 0); };
function trava(a) { auto = a === true; if (toque.on || livre) return; const nao = () => { if (!auto) livre = true; }; try { const p = $('gl').requestPointerLock(); if (p && p.catch) p.catch(nao); } catch (e) { nao(); } } // a: sem clique do jogador, o navegador pode recusar; o próximo clique resolve
document.addEventListener('pointerlockerror', () => { if (!auto) livre = true; }); document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && modo == 'jogo' && !livre) pausa(); });
const solta_ = () => { for (const k in tecla) tecla[k] = 0; toque.mx = toque.mz = 0; if (document.pointerLockElement) document.exitPointerLock(); };
function comeca(d) { if (rede.sala) { rede.envia({ t: 'reinicia' }); return; } som.liga(); for (const k in tecla) tecla[k] = 0; toque.mx = toque.mz = 0; novo(d); modo = 'jogo'; mostra(); trava(); fala('Hora extra? Só se for na pancada.', true); }
function pausa() { if (modo != 'jogo') return; modo = 'pausa'; solta_(); mostra('pausa'); $('pausan').hidden = !rede.sala; $('codigos').textContent = rede.sala || ''; $('convida').hidden = !rede.direto; $('convida').textContent = 'Copiar convite'; if (!rede.sala) som.pausa(true); $('volta').focus(); }
function volta() { modo = 'jogo'; som.pausa(false); mostra(); trava(); }
function encerra(v) {
  modo = 'fim'; solta_(); mostra('fim'); const s = tempo | 0, t = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'), n = Object.keys(J.seg).length; let rec = 0; try { rec = +localStorage.getItem('prazofatal-rec') || 0; if (J.pts > rec) localStorage.setItem('prazofatal-rec', J.pts); } catch (e) { }
  $('fimt').textContent = v ? 'Entregue!' : 'Fora do prazo'; $('fimp').textContent = v ? 'O render terminou, a sala está livre e ninguém vai perguntar dos monitores.' : 'Os monstros assumiram a pauta. O cliente nem notou a diferença.'; $('fimr').innerHTML = [['Dificuldade', DIF[dif].n], ['Tempo', t], ['Monstros eliminados', J.mortes], ['Segredos', n + ' de 3'], ['Claquetes', J.takes + ' de 3'], ['Monitores quebrados', J.mon || 0], ['Pontos', J.pts], ['Recorde', Math.max(rec, J.pts)]].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join(''); $('equipe').replaceChildren(...(rede.sala ? [...placar].sort((a, b) => b[1] - a[1]) : []).map(([id, p, m]) => { const l = document.createElement('li'); l.textContent = `${quem(id)}: ${id == rede.id ? J.pts : p} pontos, ${m} monstros`; l.style.color = CORES[id % 8]; return l; })); $('menu').textContent = rede.sala ? 'Sair da sala' : 'Mudar dificuldade'; $('denovo').focus();
}
function vence() { const p = portas.find(p => p.nome == 'saida'); p.abre = true; som.toca('fim'); J.pts += Math.max(0, 3000 - (tempo | 0) * 5); som.fala('Partiu, férias.'); encerra(true); }
$('dif').onclick = e => { const b = e.target.closest('button'); if (b) comeca(+b.dataset.d); }; $('volta').onclick = volta; const inicio = () => { $('fim').hidden = true; if (rede.sala) { rede.envia({ t: 'sai' }); rede.sala = null; for (const id of [...colegas.keys()]) tiraColega(id); } som.pausa(false); novo(1); modo = 'inicio'; mostra('inicio'); }; $('sair').onclick = $('menu').onclick = inicio; $('denovo').onclick = () => comeca(dif);
// sala de espera do multiplayer
const avisa = s => { $('aviso').textContent = s; };
let vistas = ''; // só redesenha quando muda, para não atrapalhar um clique
function listaSalas(l) { const j = JSON.stringify(l); if (j == vistas) return; vistas = j; $('semsala').textContent = l ? 'Nenhuma sala aberta agora. Crie a sua: ela aparece aqui para os outros.' : 'Não consegui ver as salas. Tentando de novo…'; l = l || []; $('salas').replaceChildren(...l.map(([c, n, max, d, dono]) => { const b = document.createElement('button'); b.textContent = `Sala de ${dono} · ${DIF[d].n} · ${n} de ${max}${n >= max ? ' · cheia' : ''}`; b.disabled = n >= max; b.onclick = () => entra(c); return b; })); $('semsala').hidden = l.length > 0; }
const entra = async (sala, d) => { guarda(); som.liga(); avisa('Conectando…'); if (await rede.conecta()) { if (!rede.direto) avisa(''); rede.envia({ t: 'entra', nome: $('nome').value, sala, dif: d, aberta: $('aberta').checked, h: assinatura() }); } };
const abreGrupo = async v => { $('solo').hidden = v; $('grupo').hidden = !v; if (!v) return; $('direton').hidden = $('abertal').hidden = !rede.direto; $('nome').focus(); avisa('Procurando o servidor…'); if (await rede.conecta()) { avisa(''); rede.envia({ t: 'lista' }); } };
$('multi').onclick = () => abreGrupo(true); $('volta1').onclick = () => { if (rede.direto) rede.envia({ t: 'sai' }); avisa(''); abreGrupo(false); }; $('cria').onclick = e => { const b = e.target.closest('button'); if (b) entra('', +b.dataset.d); }; $('entrar').onsubmit = e => { e.preventDefault(); const c = $('codigo').value.trim(); if (c) entra(c); else avisa('Digite o código de 4 letras da sala.'); };
$('convida').onclick = async () => { const u = location.origin + location.pathname + '?c=' + rede.sala; try { await navigator.clipboard.writeText(u); $('convida').textContent = 'Convite copiado'; } catch (e) { prompt('Copie o convite:', u); } };
{ const c = new URLSearchParams(location.search).get('c'); if (/^[a-z]{4}$/i.test(c || '')) setTimeout(() => { abreGrupo(true); $('codigo').value = c.toUpperCase(); }); }
setInterval(() => { if (!$('inicio').hidden && !$('grupo').hidden && !document.hidden && (rede.ligada || rede.direto && location.protocol.startsWith('http'))) rede.envia({ t: 'lista' }); }, 3000);
const guarda = () => { try { localStorage.setItem('prazofatal', JSON.stringify({ sens, vol: $('vol').value, nome: $('nome').value })); } catch (e) { } }; $('sens').oninput = e => { sens = +e.target.value; guarda(); }; $('vol').oninput = e => { som.vol(e.target.value / 10); guarda(); };
addEventListener('keydown', e => {
  if (modo == 'pausa' && (e.code == 'KeyP' || e.code == 'Escape')) { volta(); return; } if (modo != 'jogo') return; if (!e.metaKey) e.preventDefault(); if (e.repeat) return; tecla[e.code] = 1;
  ({ KeyE: usa, Enter: usa, KeyF: chuta, KeyQ: chuta, Digit1: () => troca(0), Digit2: () => troca(1), Digit3: () => troca(2), Tab: () => mapaOn = !mapaOn, KeyP: pausa, Escape: pausa, KeyM: () => msg(som.muda() ? 'Som desligado' : 'Som ligado', 2) })[e.code]?.();
}); addEventListener('keyup', e => { tecla[e.code] = 0; }); addEventListener('blur', () => { if (modo == 'jogo') pausa(); });
const olha = (x, y, k) => { J.yaw -= x * k; J.pit = Math.max(-1.3, Math.min(1.3, J.pit - y * k)); }; const jg = $('jogo');
jg.addEventListener('contextmenu', e => e.preventDefault()); jg.addEventListener('wheel', e => { if (modo == 'jogo') proxima(e.deltaY > 0 ? 1 : -1); }, { passive: true });
const dedos = {}; jg.addEventListener('pointerdown', e => {
  if (modo != 'jogo') return; if (e.pointerType != 'touch') { if (!document.pointerLockElement && !livre) trava(); if (e.button == 0) tecla.fogo = 1; if (e.button == 2) chuta(); return; }
  const a = e.target.dataset.t; dedos[e.pointerId] = { a, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, anda: !a && e.clientX < innerWidth * .45 }; if (a == 'fire') tecla.fogo = 1; if (a == 'jump') toque.pula = 1; if (a == 'use') usa(); if (a == 'next') proxima(1); if (a == 'kick') chuta(); if (a == 'pause') pausa();
});
addEventListener('pointermove', e => { if (modo != 'jogo') return; if (e.pointerType != 'touch') { olha(e.movementX, e.movementY, sens * .0002); return; } const d = dedos[e.pointerId]; if (!d) return; if (d.anda) { const l = v => Math.max(-1, Math.min(1, v / 50)); toque.mx = l(e.clientX - d.x0); toque.mz = l(e.clientY - d.y0); } else { olha(e.clientX - d.x, e.clientY - d.y, sens * .0005); d.x = e.clientX; d.y = e.clientY; } });
const larga = e => { if (e.pointerType != 'touch') { tecla.fogo = 0; return; } const d = dedos[e.pointerId]; if (!d) return; if (d.anda) toque.mx = toque.mz = 0; if (d.a == 'fire') tecla.fogo = 0; delete dedos[e.pointerId]; }; addEventListener('pointerup', larga); addEventListener('pointercancel', larga);
addEventListener('pointerdown', e => { if (e.pointerType == 'touch') toque.on = true; }, true);

// ---------- laço ----------
function quadro(dt) {
  if (modo == 'jogo' || modo == 'morto' || (rede.sala && modo == 'pausa')) { for (let r = Math.min(dt, .1); r > 0; r -= .025) passoJogo(Math.min(r, .025)); camera(); if (rede.sala) atualizaRede(dt); painel(); retorno(dt); }
  else if (modo == 'inicio') { tempo += dt; const a = calmo ? 0 : Math.sin(tempo * .13) * .28; cam.position.set(9.4, 1.75, 8.3); cam.rotation.set(-.03, 1.62 + .5 + a, 0); for (const e of bichos) { e.f += dt; e.m.material.map = quadros[e.tipo][(e.f * 4 | 0) % 2]; e.m.rotation.y = Math.atan2(cam.position.x - e.x, cam.position.z - e.z); } for (const i of itens) { i.m.position.set(i.x, i.y + .08, i.z); i.m.rotation.y = Math.atan2(cam.position.x - i.x, cam.position.z - i.z); } }
  ren.render(cena, cam);
}
novo(1); mostra('inicio'); let ant = performance.now(); (function laco(t) { requestAnimationFrame(laco); if (window.__teste) return; const dt = Math.max(0, (t || ant) - ant) / 1000; ant = t || ant; quadro(dt); })();
window.prazoFatal = { quadro, passoJogo, comeca, usa, atira, bicho, campo, colegas, rede, get itens() { return itens; }, get J() { return J; }, get bichos() { return bichos; }, get modo() { return modo; }, get tempo() { return tempo; }, tecla, portas, portal, ferir };
}
