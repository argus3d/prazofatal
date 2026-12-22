// MAPA: o escritório das fotos. x cresce para leste, z para sul. O mural fica na parede oeste (x=0),
// as persianas na parede norte (z=0) e as janelas de ferro na parede sul (z=13). Unidade: metro.
// Ao sul (z > 13.3) fica a ala de estúdios. Ao norte (z < 0) uma escada desce para o andar de baixo (y = PB):
// ele fica ao lado do escritório, nunca embaixo, e por isso cada ponto (x, z) tem um só piso.
const ALT = 3.2, PISO2 = .25, HG = 6; // pé-direito, altura do tablado e pé-direito do galpão do Seu Chico
const GAL = { x0: -30, x1: -5.6, z0: 0, z1: 20 }; // galpão de equipamentos
let X, cena, colis = [], portas = [], alvos = [], soltos = [], maquinas = [], estudios = [], matCor, matTex = {};
const ESC = { x0: 21.2, x1: 23.2, z0: -1.5, z1: -7.5, n: 20 }; // escada: topo em z0, pé em z1
const naEscada = (x, z) => z < -.3 && z > ESC.z1 && x > ESC.x0 && x < ESC.x1;
const base = z => z < -.3 ? PB : 0; // piso mais baixo do ponto
const teto = (x, z) => x < GAL.x1 && z > 0 ? HG : z < -.3 && !naEscada(x, z) ? PB + 3 : ALT;
function terreno(x, z) { if (naEscada(x, z)) return z > ESC.z0 ? 0 : (z - ESC.z0) * PB / (ESC.z1 - ESC.z0); return z < -.3 ? PB : x < 0 ? PISO2 : 0; } // altura do chão sem os móveis

// Junta muitas caixas coloridas em uma única malha
class Bloco {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.o = [0, 0, 0, 0]; }
  em(x, y, z, r = 0) { this.o = [x, y, z, r]; return this; }
  caixa(x, y, z, w, h, d, cor, ry = 0) { // y é a base
    const [ox, oy, oz, or] = this.o, c = new THREE.Color(cor), F = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
    const gira = (a, b, r) => [a * Math.cos(r) + b * Math.sin(r), -a * Math.sin(r) + b * Math.cos(r)];
    for (const f of F) {
      const u = f[1] ? [1, 0, 0] : [f[2], 0, -f[0]], v = f[1] ? [0, 0, -f[1]] : [0, 1, 0], b = this.p.length / 3;
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = [0, 1, 2].map(k => (f[k] + u[k] * s + v[k] * t) / 2 * [w, h, d][k]);
        let [a, e] = gira(q[0], q[2], ry);[a, e] = gira(a + x, e + z, or); this.p.push(ox + a, oy + y + h / 2 + q[1], oz + e);
        const [na, ne] = gira(f[0], f[2], ry + or); this.n.push(na, f[1], ne); this.c.push(c.r, c.g, c.b);
      }
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this;
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(this.i); return g; }
  malha() { return new THREE.Mesh(this.geo(), matCor); }
}
const colide = (x, z, w, d, y0, y1, extra) => { const c = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1, on: true, ...extra }; colis.push(c); return c; };
function placa(tex, x, y, z, w, h, ry, o = {}) { // imagem plana
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.luz ? new THREE.MeshBasicMaterial({ map: tex, transparent: !!o.t, side: o.d ? 2 : 0, alphaTest: o.a || 0 }) : new THREE.MeshPhongMaterial({ map: tex, shininess: 0, specular: 0, transparent: !!o.t, side: o.d ? 2 : 0, alphaTest: o.a || 0, depthWrite: !o.t }));
  m.position.set(x, y, z); m.rotation.y = ry; if (o.chao) m.rotation.set(-Math.PI / 2, 0, ry); cena.add(m); return m;
}
function piso(tex, x0, z0, x1, z1, y, teto) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 2, uv.getY(i) * (z1 - z0) / 2);
  const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ map: tex, shininess: 0, specular: 0 })); m.rotation.x = teto ? Math.PI / 2 : -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); cena.add(m);
}

function montaMapa() {
  X = texturas(); matCor = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 0, specular: 0 });
  const B = new Bloco(), N = 0, L_ = -Math.PI / 2, O = Math.PI / 2, S = Math.PI; // direções para onde a face olha: N->+z, O->+x, L_->-x, S->-z
  const parede = (x0, z0, x1, z1, y0 = 0, y1 = ALT, cor = '#efece6') => { B.caixa((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, cor); colide((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y0, y1); };
  // pisos e tetos
  piso(X.carpete, 0, 0, 24, 13, 0); piso(X.carpete, -5, 9, 0, 13, PISO2); piso(X.teto, -5, 0, 24, 13, ALT, true);
  piso(X.carpete, GAL.x1, 0, -.3, 9, PISO2); piso(X.espuma, GAL.x1, 0, -.3, 8.7, ALT - .01, true);
  piso(X.carpete, -4.5, 13, .5, 17, PISO2); piso(X.teto, -4.5, 13.3, .5, 17, ALT, true); piso(X.sala, 24, 3, 30, 9, 0); piso(X.teto, 24.3, 3, 30, 9, ALT, true); piso(X.carpete, 24, 11, 27, 13, 0); piso(X.teto, 24.3, 11, 27, 13, ALT, true);
  colide(-15, 10, 30, 20, -1, PISO2); // tablado inteiro, com o galpão
  B.caixa(.01, 0, 11, .03, PISO2, 4, '#4d5256'); for (let i = 0; i < 4; i++) B.caixa(.02, PISO2 - .06, 9.5 + i, .05, .07, .28, '#f1d419');
  // paredes do salão
  parede(GAL.x1, -.3, ESC.x0, 0); parede(ESC.x1, -.3, 24.3, 0); parede(ESC.x0, -.3, ESC.x1, 0, 2.4); parede(-.3, 0, 0, 9);
  parede(GAL.x1, 8.7, -2.6, 9); parede(-1.4, 8.7, -.3, 9); parede(-2.6, 8.7, -1.4, 9, 2.4); // parede da porta do estúdio
  parede(-5.3, 9, -5, 13.3); parede(-5, 13, -2.6, 13.3); parede(-1.4, 13, 21.9, 13.3); parede(23.3, 13, 24.3, 13.3); parede(21.9, 13, 23.3, 13.3, 2.3); parede(-2.6, 13, -1.4, 13.3, 2.4);
  parede(24, 0, 24.3, 5); parede(24, 6.2, 24.3, 11.3); parede(24, 5, 24.3, 6.2, 2.2); parede(24, 11.3, 24.3, 12.7, 2.3); parede(24, 12.7, 24.3, 13);
  // depósito de Natal, sala do servidor, corredor da saída, estúdio
  parede(-4.8, 13.3, -4.5, 17.3); parede(.5, 13.3, .8, 17.3); parede(-4.8, 17, .8, 17.3);
  parede(24.3, 2.7, 30.3, 3, 0, ALT, '#5c6472'); parede(24.3, 9, 30.3, 9.3, 0, ALT, '#5c6472'); parede(30, 3, 30.3, 9, 0, ALT, '#5c6472');
  parede(24.3, 10.7, 27.3, 11); parede(24.3, 13, 27.3, 13.3); parede(27, 11, 27.3, 13, 0, ALT, '#fff6c8');
  // rodapés
  for (const [x, z, w, d] of [[10.6, .02, 21.2, .04], [23.6, .02, .8, .04], [.02, 4.5, .04, 9], [10.95, 12.98, 21.9, .04], [23.65, 12.98, .7, .04], [23.98, 2.5, .04, 5], [23.98, 8.7, .04, 5]]) B.caixa(x, 0, z, w, .22, d, '#d9dad6');
  // parede do mural
  placa(X.mural, .012, ALT / 2 + .1, 4.5, 9, ALT - .2, O); placa(X.qr, .014, 1.55, 8.1, .32, .32, O);
  const ar = (x, y, z, ry) => { B.em(x, y, z, ry).caixa(0, 0, .13, 1.6, .42, .26, '#f3f3f0').caixa(0, .02, .2, 1.4, .07, .14, '#33363a').caixa(-.65, .16, .265, .08, .18, .01, '#c9cdd0').em(0, 0, 0); };
  ar(0, 2.5, 4.3, O); ar(24, 2.4, 2, L_); placa(X.painel, 23.985, 1.6, 2, 1.7, .8, L_);
  // persianas ao norte, janelas de ferro ao sul
  for (const x of [1.9, 6, 10.1, 14.2, 18.3]) placa(X.persiana, x, 1.85, .015, 3, 1.85, N, { luz: 1 });
  for (const x of [2.6, 6.8, 11, 15.4]) placa(X.janela, x, 1.95, 12.985, 3, 1.9, S, { luz: 1 });
  // luminárias
  for (let x = 2.2; x < 24; x += 4) for (const z of [2.2, 6.4, 10.6]) placa(X.luz, x, ALT - .02, z, 1.9, .48, 0).rotation.set(Math.PI / 2, 0, 0);
  for (const [x, z] of [[-2.5, 11], [-2, 15], [27, 6], [25.6, 12]]) placa(X.luz, x, ALT - .03, z, 1.4, .4, 0).rotation.set(Math.PI / 2, 0, 0);
  cena.traverse(m => { if (m.material && m.material.map === X.luz) m.material = matTex.luz || (matTex.luz = new THREE.MeshBasicMaterial({ map: X.luz })); });
  // tablado: armários com a chave na porta de baixo
  placa(X.armario, -4.6, 1.35 + PISO2 / 2, 11.1, 3.2, 2.3, O); B.caixa(-4.82, PISO2, 11.1, .4, 2.3, 3.2, '#d2d6d4'); colide(-4.8, 11.1, .4, 3.2, 0, 2.5);
  placa(X.festao, -2, 1.45, 13.1, 1.2, 2.3, 0, { a: .5, d: 1 }); B.caixa(-2, 2.35, 8.99, 1.4, .1, .06, '#cfc9b6').caixa(-2.65, .25, 8.99, .1, 2.15, .06, '#cfc9b6').caixa(-1.35, .25, 8.99, .1, 2.15, .06, '#cfc9b6');
  // leste: divisória com quadro branco, parede de valores, porta de incêndio
  B.caixa(21.8, 0, 8.4, .12, 2.1, 2.5, '#f4f3ef'); colide(21.8, 8.4, .12, 2.5, 0, 2.1); placa(X.quadro, 21.73, 1.2, 8.4, 2.35, 1.75, L_); placa(X.valores, 23.985, 1.75, 10.1, 1.5, 2.5, L_);
  B.caixa(23.95, 0, 11, .07, ALT, .07, '#c8201f').caixa(23.9, 1.15, 12.86, .16, .5, .2, '#c8201f');
  // colunas de eletroduto
  for (const [x, z] of [[4.2, 5.6], [9.2, 6.2], [14.2, 6.2], [19, 6.2]]) { B.caixa(x, 0, z, .07, ALT, .07, '#f2f2f4').caixa(x + .1, 0, z, .07, ALT, .07, '#e6e6ea').caixa(x + .05, .35, z + .06, .16, .28, .06, '#e9e9e6'); colide(x + .05, z, .2, .12, 0, ALT); }

  // mesa de trabalho. local: usuário em +z
  const gm = { corpo: new Bloco().caixa(0, .1, 0, .56, .35, .04, '#17181b').caixa(0, 0, 0, .06, .14, .05, '#222').caixa(0, 0, 0, .26, .015, .18, '#222').caixa(.17, .16, -.022, .1, .04, .006, '#e9d21c').caixa(-.1, .2, -.022, .1, .04, .006, '#ddd').geo(), tela: new THREE.PlaneGeometry(.52, .31) };
  const telas = X.telas.map(t => new THREE.MeshBasicMaterial({ map: t })), rach = new THREE.MeshBasicMaterial({ map: X.quebrada }); let nt = 0;
  const gCad = new Bloco().caixa(0, .42, 0, .46, .07, .44, '#1b1b1e').caixa(0, .55, .21, .42, .5, .06, '#1f1f23').caixa(0, .14, 0, .06, .3, .06, '#333').caixa(0, .05, 0, .56, .05, .07, '#151517').caixa(0, .05, 0, .07, .05, .56, '#151517').caixa(.26, .6, 0, .05, .04, .28, '#222').caixa(-.26, .6, 0, .05, .04, .28, '#222').geo();
  const solta = (geo, x, z, r, ry, y = 0, lim = [.3, .3, 23.6, 12.7]) => { const m = new THREE.Mesh(geo, matCor); m.position.set(x, y, z); m.rotation.y = ry; cena.add(m); soltos.push({ m, x0: x, z0: z, r0: ry, x, z, y, r, lim, vx: 0, vz: 0, vr: 0 }); };
  const gLixo = new Bloco().caixa(0, 0, 0, .28, .36, .28, '#1c1d20').caixa(0, .34, 0, .32, .03, .32, '#101113').geo(), gMoc = new Bloco().caixa(0, 0, 0, .34, .5, .22, '#23262b').caixa(0, .06, .13, .26, .24, .08, '#2f343b').geo(), gMoc2 = new Bloco().caixa(0, 0, 0, .34, .48, .22, '#1d2f63').caixa(0, .06, .13, .26, .22, .08, '#e8e8ee').geo();
  function mesa(x, z, ry, o = {}) {
    const c = Math.cos(ry), s = Math.sin(ry), W = (a, b) => [x + a * c + b * s, z - a * s + b * c], v = Math.abs(s) > .5;
    B.em(x, 0, z, ry).caixa(0, .7, 0, 1.6, .05, .76, '#e4e0d2').caixa(-.74, 0, 0, .06, .7, .6, '#c9c6ba').caixa(.74, 0, 0, .06, .7, .6, '#c9c6ba').caixa(0, .3, -.3, 1.45, .4, .03, '#d6d3c7')
      .caixa(.5, 0, .05, .2, .45, .45, '#141518').caixa(.5, .3, .28, .12, .03, .01, '#3a8bff').caixa(-.1, .75, .2, .44, .02, .14, '#1d1e22').caixa(.24, .75, .2, .07, .03, .1, '#1d1e22').caixa(-.62, .75, .15, .09, .1, .09, '#f6f3ec');
    if (nt % 3 == 0) B.caixa(.62, .75, .12, .24, .05, .3, '#1f55a8').caixa(.61, .8, .12, .22, .04, .28, '#ece7da').caixa(.62, .84, .11, .23, .04, .29, '#7a2f8a').caixa(.6, .88, .1, .2, .16, .04, '#e9e4f2', .3);
    if (nt % 4 == 1) B.caixa(-.66, .75, -.12, .15, .13, .15, '#ef7a1f').caixa(-.66, .88, -.12, .03, .05, .03, '#2f7d2d');
    if (nt % 4 == 2) B.caixa(.62, .75, .1, .3, .02, .22, '#26272b').caixa(.62, .77, .1, .22, .004, .15, '#3d3f46'); B.em(0, 0, 0);
    colide(x, z, v ? .76 : 1.6, v ? 1.6 : .76, 0, .75);
    for (const d of (o.um ? [0] : [-.32, .32])) {
      const [mx, mz] = W(d, -.18), g = new THREE.Group(); g.add(new THREE.Mesh(gm.corpo, matCor)); const t = new THREE.Mesh(gm.tela, telas[(nt++ * 7 + (nt >> 2)) % 4]); t.position.set(0, .275, .022); g.add(t); g.position.set(mx, .75, mz); g.rotation.y = ry - d * .5; cena.add(g);
      alvos.push({ tipo: 'monitor', x: mx, y: 1.02, z: mz, r: .27, hp: 12, hp0: 12, g, t, bom: t.material, ruim: rach });
    }
    if (!o.semmeia) { const [a, b] = W(.62 * (nt % 4 < 2 ? 1 : -1), -.33); placa(X.meia, a, .93, b, .26, .36, ry, { a: .5, d: 1 }); }
    if (o.acr) { const [a, b] = W(0, -.4), m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .75), new THREE.MeshBasicMaterial({ color: '#d5eef5', transparent: true, opacity: .16, side: 2, depthWrite: false })); m.position.set(a, 1.12, b); m.rotation.y = ry; cena.add(m); }
    placa(X.sombra, x, .012, z, v ? 1.6 : 2.3, v ? 2.3 : 1.6, 0, { t: 1, chao: 1 }); if (nt % 2 == 0) { const [a, b] = W(.2, -.65); placa(X.cabo, a, .02, b, 1.6, .8, nt, { t: 1, chao: 1 }); }
    const [a, b] = W(rnd(-.2, .2), .72); solta(gCad, a, b, .3, ry + rnd(-.5, .5), 0, o.lim); const [e, f] = W(1.02, .1); solta(nt % 3 ? gLixo : (nt % 2 ? gMoc : gMoc2), e, f, .17, ry, 0, o.lim);
  }
  // ilhas centrais (duas mesas de costas uma para a outra) ao redor das colunas
  mesa(3.55, 5.6, -Math.PI / 2, { acr: 1 }); mesa(4.85, 5.6, Math.PI / 2);
  for (const x of [8.7, 13.7, 18.5]) { mesa(x, 5.75, S, { acr: 1 }); mesa(x, 6.65, 0); }
  for (const x of [3.6, 7.4, 11.3, 15.2, 19.2]) mesa(x, 1.75, S);
  for (const x of [13, 16.4, 19.6]) mesa(x, 11.2, 0);
  // copa, poltronas, estante de livros
  B.em(8.6, 0, 12.55); for (const y of [.18, .55, .92]) B.caixa(0, y, 0, .95, .04, .42, '#24262a'); for (const [a, b] of [[-.46, -.2], [.46, -.2], [-.46, .2], [.46, .2]]) B.caixa(a, 0, b, .03, 1.02, .03, '#c4c8cc');
  B.caixa(-.2, .96, 0, .13, .32, .13, '#2a2c30').caixa(.05, .96, 0, .17, .28, .2, '#a3182a').caixa(.3, .96, 0, .2, .3, .2, '#1b1b1e').caixa(.3, .98, -.02, .13, .12, .2, '#5a3218').caixa(-.2, .22, 0, .3, .24, .24, '#5c1c17').em(0, 0, 0); colide(8.6, 12.55, .95, .45, 0, 1.0);
  B.caixa(9.6, .42, 12.5, .5, .03, .5, '#f4f2ec').caixa(9.6, 0, 12.5, .06, .42, .06, '#c99a5a').caixa(9.55, .45, 12.5, .12, .22, .12, '#e8e8ea').caixa(9.72, .45, 12.45, .07, .2, .07, '#d43a2c'); colide(9.6, 12.5, .5, .5, 0, .45);
  for (const x of [6.7, 5.4]) { B.em(x, 0, 12.4).caixa(0, .08, 0, .8, .36, .7, '#5e1a1c').caixa(0, .4, .3, .8, .45, .16, '#6d2022').caixa(-.35, .4, 0, .14, .26, .7, '#6d2022').caixa(.35, .4, 0, .14, .26, .7, '#6d2022').em(0, 0, 0); colide(x, 12.4, .8, .75, 0, .46); colide(x, 12.72, .8, .16, 0, .85); }
  B.caixa(3.4, 0, 12.6, 1.3, .95, .55, '#1b1b1f').caixa(3.4, .95, 12.75, 1.25, 1.05, .2, '#5a5d63'); colide(3.4, 12.6, 1.3, .6, 0, 2); placa(X.estante, 3.4, 1.48, 12.63, 1.2, 1.02, S);
  // fardo de água
  { const b = new Bloco(); for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) b.caixa(i * .11 - .16, 0, k * .11 - .11, .09, .26, .09, '#35b8c9').caixa(i * .11 - .16, .26, k * .11 - .11, .04, .04, .04, '#d43a6c'); const m = b.malha(); m.position.set(7.35, 0, 7.4); cena.add(m); alvos.push({ tipo: 'agua', x: 7.35, y: .16, z: 7.4, r: .26, hp: 8, hp0: 8, g: m }); }
  // extintores
  for (const [x, z] of [[23.8, 10.95], [.18, 12.8], [12.1, .2], [-.6, 8.4], [24.6, 8.7], [21.2, 12.8]]) { const y = x < 0 ? PISO2 : 0, m = new Bloco().caixa(0, 0, 0, .2, .52, .2, '#d11f1f').caixa(0, .2, 0, .21, .12, .21, '#f3f0e6').caixa(0, .52, 0, .08, .1, .08, '#222').caixa(.08, .5, 0, .16, .04, .05, '#222').malha(); m.position.set(x, y, z); cena.add(m); alvos.push({ tipo: 'extintor', x, y: y + .3, z, r: .24, hp: 10, hp0: 10, g: m }); }
  // depósito de Natal: caixas e árvore
  for (const [x, z, w, c] of [[-3.9, 16.4, .9, '#b8864a'], [-3.9, 15.3, .7, '#c99a5a'], [0, 16.5, .8, '#b8864a']]) { B.caixa(x, PISO2, z, w, .7, w, c).caixa(x, PISO2 + .7, z, w * .2, .01, w, '#e9d9a8'); colide(x, z, w, w, 0, PISO2 + .7); }
  for (let i = 0; i < 6; i++) B.caixa(-2, PISO2 + .2 + i * .27, 16.4, 1.05 - i * .16, .28, 1.05 - i * .16, i % 2 ? '#1c7a34' : '#22933f', i * .4); B.caixa(-2, PISO2 + 1.82, 16.4, .14, .18, .14, '#f6cf1c', .7); colide(-2, 16.4, .7, .7, 0, 2);
  // sala do servidor
  for (const z of [3.5, 8.5]) for (const x of [26.4, 27.5, 28.6]) { B.caixa(x, 0, z, .9, 2.2, .8, '#1a1c22'); colide(x, z, .9, .8, 0, 2.2); placa(X.sala, x, 1.1, z + (z < 6 ? .41 : -.41), .85, 2.1, z < 6 ? 0 : S, { luz: 1 }); }
  B.caixa(29.2, 0, 6, .6, .8, .6, '#6a6e7c'); colide(29.2, 6, .6, .6, 0, .8);
  // estúdio: refletores, câmeras em tripé, teleprompter, espuma acústica
  piso2Parede(X.espuma, -4.1, 1.7, 8.69, 2.9, 2.9, S, 2); piso2Parede(X.espuma, -.31, 1.7, 4.4, 8.6, 2.9, L_, 4);
  for (const [x, z] of [[-4.2, 1.6]]) { B.caixa(x, PISO2, z, .05, 2, .05, '#222').caixa(x, PISO2, z, .6, .04, .05, '#222').caixa(x, PISO2, z, .05, .04, .6, '#222').caixa(x, 2.1, z, .16, .7, .9, '#191a1e'); colide(x, z, .25, .25, 0, 2.6); const m = new THREE.Mesh(new THREE.PlaneGeometry(.84, .62), new THREE.MeshBasicMaterial({ color: '#fffbe8' })); m.position.set(x - .085, 2.45, z); m.rotation.y = L_; cena.add(m); }
  for (const z of [3, 5.4]) { B.caixa(-3, PISO2, z, .08, 1.15, .08, '#26272c').caixa(-3, PISO2, z, .7, .04, .06, '#26272c').caixa(-3, PISO2, z, .06, .04, .7, '#26272c').caixa(-3, 1.4, z, .5, .28, .24, '#17181b').caixa(-3.32, 1.45, z, .2, .18, .18, '#0d0d10').caixa(-3, 1.68, z, .2, .05, .05, '#d11f1f'); colide(-3, z, .35, .35, 0, 1.7); }
  cena.add(B.malha());

  // portas
  const porta = (nome, tex, x, z, w, h, y, eixoX) => { const m = new THREE.Mesh(new THREE.BoxGeometry(eixoX ? w : .12, h, eixoX ? .12 : w), new THREE.MeshPhongMaterial({ map: tex, shininess: 0, specular: 0 })); m.position.set(x, y + h / 2, z); cena.add(m); const p = { nome, m, x, z, y0: y + h / 2, h, a: 0, abre: false, c: colide(x, z, eixoX ? w : .3, eixoX ? .3 : w, 0, y + h) }; portas.push(p); };
  montaGalpao(solta, gCad, gm, telas, rach); montaEstudios(porta, mesa, solta, gCad); montaAndarDeBaixo(solta, gCad);
  // lajes: chão e teto também seguram tiros
  colide(9.5, 11.5, 41.6, 23.6, PB, 0); colide(15, -11, 32, 21.4, PB - 1, PB); colide(12.35, 7.9, 35.9, 30.8, ALT, ALT + .2); colide((GAL.x0 + GAL.x1) / 2, 10, 25, 20.6, HG, HG + .2);
  colide(15, -14.55, 30.6, 13.5, PB + 3, PB + 3.1); colide(10.3, -4.1, 21.2, 7.4, PB + 3, PB + 3.1); colide(26.9, -4.1, 6.8, 7.4, PB + 3, PB + 3.1);
  porta('estudio', X.portaest, -2, 8.85, 1.2, 2.15, PISO2, true); porta('servidor', X.porta, 24.15, 5.6, 1.2, 2.2, 0, false); porta('saida', X.vermelha, 24.1, 12, 1.4, 2.3, 0, false);
}

// ---------- partes novas ----------
// Parede ao longo do eixo x com vãos [de, até]
function muroX(B, x0, x1, z0, z1, vaos, y0, h, hv, cor) {
  const cx = (a, b, ya, yb) => { B.caixa((a + b) / 2, ya, (z0 + z1) / 2, b - a, yb - ya, z1 - z0, cor); colide((a + b) / 2, (z0 + z1) / 2, b - a, z1 - z0, ya, yb); };
  let x = x0; for (const [a, b] of vaos) { cx(x, a, y0, y0 + h); cx(a, b, y0 + hv, y0 + h); x = b; } cx(x, x1, y0, y0 + h);
}
function muroZ(B, x0, x1, z0, z1, vaos, y0, h, hv, cor) {
  const cx = (a, b, ya, yb) => { B.caixa((x0 + x1) / 2, ya, (a + b) / 2, x1 - x0, yb - ya, b - a, cor); colide((x0 + x1) / 2, (a + b) / 2, x1 - x0, b - a, ya, yb); };
  let z = z0; for (const [a, b] of vaos) { cx(z, a, y0, y0 + h); cx(a, b, y0 + hv, y0 + h); z = b; } cx(z, z1, y0, y0 + h);
}
function lampada(x, y, z, w = 1.4, h = .4) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matTex.luz); m.rotation.x = Math.PI / 2; m.position.set(x, y - .02, z); cena.add(m); }
function maquinaCafe(B, x, z, ry) { // y do piso vem do terreno
  const y = terreno(x, z), v = Math.abs(Math.sin(ry)) > .5, f = [Math.sin(ry), Math.cos(ry)];
  B.em(x, y, z, ry).caixa(0, 0, 0, .8, .9, .6, '#5b4634').caixa(0, .9, 0, .84, .04, .64, '#2a2320').caixa(0, .94, -.04, .66, .8, .46, '#1d1e23').caixa(0, 1.74, -.04, .7, .06, .5, '#c02638').caixa(0, .94, .2, .4, .03, .16, '#8d9299').caixa(-.32, .94, .2, .09, .14, .09, '#f4f1ea').caixa(-.32, 1.08, .2, .09, .1, .09, '#e9e4d8').em(0, 0, 0);
  placa(X.cafemaq, x + f[0] * .195, y + 1.34, z + f[1] * .195, .62, .78, ry, { luz: 1 }); colide(x, z, v ? .6 : .8, v ? .8 : .6, y, y + 1.8); maquinas.push({ x, y, z, volta: 0 });
}

// Galpão de equipamentos do Seu Chico: estantes, cases, grua, trilho, videowall e fundo verde gigante.
// As colisões não podem usar sorteio: navegador e servidor precisam do mesmo mapa.
function montaGalpao(solta, gCad, gm, telas, rach) {
  const B = new Bloco(), N = 0, L_ = -Math.PI / 2, O = Math.PI / 2, S = Math.PI, { x0, x1, z1 } = GAL, P2 = PISO2, cz = '#343846', lim = [x0 + .4, 1.3, x1 - .4, z1 - .4];
  const muro = (a, b, c, d, y0 = 0, y1 = HG, cor = cz) => { B.caixa((a + c) / 2, y0, (b + d) / 2, c - a, y1 - y0, d - b, cor); colide((a + c) / 2, (b + d) / 2, c - a, d - b, y0, y1); };
  piso(X.carpete, x0, 0, x1, z1, P2); piso(X.chroma, x0, 2, -24, 18, P2 + .006); piso(X.espuma, x0, 0, x1, z1, HG, true);
  muro(x0 - .3, -.3, x1, 0); muro(x0 - .3, z1, x1 + .3, z1 + .3); muro(x0 - .3, 0, x0, z1); muro(x1, 8.7, x1 + .3, z1); muro(x1, 0, x1 + .3, 8.7, ALT);
  piso2Parede(X.chroma, x0 + .015, HG / 2, 10, 16, HG, O, 8); B.caixa(x0 + .06, P2, 10, .12, .12, 16, '#1fb93a');
  for (const z of [1, 19]) piso2Parede(X.espuma, x0 + .016, HG / 2, z, 2, HG, O, 1); piso2Parede(X.espuma, x1 - .016, 3, 14.4, 11, 5, L_, 6);
  // placas
  placa(letreiro('EQUIPAMENTOS · FALAR COM SEU CHICO', '#f6cf1c', '#1b1d2d'), -2, 2.72 + .1, 9.015, 2.3, .36, N, { luz: 1 });
  placa(letreiro('ASSINE O CADERNINHO', '#c81d2a', '#fff'), -4.4, 2.3, .02, 2, .34, N, { luz: 1 }); placa(letreiro('PEGOU? DEVOLVE!', '#f6cf1c', '#1b1d2d'), -17, 3.6, .02, 6, 1, N, { luz: 1 });
  B.caixa(-4.4, P2, .4, .7, 1, .5, '#5a3218').caixa(-4.4, P2 + 1, .4, .8, .05, .6, '#8a5a35').caixa(-4.4, P2 + 1.05, .42, .34, .04, .44, '#1f55a8').caixa(-4.4, P2 + 1.09, .42, .3, .01, .4, '#fff'); colide(-4.4, .4, .8, .6, 0, P2 + 1.05);
  // uma prateleira de equipamento: câmera, lentes, maleta, baterias, monitorzinho, microfones
  const pega = (k, x, y) => {
    const c = ['#17181b', '#23262d', '#2c3038'][k % 3];
    if (k % 6 == 0) B.caixa(x, y, 0, .3, .24, .3, c).caixa(x, y + .05, .23, .15, .15, .2, '#0d0d10').caixa(x, y + .06, .335, .1, .1, .01, '#3a6ea8').caixa(x, y + .26, 0, .06, .05, .24, '#26272c').caixa(x + .1, y + .2, .155, .04, .03, .01, '#ff2a2a');
    if (k % 6 == 1) for (const d of [-.17, 0, .17]) B.caixa(x + d, y, .05, .13, .2 + Math.abs(d), .13, '#0f1013').caixa(x + d, y + .12, .05, .14, .03, .14, d ? '#c81d2a' : '#f6cf1c');
    if (k % 6 == 2) B.caixa(x, y, 0, .52, .34, .4, ['#f08a24', '#1f6fc4', '#3d434c'][k % 3]).caixa(x, y + .16, .21, .54, .03, .02, '#c6ccd2').caixa(x, y + .22, .22, .16, .05, .03, '#111');
    if (k % 6 == 3) for (const d of [-.18, -.06, .06, .18]) B.caixa(x + d, y, .08, .1, .16, .18, '#2b2e35').caixa(x + d, y + .1, .172, .05, .02, .01, d > .1 ? '#f0542d' : '#54d46a');
    if (k % 6 == 4) B.caixa(x, y + .04, .05, .46, .3, .05, '#101114').caixa(x, y + .07, .078, .4, .23, .005, '#2f7dff').caixa(x, y, .05, .2, .04, .16, '#222');
    if (k % 6 == 5) for (const d of [-.15, 0, .15]) B.caixa(x + d, y, .05, .05, .22, .05, '#8d9299').caixa(x + d, y + .22, .05, .1, .11, .1, d ? '#1b1b1f' : '#c81d5a');
  };
  let ke = 0; const estante = (x, z, w, ry, h = 2.45) => {
    B.em(x, P2, z, ry); for (const a of [-1, 1]) for (const b of [-.36, .36]) B.caixa(a * (w / 2 - .03), 0, b, .06, h, .06, '#f08a24');
    for (let n = 0; n < 4; n++) { const y = .1 + n * .66; B.caixa(0, y, 0, w, .05, .78, '#8d9299'); const q = Math.floor(w / .66); for (let i = 0; i < q; i++) pega(ke++ * 5 + n, (i - (q - 1) / 2) * .66, y + .05); }
    B.em(0, 0, 0); const v = Math.abs(Math.sin(ry)) > .5; colide(x, z, v ? .8 : w, v ? w : .8, 0, P2 + h);
  };
  for (const x of [-27.4, -23.4, -19.4, -15.4, -11.4]) estante(x, .5, 3.5, N); for (const z of [11, 14.8, 18]) estante(x1 - .5, z, 2.7, L_);
  estante(-10.6, 12.6, 3.4, N); estante(-10.6, 16.2, 3.4, S); estante(-17.4, 13.6, 3.4, N);
  // cases com rodinha: servem de cobertura
  const caso = (x, z, w, h, d, cor) => { B.caixa(x, P2 + .1, z, w, h, d, cor); for (const a of [-1, 1]) for (const b of [-1, 1]) B.caixa(x + a * (w / 2 - .02), P2 + .1, z + b * (d / 2 - .02), .06, h + .01, .06, '#c6ccd2').caixa(x + a * (w / 2 - .1), P2, z + b * (d / 2 - .1), .09, .1, .09, '#111'); B.caixa(x, P2 + .1 + h * .68, z, w + .02, .04, d + .02, '#c6ccd2').caixa(x, P2 + .1 + h * .35, z + d / 2 + .01, .3, .1, .02, '#c6ccd2'); colide(x, z, w, d, 0, P2 + .1 + h); };
  for (const a of [[-12, 3.4, 1.4, 1.1, .8, '#1b1c22'], [-12.4, 8.6, 1.2, 1.5, .9, '#23315c'], [-18.8, 7.2, 1.6, 1.1, .9, '#1b1c22'], [-20.6, 16.4, 1.3, 1.5, .9, '#5c1c2a'], [-7.4, 9.9, 1.2, .9, .8, '#1b1c22'], [-26.6, 18.9, 1.5, 1.2, .9, '#23315c'], [-28.9, 18.9, 1.2, 1.7, .9, '#1b1c22'], [-15, 11.6, 1, .8, .7, '#5c1c2a']]) caso(...a);
  // câmeras em tripé, uma de olho no fundo verde e outras espalhadas
  const tripe = (x, z, ry) => { B.em(x, P2, z, ry).caixa(0, 0, 0, .09, 1.3, .09, '#26272c').caixa(0, .02, 0, .9, .04, .06, '#26272c').caixa(0, .02, 0, .06, .04, .9, '#26272c').caixa(0, 1.3, 0, .3, .34, .6, '#17181b').caixa(0, 1.36, .4, .22, .22, .26, '#0d0d10').caixa(0, 1.38, .535, .15, .15, .01, '#3a6ea8').caixa(0, 1.67, -.1, .07, .07, .28, '#26272c').caixa(.2, 1.48, -.26, .2, .14, .03, '#3a8bff').caixa(-.1, 1.64, .24, .06, .06, .06, '#ff2a2a').em(0, 0, 0); colide(x, z, .4, .4, 0, P2 + 1.75); };
  tripe(-22.2, 6.4, L_); tripe(-22.2, 13.6, L_); tripe(-8.6, 7.4, L_); tripe(-14.6, 2.6, .5);
  // trilho com carrinho (dolly)
  for (const x of [-23.45, -22.75]) B.caixa(x, P2, 10, .07, .07, 5.4, '#c6ccd2'); for (let i = 0; i < 7; i++) B.caixa(-23.1, P2, 7.6 + i * .8, .9, .04, .1, '#5a4634');
  B.caixa(-23.1, P2 + .07, 10.4, 1, .16, 1.3, '#26272c').caixa(-23.1, P2 + .23, 10.4, .16, 1.1, .16, '#8d9299').caixa(-23.2, P2 + 1.33, 10.4, .66, .36, .32, '#17181b').caixa(-23.68, P2 + 1.4, 10.4, .3, .22, .22, '#0d0d10').caixa(-22.7, P2 + .23, 10.9, .4, .5, .4, '#c81d5a'); colide(-23.1, 10.4, 1, 1.3, 0, P2 + 1.7);
  // grua: base com contrapeso e braço comprido por cima
  B.caixa(-19.6, P2, 4.2, 1.1, .2, 1.1, '#26272c').caixa(-19.6, P2 + .2, 4.2, .22, 2.9, .22, '#f6cf1c').caixa(-21.6, P2 + 3.05, 4.2, 7.4, .16, .16, '#c6ccd2').caixa(-21.6, P2 + 3.35, 4.2, 7.4, .06, .06, '#8d9299').caixa(-18.1, P2 + 2.75, 4.2, .6, .7, .6, '#1b1c22').caixa(-25.2, P2 + 2.5, 4.2, .08, .6, .08, '#8d9299').caixa(-25.3, P2 + 2.2, 4.2, .6, .34, .32, '#17181b').caixa(-25.72, P2 + 2.27, 4.2, .26, .2, .2, '#0d0d10'); for (let i = 0; i < 9; i++) B.caixa(-24.8 + i * .8, P2 + 3.2, 4.2, .05, .18, .05, '#8d9299'); colide(-19.6, 4.2, 1.1, 1.1, 0, P2 + 1.2); colide(-19.6, 4.2, .3, .3, 0, P2 + 3.2);
  // luz: softboxes para o verde e treliça com refletores
  const face = (x, y, z, w, h, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: '#fffbe8' })); m.position.set(x, y, z); m.rotation.y = ry; cena.add(m); };
  for (const z of [3.2, 16.8]) { B.caixa(-24.6, P2, z, .07, 2.8, .07, '#222').caixa(-24.6, P2, z, .9, .04, .07, '#222').caixa(-24.6, P2, z, .07, .04, .9, '#222').caixa(-24.6, 2.6, z, .24, 1.3, 1.6, '#191a1e'); face(-24.73, 3.25, z, 1.5, 1.2, L_); colide(-24.6, z, .3, .3, 0, 3.9); }
  for (const z of [3.5, 10, 16.5]) { for (const y of [5.1, 5.45]) B.caixa(-17.8, y, z, 24.2, .06, .06, '#c6ccd2'); for (let x = -29; x < -6; x += 1.2) B.caixa(x, 5.1, z, .05, .4, .05, '#8d9299'); for (let x = -27; x < -6; x += 3) { B.caixa(x, 4.62, z, .4, .46, .4, '#17181b').caixa(x, 4.58, z, .3, .04, .3, '#fff3b0'); } }
  for (let x = -27; x < -6; x += 5) for (const z of [6.7, 13.3]) lampada(x, HG, z, 2.4, .6);
  // videowall na parede sul e mesa de corte com monitores que quebram
  const vw = [X.barras, X.azul, X.telao, X.azul, X.fundos[1], X.graficos, X.barras, X.quebrada, X.azul, X.agenda, X.azul, X.barras]; B.caixa(-15.6, 1.35, z1 - .06, 9.8, 4.2, .1, '#0d0e12');
  for (let i = 0; i < 12; i++) placa(vw[i], -19.2 + (i % 4) * 2.4, 2.1 + (i / 4 | 0) * 1.36, z1 - .125, 2.3, 1.28, S, { luz: 1 });
  B.caixa(-15.6, P2, 17.6, 5, .72, .9, '#23262d').caixa(-15.6, P2 + .72, 17.6, 5.1, .05, 1, '#5a4634').caixa(-15.6, P2 + .77, 17.3, 1.5, .05, .36, '#2c3038'); colide(-15.6, 17.6, 5.1, 1, 0, P2 + .77); for (let i = 0; i < 14; i++) for (const r of [0, 1]) B.caixa(-16.24 + i * .1, P2 + .82, 17.22 + r * .14, .06, .02, .08, ['#c81d2a', '#54d46a', '#f6cf1c', '#fff'][(i + r) % 4]);
  for (let i = 0; i < 6; i++) { const x = -17.8 + i * .88, g = new THREE.Group(); g.add(new THREE.Mesh(gm.corpo, matCor)); const t = new THREE.Mesh(gm.tela, telas[i % telas.length]); t.position.set(0, .275, .022); g.add(t); g.position.set(x, P2 + .77, 17.85); g.rotation.y = S; cena.add(g); alvos.push({ tipo: 'monitor', x, y: P2 + 1.04, z: 17.85, r: .27, hp: 12, hp0: 12, g, t, bom: t.material, ruim: rach }); }
  for (const x of [-17.2, -15.6, -14]) solta(gCad, x, 16.6, .3, S, P2, lim);
  // carretéis de cabo, refletores no chão e claquetes
  for (const [x, z, c] of [[-9.2, 1.7, '#f08a24'], [-21.6, 18.4, '#c81d2a'], [-13.4, 5.9, '#1f6fc4'], [-28.6, 1.7, '#f08a24']]) { B.caixa(x, P2, z, .5, .06, .5, c).caixa(x, P2 + .06, z, .34, .3, .34, '#111').caixa(x, P2 + .36, z, .5, .06, .5, c); placa(X.cabo, x + .8, P2 + .02, z + .4, 1.8, .9, x, { t: 1, chao: 1 }); }
  for (const [x, z, r] of [[-20, 9.8, 1], [-16.6, 8.9, 2], [-11, 10.6, 0]]) placa(X.cabo, x, P2 + .02, z, 3, 1.5, r, { t: 1, chao: 1 });
  for (const [x, z] of [[-6.1, 9.4], [-29.6, 1.2]]) { const m = new Bloco().caixa(0, 0, 0, .2, .52, .2, '#d11f1f').caixa(0, .2, 0, .21, .12, .21, '#f3f0e6').caixa(0, .52, 0, .08, .1, .08, '#222').malha(); m.position.set(x, P2, z); cena.add(m); alvos.push({ tipo: 'extintor', x, y: P2 + .3, z, r: .24, hp: 10, hp0: 10, g: m }); }
  cena.add(B.malha());
}

function montaEstudios(porta, mesa, solta, gCad) {
  const B = new Bloco(), N = 0, L_ = -Math.PI / 2, O = Math.PI / 2, S = Math.PI, cor = '#e9e6df', esc = '#3a3d4a';
  // corredor
  piso(X.carpete, .8, 13, 24, 15.6, 0); piso(X.teto, .8, 13.3, 24, 15.6, ALT, true);
  const E = [[1.1, 8.3, 'ESTÚDIO 1'], [8.6, 15.8, 'ESTÚDIO 2'], [16.1, 24, 'ESTÚDIO 3']];
  muroX(B, .8, 24.3, 15.6, 15.9, E.map(e => [e[1] - 1.9, e[1] - .7]), 0, ALT, 2.15, cor);
  muroZ(B, 24, 24.3, 13.3, 23.3, [], 0, ALT, 0, cor); muroX(B, .8, 24.3, 23, 23.3, [], 0, ALT, 0, esc); muroZ(B, .8, 1.1, 15.9, 23, [], 0, ALT, 0, esc); muroZ(B, 8.3, 8.6, 15.9, 23, [], 0, ALT, 0, esc); muroZ(B, 15.8, 16.1, 15.9, 23, [], 0, ALT, 0, esc);
  for (const x of [3.5, 8.5, 13.5, 18.5, 22.6]) lampada(x, ALT, 14.5);
  placa(letreiro('ESTÚDIOS DE GRAVAÇÃO', '#24265f', '#f6cf1c'), 22.6, 2.62, 12.98, 1.9, .34, S, { luz: 1 });
  maquinaCafe(B, 12.4, 13.65, N); for (const x of [6, 9]) { B.caixa(x, 0, 13.6, 1.5, .4, .5, '#1f6fc4').caixa(x, .4, 13.4, 1.5, .4, .12, '#2b7fd6'); colide(x, 13.6, 1.5, .5, 0, .46); }
  E.forEach(([x0, x1, nome], i) => {
    const cx = (x0 + x1) / 2, w = x1 - x0, lim = [x0 + .3, 16.2, x1 - .3, 22.7], xp = x1 - 1.3;
    piso(X.carpete, x0, 15.6, x1, 19.4, 0); piso(X.chroma, x0, 19.4, x1, 23, 0); piso(X.espuma, x0, 15.9, x1, 23, ALT, true);
    // fundo infinito verde, com laterais e a curva do rodapé
    piso2Parede(X.chroma, cx, ALT / 2, 22.985, w, ALT, S, 4); piso2Parede(X.chroma, x0 + .015, ALT / 2, 21.8, 2.4, ALT, O, 2); piso2Parede(X.chroma, x1 - .015, ALT / 2, 21.8, 2.4, ALT, L_, 2);
    B.caixa(cx, 0, 22.93, w, .1, .1, '#1fb93a');
    piso2Parede(X.espuma, x0 + .012, 1.7, 18.25, 4.7, 2.9, O, 3); piso2Parede(X.espuma, x1 - .012, 1.7, 18.25, 4.7, 2.9, L_, 3);
    porta('est' + (i + 1), X.portaest, xp, 15.75, 1.2, 2.15, 0, true);
    placa(letreiro(nome, '#24265f', '#fff'), xp - 1.75, 1.75, 15.585, 1.5, .34, S, { luz: 1 }); placa(letreiro('GRAVANDO', '#c81d2a', '#fff'), xp, 2.5, 15.585, 1, .24, S, { luz: 1 });
    // câmeras em tripé: a do meio tem teleprompter e alimenta o monitor de retorno
    for (const [dx, m] of [[-1.7, 0], [0, 1], [1.7, 0]]) {
      const x = cx + dx, z = 18.9; B.caixa(x, 0, z, .08, 1.3, .08, '#26272c').caixa(x, .02, z, .8, .04, .06, '#26272c').caixa(x, .02, z, .06, .04, .8, '#26272c').caixa(x, 1.3, z, .26, .3, .5, '#17181b').caixa(x, 1.36, z + .32, .18, .18, .2, '#0d0d10').caixa(x, 1.62, z - .1, .06, .06, .24, '#26272c').caixa(x + .16, 1.45, z - .22, .16, .12, .03, '#3a8bff').caixa(x - .09, 1.61, z + .2, .05, .05, .05, '#ff2a2a');
      if (m) B.caixa(x, 1.2, z + .5, .7, .04, .4, '#17181b').caixa(x - .34, 1.2, z + .5, .03, .55, .4, '#17181b').caixa(x + .34, 1.2, z + .5, .03, .55, .4, '#17181b'); colide(x, z + .1, m ? .6 : .35, m ? .8 : .5, 0, 1.75);
    }
    // luzes: softboxes e grid no teto
    for (const x of [x0 + .7, x1 - .7]) { B.caixa(x, 0, 19.9, .05, 2.1, .05, '#222').caixa(x, 0, 19.9, .6, .04, .05, '#222').caixa(x, 0, 19.9, .05, .04, .6, '#222').caixa(x, 2.05, 19.9, .9, .7, .16, '#191a1e'); colide(x, 19.9, .25, .25, 0, 2.75); const m = new THREE.Mesh(new THREE.PlaneGeometry(.84, .62), new THREE.MeshBasicMaterial({ color: '#fffbe8' })); m.position.set(x, 2.4, 19.985); cena.add(m); }
    for (const z of [17.6, 19.8, 21.4]) { B.caixa(cx, ALT - .22, z, w, .05, .05, '#1a1b20'); for (let k = -1; k < 2; k++) B.caixa(cx + k * 2.1, ALT - .42, z, .22, .2, .26, '#26272c'); } lampada(cx, ALT, 18.6);
    // cenário físico na frente do verde (tudo sem verde, para o recorte funcionar)
    if (i == 0) { B.caixa(cx - 1.35, 0, 21.4, 1.5, .78, .6, '#8a5a35').caixa(cx - 1.35, .78, 21.4, 1.6, .05, .7, '#b8864a').caixa(cx - 1.7, .83, 21.4, .3, .1, .22, '#c81d5a').caixa(cx - 1.7, .93, 21.4, .28, .08, .2, '#1f55a8').caixa(cx - 1, .83, 21.35, .4, .02, .28, '#26272b').caixa(cx - 1, .85, 21.5, .4, .26, .02, '#26272b'); colide(cx - 1.35, 21.4, 1.6, .7, 0, .83); }
    if (i == 1) { B.caixa(cx + 1.3, 0, 21.4, 1.7, .85, .65, '#e8e8ea').caixa(cx + 1.3, .85, 21.4, 1.8, .05, .75, '#30333c'); [['#1f6fc4', .24], ['#c81d5a', .34], ['#f08a24', .2]].forEach(([c, h], k) => B.caixa(cx + .75 + k * .3, .9, 21.4, .14, h, .14, c).caixa(cx + .75 + k * .3, .9 + h, 21.4, .06, .1, .06, '#dfe6ea')); B.caixa(cx + 1.85, .9, 21.4, .1, .4, .1, '#fff').caixa(cx + 1.8, 1.3, 21.36, .26, .1, .12, '#fff'); colide(cx + 1.3, 21.4, 1.8, .75, 0, .9); }
    if (i == 2) { for (const d of [-1.25, 1.25]) { B.em(cx + d, 0, 21.5).caixa(0, .08, 0, .8, .36, .7, '#c81d5a').caixa(0, .4, .3, .8, .5, .16, '#a3174a').caixa(-.35, .4, 0, .12, .22, .7, '#a3174a').caixa(.35, .4, 0, .12, .22, .7, '#a3174a').em(0, 0, 0); colide(cx + d, 21.5, .8, .7, 0, .46); } B.caixa(cx, 0, 21.5, .06, .5, .06, '#333').caixa(cx, .5, 21.5, .6, .04, .5, '#f4f2ec').caixa(cx - .1, .54, 21.5, .04, .3, .04, '#222').caixa(cx - .1, .82, 21.46, .08, .12, .08, '#444'); colide(cx, 21.5, .5, .4, 0, .54); }
    // mesa de corte e monitor de retorno
    mesa(x0 + 2.3, 17.1, S, { semmeia: 1, lim });
    const mat = new THREE.ShaderMaterial({
      uniforms: { feed: { value: null }, fundo: { value: X.fundos[i] }, vivo: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // chroma key: onde o verde domina entra o cenário virtual; na borda, tira o reflexo verde
      fragmentShader: 'uniform sampler2D feed, fundo; uniform float vivo; varying vec2 u; void main(){ vec3 b = texture2D(fundo, u).rgb; vec3 c = texture2D(feed, u).rgb; float m = max(c.r, c.b), k = smoothstep(.08, .2, c.g - m); c.g = min(c.g, m + .06); gl_FragColor = vec4(mix(b, mix(c, b, k), vivo), 1.); }',
    });
    B.caixa(x0 + .06, 1.18, 18.55, .1, 1.36, 2.3, '#101114'); const tv = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 1.215), mat); tv.position.set(x0 + .115, 1.86, 18.55); tv.rotation.y = O; cena.add(tv);
    placa(letreiro('RETORNO  ·  [E] TROCA CENÁRIO', '#101114', '#f6cf1c'), x0 + .118, 1.13, 18.55, 1.9, .16, O, { luz: 1 });
    estudios.push({ x0, x1, z0: 15.9, z1: 23, cx, mesa: [x0 + 2.3, 17.1], mat, fundo: i });
  });
  cena.add(B.malha());
}

function montaAndarDeBaixo(solta, gCad) {
  const B = new Bloco(), N = 0, L_ = -Math.PI / 2, O = Math.PI / 2, S = Math.PI, cor = '#ece7dc', az = '#33407a', H3 = 3, T0 = PB + H3;
  // escada
  B.caixa(22.2, PB, -.75, 2, -PB, 1.5, '#8b8f94'); colide(22.2, -.9, 2, 1.2, PB, 0, { esc: 1 });
  for (let i = 1; i < ESC.n; i++) { const y = PB * i / ESC.n, z = ESC.z0 - .3 * i + .15; B.caixa(22.2, PB, z, 2, y - PB, .3, i % 2 ? '#a5a8ab' : '#989b9f').caixa(22.2, y, z - .13, 2, .012, .04, '#f1d419'); colide(22.2, z, 2, .3, PB, y, { esc: 1 }); }
  for (const x of [21.05, 23.35]) { B.caixa(x, PB, -4.05, .3, ALT - PB, 7.5, cor); colide(x, -4.05, .3, 7.5, PB, ALT); }
  for (const x of [21.27, 23.13]) { for (let i = 0; i < 60; i++) B.caixa(x, PB * i / 60 + .84, -1.55 - i * .1, .05, .1, .1, '#c8201f'); for (let i = 0; i < 6; i++) B.caixa(x, PB * i / 6 - .3, -1.7 - i, .04, 1.1, .04, '#8d9299'); } // corrimão
  piso(X.teto, 21.2, -7.5, 23.2, -.3, ALT, true); lampada(22.2, ALT, -2); lampada(22.2, ALT, -5.5);
  placa(letreiro('▼ REFEITÓRIO · REUNIÕES · CAFÉ', '#1f8a3b', '#fff'), 22.2, 2.68, .02, 2.1, .32, N, { luz: 1 }); placa(letreiro('PISO -1', '#1f8a3b', '#fff'), 22.2, .6, -7.47, 1.4, .5, N, { luz: 1 }); placa(letreiro('▲ ESCRITÓRIO · ESTÚDIOS', '#24265f', '#f6cf1c'), 22.2, PB + 2.75, -7.82, 1.9, .3, S, { luz: 1 });
  // pisos e tetos
  piso(X.frio, 0, -11.1, 30, -7.5, PB); piso(X.carpete, 0, -7.5, 20.9, -1, PB); piso(X.carpete, 23.5, -7.5, 30, -1, PB); piso(X.carpete, 0, -21, 7.7, -11.1, PB); piso(X.frio, 7.7, -21, 30, -11.1, PB);
  piso(X.teto, 0, -21, 30, -7.5, T0, true); piso(X.teto, 0, -7.5, 20.9, -1, T0, true); piso(X.teto, 23.5, -7.5, 30, -1, T0, true);
  // paredes
  muroX(B, 0, 30, -7.8, -7.5, [[4.6, 5.8], [9.6, 10.8], [16.6, 17.8], [25.6, 26.8]].flatMap((v, i) => i == 3 ? [[ESC.x0, ESC.x1], v] : [v]), PB, H3, 2.4, cor);
  B.caixa(22.2, T0, -7.65, 2, ALT - T0, .3, cor); colide(22.2, -7.65, 2, .3, T0, ALT);
  muroX(B, 0, 30, -11.1, -10.8, [[3, 4.6], [11, 14], [19, 21], [26.6, 27.8]], PB, H3, 2.4, cor);
  muroX(B, -.3, 30.3, -21.3, -21, [], PB, H3, 0, cor); muroX(B, -.3, 20.9, -1, -.7, [], PB, H3, 0, cor); muroX(B, 23.5, 30.3, -1, -.7, [], PB, H3, 0, cor);
  muroZ(B, -.3, 0, -21, -1, [], PB, H3, 0, cor); muroZ(B, 30, 30.3, -21, -1, [], PB, H3, 0, cor);
  muroZ(B, 6.6, 6.9, -7.5, -1, [], PB, H3, 0, az); muroZ(B, 13.5, 13.8, -7.5, -1, [], PB, H3, 0, az); muroZ(B, 7.7, 8, -21, -11.1, [], PB, H3, 0, az); muroZ(B, 24, 24.3, -21, -11.1, [[-17, -15.6]], PB, H3, 2.4, cor);
  B.caixa(15, PB + .95, -7.82, 30, .08, .03, '#1f6fc4'); for (const x of [21.2, 4.6, 9.6, 16.6, 25.6]) B.caixa(x + (x == 21.2 ? 1 : .6), PB + .95, -7.83, x == 21.2 ? 2 : 1.2, .08, .06, cor);
  for (let x = 2.5; x < 30; x += 5) lampada(x, T0, -9.3, 1.9, .48); for (const x of [3.3, 10.2, 17.3, 26.8]) lampada(x, T0, -4.2, 1.9, .48);
  for (const x of [10.5, 14.7, 18.9, 22]) for (const z of [-13.4, -17]) lampada(x, T0, z, 1.9, .48); for (const z of [-13.5, -18.5]) { lampada(27, T0, z); lampada(3.9, T0, z, 1.9, .48); }
  // mesa de reunião com cadeiras, papéis, notebooks
  const reuniao = (x, z, w, d, cr, lim) => {
    B.caixa(x, PB + .7, z, w, .06, d, cr).caixa(x, PB, z, w * .5, .7, d * .3, '#3a3d44').caixa(x, PB + .76, z, .3, .05, .2, '#1b1b1f'); colide(x, z, w, d, PB, PB + .76); const comp = w > d, n = Math.floor((comp ? w : d) / .95);
    for (let i = 0; i < n; i++) for (const l of [-1, 1]) { const a = (i - (n - 1) / 2) * .95, bx = comp ? a : l * (w / 2 - .25), bz = comp ? l * (d / 2 - .25) : a, k = (i * 2 + (l > 0)) % 4; if (k == 0) B.caixa(x + bx, PB + .76, z + bz, .28, .02, .28, '#26272b').caixa(x + bx - (comp ? 0 : l * .15), PB + .77, z + bz - (comp ? l * .15 : 0), comp ? .3 : .02, .2, comp ? .02 : .3, '#26272b'); if (k == 1) B.caixa(x + bx, PB + .76, z + bz, .21, .006, .28, '#fff', .2); if (k == 2) B.caixa(x + bx, PB + .76, z + bz, .08, .1, .08, '#f6cf1c'); solta(gCad, x + (comp ? a : l * (w / 2 + .4)), z + (comp ? l * (d / 2 + .4) : a), .3, comp ? (l > 0 ? 0 : S) : (l > 0 ? O : L_), PB, lim); }
  };
  const vidro = (x, w) => placa(X.vidro, x, PB + 1.5, -7.815, w, 1.7, S, { luz: 1 });
  const tvs = (tex, x, z, w, ry) => { const v = Math.abs(Math.sin(ry)) > .5; B.caixa(x, PB + 1.05, z, v ? .08 : w + .1, w * .5625 + .1, v ? w + .1 : .08, '#101114'); placa(tex, x + Math.sin(ry) * .045, PB + 1.1 + w * .28125, z + Math.cos(ry) * .045, w, w * .5625, ry, { luz: 1 }); };
  // três salas de reunião + diretoria
  reuniao(3.3, -4.1, 1.5, 3, '#c99a5a', [.3, -7.2, 6.3, -1.3]); reuniao(10.2, -4, 3.4, 1.4, '#e4e0d2', [7.2, -7.2, 13.2, -1.3]); reuniao(17.3, -4, 1.5, 3, '#8a5a35', [14.1, -7.2, 20.6, -1.3]); reuniao(26.8, -4.2, 3.4, 1.5, '#4a2b22', [23.8, -7.2, 29.7, -1.3]);
  tvs(X.graficos, 3.3, -1.05, 2, S); tvs(X.agenda, 10.2, -1.05, 2, S); tvs(X.graficos, 20.85, -4, 2, L_); tvs(X.agenda, 26.8, -1.05, 2.2, S);
  placa(X.quadro, .015, PB + 1.5, -4.2, 2.4, 1.8, O); placa(X.postits, 13.485, PB + 1.5, -4.2, 2.6, 1.7, L_); placa(X.postits, 13.815, PB + 1.5, -4.2, 2.6, 1.7, O); placa(X.valores, 29.985, PB + 1.5, -4.2, 1.3, 2.2, L_);
  vidro(2.2, 4); vidro(7.95, 2.7); vidro(12.4, 2.6); vidro(15, 2.6); vidro(28.4, 2.6);
  [['SALA PAUTA', 6.6, 0], ['SALA ROTEIRO', 11.6, 0], ['SALA PRAZO', 18.7, 0], ['DIRETORIA', 24.7, 1]].forEach(([n, x, d]) => placa(letreiro(n, d ? '#c81d5a' : '#24265f', '#fff'), x, PB + 2.6, -7.83, 1.4, .3, S, { luz: 1 }));
  // auditório
  placa(letreiro('AUDITÓRIO', '#24265f', '#fff'), 3.8, PB + 2.65, -10.785, 1.5, .3, N, { luz: 1 }); placa(letreiro('REFEITÓRIO', '#f0542d', '#fff'), 12.5, PB + 2.68, -10.785, 2.2, .34, N, { luz: 1 }); placa(letreiro('REFEITÓRIO', '#f0542d', '#fff'), 20, PB + 2.68, -10.785, 1.6, .3, N, { luz: 1 }); placa(letreiro('COZINHA', '#1f8a3b', '#fff'), 27.2, PB + 2.65, -10.785, 1.2, .3, N, { luz: 1 });
  reuniao(3.85, -15.6, 1.8, 5, '#8a5a35', [.3, -20.7, 7.4, -11.4]); tvs(X.telao, 3.85, -20.95, 3.4, N); B.caixa(6.6, PB, -19.8, .6, 1.1, .5, '#5a3218').caixa(6.6, PB + 1.1, -19.8, .7, .05, .6, '#8a5a35'); colide(6.6, -19.8, .6, .5, PB, PB + 1.15);
  // refeitório: mesas com bancos e bandejas
  for (const x of [10.6, 13.9, 17.2, 20.5]) for (const z of [-13.7, -16.6]) {
    B.caixa(x, PB + .7, z, 1.9, .06, .8, '#f4f2ec').caixa(x - .7, PB, z, .08, .7, .5, '#8d9299').caixa(x + .7, PB, z, .08, .7, .5, '#8d9299'); colide(x, z, 1.9, .8, PB, PB + .76);
    for (const l of [-1, 1]) { B.caixa(x, PB + .29, z + l * .68, 1.8, .05, .3, x % 2 > .8 ? '#f0542d' : '#f6cf1c').caixa(x - .7, PB, z + l * .68, .06, .29, .22, '#8d9299').caixa(x + .7, PB, z + l * .68, .06, .29, .22, '#8d9299'); colide(x, z + l * .68, 1.8, .3, PB, PB + .34); }
    B.caixa(x - .4, PB + .76, z + .15, .42, .02, .3, '#c81d5a').caixa(x - .4, PB + .78, z + .15, .2, .03, .2, '#fff').caixa(x - .4, PB + .81, z + .15, .1, .04, .1, '#8a5228').caixa(x + .5, PB + .76, z - .15, .42, .02, .3, '#1f6fc4').caixa(x + .62, PB + .78, z - .15, .08, .14, .08, '#f08a24').caixa(x + .4, PB + .78, z - .15, .2, .03, .2, '#fff').caixa(x, PB + .76, z, .07, .16, .07, '#d43a2c');
  }
  // buffet, cardápio e máquinas
  B.caixa(18.4, PB, -20.3, 6, .9, .8, '#d8dcda').caixa(18.4, PB + .9, -20.3, 6.1, .04, .9, '#9aa1a9').caixa(18.4, PB + 1.5, -20.45, 6, .03, .5, '#dfeaf0'); for (const x of [15.6, 18.4, 21.2]) B.caixa(x, PB + .94, -20.55, .04, .56, .04, '#8d9299'); ['#8a5228', '#fff6e0', '#c81d2a', '#e8b51c', '#6b3a1c', '#f08a24'].forEach((c, i) => B.caixa(16 + i * .96, PB + .94, -20.3, .7, .04, .5, '#6a6e7c').caixa(16 + i * .96, PB + .96, -20.3, .6, .05, .4, c)); colide(18.4, -20.3, 6, .8, PB, PB + .94);
  placa(X.cardapio, 18.4, PB + 2.2, -20.985, 2.6, 1.1, N, { luz: 1 }); placa(letreiro('CAFÉ', '#5a3218', '#f6cf1c'), 10.4, PB + 2.3, -20.985, 2, .5, N, { luz: 1 });
  for (const x of [9.2, 10.4, 11.6]) maquinaCafe(B, x, -20.6, N); maquinaCafe(B, 16.4, -10.45, N); maquinaCafe(B, 29.6, -6.6, L_);
  B.caixa(8.35, PB, -12.6, .6, 1.9, .9, '#1f6fc4').caixa(8.66, PB + .8, -12.6, .02, .9, .7, '#c8f4ff'); for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) B.caixa(8.68, PB + .85 + i * .28, -12.87 + k * .18, .02, .18, .1, ['#c81d2a', '#f6cf1c', '#1f8a3b', '#f08a24'][(i + k) % 4]); colide(8.35, -12.6, .6, .9, PB, PB + 1.9); // máquina de lanches
  // cozinha
  B.caixa(29.6, PB, -16, .7, .9, 6, '#d2d6d4').caixa(29.6, PB + .9, -16, .75, .04, 6.05, '#6a6e7c').caixa(29.6, PB + .94, -14.4, .6, .06, .9, '#1b1b1f'); colide(29.6, -16, .7, 6, PB, PB + .94); for (const z of [-14.65, -14.15]) B.caixa(29.6, PB + 1, z, .3, .2, .3, '#9aa1a9').caixa(29.6, PB + 1.2, z, .32, .03, .32, '#c6ccd2'); B.caixa(29.7, PB + .94, -17.2, .4, .3, .55, '#e8e8ea').caixa(29.49, PB + .98, -17.15, .01, .22, .36, '#1b1b1f');
  B.caixa(25.2, PB, -20.55, 1.1, 2, .8, '#e8e8ea').caixa(25.2, PB + 1.2, -20.14, 1.06, .02, .02, '#8d9299').caixa(24.85, PB + .5, -20.12, .04, .5, .05, '#8d9299').caixa(24.85, PB + 1.35, -20.12, .04, .4, .05, '#8d9299'); colide(25.2, -20.55, 1.1, .8, PB, PB + 2);
  B.caixa(26.9, PB, -16.6, 1.1, .88, 2.2, '#8a5a35').caixa(26.9, PB + .88, -16.6, 1.2, .05, 2.3, '#e4e0d2').caixa(26.9, PB + .93, -16.2, .4, .03, .3, '#c99a5a').caixa(26.9, PB + .96, -16.2, .2, .12, .14, '#c81d2a').caixa(26.7, PB + .93, -17.1, .26, .1, .26, '#f6cf1c'); colide(26.9, -16.6, 1.2, 2.3, PB, PB + .93);
  // lixeiras e extintores
  for (const [x, z] of [[14.4, -10.5], [.5, -10.5], [23.6, -20.4]]) { B.caixa(x, PB, z, .4, .7, .4, '#1f8a3b').caixa(x, PB + .7, z, .44, .06, .44, '#145c27'); colide(x, z, .4, .4, PB, PB + .76); }
  for (const [x, z] of [[24.6, -8], [.2, -8.2], [8.25, -15.2], [24.55, -13.2], [6.4, -1.3], [15.7, 13.5], [8.05, 16.3], [16.4, 18.3]]) { const y = terreno(x, z), m = new Bloco().caixa(0, 0, 0, .2, .52, .2, '#d11f1f').caixa(0, .2, 0, .21, .12, .21, '#f3f0e6').caixa(0, .52, 0, .08, .1, .08, '#222').caixa(.08, .5, 0, .16, .04, .05, '#222').malha(); m.position.set(x, y, z); cena.add(m); alvos.push({ tipo: 'extintor', x, y: y + .3, z, r: .24, hp: 10, hp0: 10, g: m }); }
  cena.add(B.malha());
}
function piso2Parede(tex, x, y, z, w, h, ry, rep) { const m = placa(tex, x, y, z, w, h, ry), uv = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * rep, uv.getY(i) * rep * h / w); }

// ---------- colisão, visão e caminho ----------
function bloqueia(x, y, z, r, h, degrau) { for (const c of colis) if (c.on && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r && c.y1 > y + degrau && c.y0 < y + h) return c; return null; }
function chao(x, y, z, r, degrau) { let g = base(z); for (const c of colis) if (c.on && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r && c.y1 <= y + degrau + .01 && c.y1 > g) g = c.y1; return g; }
function anda(o, dx, dz, r, h, degrau) { let ok = true; if (!bloqueia(o.x + dx, o.y, o.z, r, h, degrau)) o.x += dx; else ok = false; if (!bloqueia(o.x, o.y, o.z + dz, r, h, degrau)) o.z += dz; else ok = false; return ok; }
function raio(ox, oy, oz, dx, dy, dz, max) { // distância até a primeira caixa
  let best = max; for (const c of colis) { if (!c.on) continue; let a = 0, b = best; const ax = [[ox, dx, c.x0, c.x1], [oy, dy, c.y0, c.y1], [oz, dz, c.z0, c.z1]]; let ok = true; for (const [o, d, l, m] of ax) { if (Math.abs(d) < 1e-7) { if (o < l || o > m) { ok = false; break; } } else { let t1 = (l - o) / d, t2 = (m - o) / d; if (t1 > t2) [t1, t2] = [t2, t1]; a = Math.max(a, t1); b = Math.min(b, t2); if (a > b) { ok = false; break; } } } if (ok) best = a; }
  return best;
}
function ve(a, ay, b, by) { const dx = b.x - a.x, dy = by - ay, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1; return raio(a.x, ay, a.z, dx / d, dy / d, dz / d, d) >= d - .05; }
const GX = -31, GZ = -22, CEL = .5, GW = 124, GH = 92; // grade do caminho até o jogador
const campo = { chao: new Int16Array(GW * GH), ar: new Int16Array(GW * GH) };
const cel = (x, z) => Math.floor((z - GZ) / CEL) * GW + Math.floor((x - GX) / CEL);
function calculaCampo(px, pz, mais = []) { // mais: outros jogadores; cada monstro segue para o mais próximo
  for (const k in campo) {
    const f = campo[k], liv = new Uint8Array(GW * GH).fill(1); f.fill(-1);
    for (const c of colis) { const p = base((c.z0 + c.z1) / 2); if (!c.on || c.esc || c.y1 - p < (k == 'ar' ? 1.8 : .5) || c.y0 - p > 1.6) continue; const q = .22; for (let j = Math.max(0, Math.ceil((c.z0 - q - GZ) / CEL - .5)); j <= Math.min(GH - 1, (c.z1 + q - GZ) / CEL - .5); j++) for (let i = Math.max(0, Math.ceil((c.x0 - q - GX) / CEL - .5)); i <= Math.min(GW - 1, (c.x1 + q - GX) / CEL - .5); i++) liv[j * GW + i] = 0; }
    const q = [...new Set([{ x: px, z: pz }, ...mais].map(p => cel(p.x, p.z)))]; for (const s of q) f[s] = 0;
    for (let h = 0; h < q.length; h++) { const n = q[h], x = n % GW; for (const [d, o] of [[1, x < GW - 1], [-1, x > 0], [GW, n < GW * (GH - 1)], [-GW, n >= GW]]) if (o && f[n + d] < 0 && liv[n + d]) { f[n + d] = f[n] + 1; q.push(n + d); } }
  }
}
function rumo(x, z, voa) { // direção do próximo passo
  const f = voa ? campo.ar : campo.chao, n = cel(x, z); let best = f[n] < 0 ? 9999 : f[n], bx = 0, bz = 0; const li = (d) => f[n + d] >= 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const v = f[n + dx + dz * GW]; if (v >= 0 && v < best && (!dx || !dz || (li(dx) && li(dz * GW)))) { best = v; bx = dx; bz = dz; } }
  if (!bx && !bz) return null; const cx = GX + (n % GW + bx + .5) * CEL - x, cz = GZ + (Math.floor(n / GW) + bz + .5) * CEL - z, d = Math.hypot(cx, cz) || 1; return [cx / d, cz / d];
}
function assinatura() { // confere se navegador e servidor usam o mesmo mapa
  let h = 2166136261; for (const c of colis) for (const v of [c.x0, c.x1, c.z0, c.z1, c.y0, c.y1]) h = Math.imul(h ^ Math.round(v * 100), 16777619) >>> 0; return h;
}
