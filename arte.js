// ARTE: todas as texturas e sprites são desenhados em canvas, sem arquivos de imagem.
const TAU = Math.PI * 2;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);

function tela(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h); return c;
}
function textura(w, h, fn, rep) {
  const t = new THREE.CanvasTexture(tela(w, h, fn));
  t.magFilter = THREE.NearestFilter; t.minFilter = rep ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } else t.generateMipmaps = false;
  return t;
}
// atalhos de desenho
const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const C = (g, c, x, y, rx, ry = rx, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); };
const P = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); };
const L = (g, c, w, pts) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); };
const T = (g, c, s, x, y, f, al = 'left') => { g.fillStyle = c; g.font = f; g.textAlign = al; g.fillText(s, x, y); };

// ---------- mural da fita (coordenadas medidas na foto retificada, 1200 x 440) ----------
function pessoa(g, x, y, h, top, calca, cabelo, pele, bracoL, bracoR, saia) {
  const u = h / 10;
  C(g, '#00000022', x, y, u * 2.4, u * .4);
  L(g, calca, u * 1.15, [[x - u * .5, y - u * 4.6], [x - u * .9, y - u * .3]]); L(g, calca, u * 1.15, [[x + u * .5, y - u * 4.6], [x + u * 1, y - u * .3]]);
  if (saia) P(g, saia, [[x - u, y - u * 5], [x + u, y - u * 5], [x + u * 1.6, y - u * 3], [x - u * 1.6, y - u * 3]]);
  C(g, top, x, y - u * 6.5, u * 1.5, u * 2.3);
  for (const b of [bracoL, bracoR]) { L(g, top, u * .9, [[x, y - u * 7.8], [x + b[0] * u * .6, y - u * 7 + b[1] * u * .5]]); L(g, pele, u * .6, [[x + b[0] * u * .6, y - u * 7 + b[1] * u * .5], [x + b[0] * u, y - u * 7 + b[1] * u]]); }
  C(g, pele, x, y - u * 9.2, u * .65, u * .8); C(g, cabelo, x - u * .15, y - u * 9.7, u * .8, u * .5);
}
function mural(g) {
  R(g, '#efeeea', 0, 0, 1200, 440);
  const grade = (pts, cores, larg) => {
    const q = []; for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
      for (let t = 0; t < 1; t += .04) q.push([0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
    q.push(pts[pts.length - 1]);
    const cs = cores.map(c => new THREE.Color(c));
    for (let i = 0; i < q.length - 1; i++) {
      const f = i / q.length * (cs.length - 1), k = Math.floor(f);
      g.lineCap = 'round'; g.strokeStyle = '#' + cs[k].clone().lerp(cs[Math.min(k + 1, cs.length - 1)], f - k).getHexString();
      g.lineWidth = larg; g.beginPath(); g.moveTo(...q[i]); g.lineTo(...q[i + 1]); g.stroke();
    }
  };
  grade([[-40, 225], [30, 185], [150, 166], [250, 195], [298, 265], [270, 335], [205, 348], [150, 308], [185, 262], [270, 255], [370, 295], [470, 325], [570, 338], [660, 310], [694, 230], [675, 145], [590, 103], [505, 125], [482, 185], [520, 240], [610, 272], [740, 280], [870, 268], [980, 235], [1090, 185]],
    ['#f3cf12', '#d9c51a', '#4d9a2c', '#1d8a38', '#17803a', '#0d5f2c', '#0b4a27', '#0c5a35', '#0f8f74', '#19a99a', '#1f86c9', '#2170c6', '#1f55a8', '#24357f', '#2a2a68', '#3a285f', '#8d2357', '#d61f55'], 62);
  // dinossauro com caneca
  P(g, '#1c6e28', [[430, 208], [470, 206], [545, 215], [540, 245], [480, 236]]);
  for (let i = 0; i < 6; i++) C(g, '#f08a24', 540 + (i > 3 ? (i - 3) * 14 : 0) - (i < 3 ? 4 : 0), 230 - i * 19, 9);
  C(g, '#2a8d35', 590, 215, 44, 62); C(g, '#2f9a3b', 594, 155, 34, 30); C(g, '#1d6f2a', 620, 163, 20, 15); C(g, '#111', 600, 145, 4); L(g, '#1d6f2a', 13, [[605, 200], [640, 205]]);
  R(g, '#dfe6ea', 640, 190, 30, 27); R(g, '#8a5a35', 643, 190, 24, 5);
  // quadro negro
  g.save(); g.translate(712, 117); g.rotate(.16); R(g, '#c98a45', -69, -34, 138, 68); R(g, '#2b2d33', -62, -28, 124, 56); L(g, '#ddd', 2, [[-45, -5], [-45, -20], [-25, -5], [-45, -5]]); L(g, '#ddd', 2, [[-18, -2], [-18, 18], [10, 18]]); L(g, '#e8b23a', 2, [[-16, 12], [-6, 5], [6, 8]]); C(g, '#b8234a', 36, 10, 10, 18); C(g, '#e9a07c', 36, -12, 6); L(g, '#e9a07c', 4, [[30, 0], [12, -16]]); L(g, '#e9a07c', 4, [[42, 0], [58, -8]]); g.restore();
  // personagens
  const pe = '#e9a889', mo = '#7a4a35';
  C(g, '#b9bcc0', 117, 172, 36, 7); C(g, '#1d4d9c', 117, 155, 21, 20); C(g, pe, 118, 133, 6, 8); C(g, '#eda32c', 118, 126, 7, 4); L(g, '#1d4d9c', 9, [[130, 148], [152, 138]]); C(g, pe, 154, 134, 4); R(g, '#fff', 133, 146, 22, 24);
  C(g, '#b9bcc0', 282, 222, 30, 5); pessoa(g, 280, 221, 58, '#7d8794', '#e2922b', '#4a2b22', pe, [-1, 2], [3, -4]);
  for (let i = 0; i < 6; i++) { const a = -2.9 + i * .5; L(g, '#f08a24', 5, [[302 + Math.cos(a) * 22, 152 + Math.sin(a) * 20], [302 + Math.cos(a) * 34, 152 + Math.sin(a) * 31]]); }
  pessoa(g, 66, 348, 76, '#2c8ed6', '#1f4c9c', '#eda32c', mo, [2, -5], [1, -4]);
  C(g, '#b9bcc0', 240, 342, 34, 6); pessoa(g, 246, 341, 74, '#d9923a', '#a8481f', '#3a2020', pe, [-1.6, 1.5], [1, 2]); R(g, '#d3252b', 228, 282, 16, 12);
  C(g, '#b9bcc0', 412, 300, 56, 6); pessoa(g, 400, 300, 82, '#e0a02c', pe, '#6a3a22', pe, [1, 1], [2, 0], '#2360b0'); L(g, '#b8752e', 5, [[358, 248], [466, 248]]); L(g, '#b8752e', 6, [[368, 250], [368, 298]]); L(g, '#b8752e', 6, [[452, 250], [452, 298]]); R(g, '#1f2a3d', 402, 230, 42, 16);
  C(g, '#b9bcc0', 482, 153, 32, 6); pessoa(g, 474, 152, 66, '#2d7f86', '#c4782d', '#5a3326', pe, [2, -1], [2, 0]); R(g, '#222', 488, 90, 34, 16); L(g, '#222', 3, [[505, 106], [497, 150]]); L(g, '#222', 3, [[505, 106], [515, 150]]);
  C(g, '#cfd2d6', 720, 283, 50, 7); R(g, '#b8752e', 676, 246, 104, 5); C(g, '#2b7a3a', 706, 232, 14); R(g, '#222c3d', 680, 232, 28, 18); R(g, '#fff', 716, 220, 38, 22); L(g, '#1b2030', 7, [[720, 262], [745, 276]]);
  C(g, '#cfd2d6', 950, 243, 56, 6); pessoa(g, 922, 240, 52, '#e07a2c', '#2f8a3c', '#a5552a', pe, [2, 1], [2, 2]); ['#d3252b', '#1f55a8', '#fff', '#27408f'].forEach((c, i) => R(g, c, 952, 216 + i * 6, 48 + (i % 2) * 5, 5));
  pessoa(g, 976, 160, 96, '#2f8790', '#b77a35', '#e0a02c', pe, [-3, -2], [2, 1]); C(g, '#b8283a', 998, 90, 9, 14); R(g, '#222', 944, 72, 12, 16);
  pessoa(g, 1108, 126, 86, '#3e9fb5', '#1f4c9c', '#c44a26', pe, [-2, -1], [1, 0]); R(g, '#222', 1077, 54, 26, 14);
  pessoa(g, 1108, 306, 164, '#e8501f', '#8d5a24', '#7a2f20', pe, [-2, -1.6], [-1.6, -1]); R(g, '#2f7d2d', 1058, 142, 28, 26);
  P(g, '#2f8a3c', [[738, 196], [752, 192], [768, 198], [766, 212], [742, 212]]); g.save(); g.translate(791, 179); g.rotate(.2); R(g, '#2069a8', -24, -12, 48, 25); P(g, '#fff', [[-20, 11], [-6, -6], [6, 11]]); C(g, '#f3cf12', 14, -4, 4); g.restore();
  g.save(); g.translate(573, 243); g.rotate(-.35); R(g, '#d61f55', -26, -20, 52, 40); L(g, '#fff', 3, [[-12, -9], [12, -9], [12, 9], [-12, 9], [-12, -9]]); P(g, '#fff', [[-4, -5], [6, 0], [-4, 5]]); g.restore();
  // rótulos
  const r = (a, b, x, y, x2, y2) => { L(g, '#333', 1, [[x2, y2], [x - 5, y - 4]]); T(g, '#333', a, x, y, '13px sans-serif'); T(g, '#111', b, x, y + 13, 'bold 13px sans-serif'); };
  r('Contratação dos', 'autores', 178, 134, 155, 138); r('Plano', 'instrucional', 316, 190, 296, 176); r('Produção do', 'livro', 324, 342, 265, 325); r('Elaboração da', 'atividade', 480, 292, 455, 285); r('Produção da', 'videoaula', 404, 66, 470, 96); r('Finalização da', 'videoaula', 788, 218, 770, 240); r('', 'Logística', 945, 180, 926, 194);
}

// ---------- texturas do cenário ----------
function texturas() {
  const X = {};
  X.mural = textura(1200, 440, mural);
  X.carpete = textura(128, 128, (g) => { R(g, '#757b80', 0, 0, 128, 128); for (let i = 0; i < 5200; i++) R(g, ['#666c71', '#83898e', '#5b6166', '#8f959a'][i % 4], rnd(128) | 0, rnd(128) | 0, 1 + (i % 2), 1); g.fillStyle = '#0000000d'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }, true);
  X.teto = textura(64, 64, (g) => { R(g, '#d9d6cf', 0, 0, 64, 64); for (let i = 0; i < 200; i++) R(g, '#d2cfc8', rnd(64) | 0, rnd(64) | 0, 2, 1); }, true);
  X.luz = textura(128, 32, (g) => { R(g, '#c9c9c4', 0, 0, 128, 32); R(g, '#f4fcff', 4, 3, 120, 26); R(g, '#fff', 4, 9, 120, 5); R(g, '#fff', 4, 19, 120, 5); for (let i = 4; i < 124; i += 10) L(g, '#aebcc4', 1.5, [[i, 3], [i + 5, 16], [i, 29]]); });
  X.persiana = textura(256, 160, (g) => { R(g, '#fff6dc', 0, 0, 256, 160); for (let i = 0; i < 26; i++) { const x = i * 10, a = g.createLinearGradient(x, 0, x + 10, 0); a.addColorStop(0, '#b9ad97'); a.addColorStop(.5, '#e0d6c0'); a.addColorStop(1, '#a2967f'); g.fillStyle = a; g.fillRect(x + (i > 13 && i < 16 ? 4 : 0), 0, i > 13 && i < 16 ? 4 : 10, 157); } const b = g.createLinearGradient(0, 0, 0, 160); b.addColorStop(0, '#5a4c3a55'); b.addColorStop(.7, '#ffe9b044'); b.addColorStop(1, '#6a5a4433'); g.fillStyle = b; g.fillRect(0, 0, 256, 160); R(g, '#cfcabd', 0, 0, 256, 12); });
  X.janela = textura(200, 128, (g) => { R(g, '#cfc8bc', 0, 0, 200, 128); R(g, '#e9f0f0', 30, 14, 140, 108); for (let i = 0; i < 700; i++) R(g, ['#f8fcfa', '#dbe4e4', '#fffef4'][i % 3], 30 + rnd(138), 14 + rnd(106), 2, 2); for (let i = 0; i < 40; i++) R(g, '#8ea08a88', 130 + rnd(30), 92 + rnd(20), 3, 3); for (let i = 0; i <= 5; i++) R(g, '#6f6a55', 29 + i * 28, 14, 2, 108); for (let i = 0; i <= 4; i++) R(g, '#6f6a55', 30, 13 + i * 27, 141, 2); for (const x of [2, 174]) for (let i = 0; i < 5; i++) R(g, i % 2 ? '#9f9583' : '#bdb29d', x + i * 5, 8, 5, 120); R(g, '#d9d4c8', 0, 0, 200, 10); });
  X.armario = textura(160, 200, (g) => { R(g, '#d8dcda', 0, 0, 160, 200); for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) { R(g, '#8e9492', x * 40, y * 40, 40, 40); R(g, y % 2 ^ x % 2 ? '#e3e7e4' : '#dde1de', x * 40 + 1, y * 40 + 1, 38, 38); C(g, '#444', x * 40 + 6, y * 40 + 14, 2); } L(g, '#c9a227', 2, [[126, 175], [126, 184], [130, 188]]); C(g, '#333', 126, 187, 4); });
  X.quadro = textura(256, 224, (g) => { R(g, '#f7f7f5', 0, 0, 256, 224); T(g, '#444', 'DESIGN CENTRADO NO USUÁRIO', 14, 24, 'bold 14px sans-serif'); g.strokeStyle = '#777'; g.lineWidth = 2; g.beginPath(); g.arc(120, 122, 74, 0, TAU); g.stroke(); C(g, '#d8362f', 120, 122, 13); C(g, '#fff', 120, 122, 8); C(g, '#d8362f', 120, 122, 4);[[120, 62, 120, 100], [120, 182, 120, 145], [64, 122, 98, 122], [178, 122, 143, 122]].forEach(a => L(g, '#d8362f', 3, [[a[0], a[1]], [a[2], a[3]]])); R(g, '#f7f7f5', 86, 36, 68, 22); T(g, '#555', 'Interface', 120, 52, '13px sans-serif', 'center'); R(g, '#f7f7f5', 26, 110, 40, 22); T(g, '#555', 'Design', 44, 126, '13px sans-serif', 'center'); R(g, '#f7f7f5', 172, 98, 64, 44); T(g, '#555', 'Valores', 204, 116, '14px sans-serif', 'center'); T(g, '#555', 'da marca', 204, 132, '14px sans-serif', 'center'); R(g, '#f7f7f5', 82, 186, 76, 20); T(g, '#555', 'Identidade', 120, 202, '13px sans-serif', 'center'); T(g, '#d8362f', 'Áreas: texto, vídeo, imagem', 14, 218, '12px sans-serif'); });
  X.valores = textura(160, 256, (g) => { R(g, '#f3f3f1', 0, 0, 160, 256);[['Autonomia', '#d8432f'], ['Produtividade', '#2c62b5'], ['Qualidade', '#555']].forEach(([s, c], i) => { g.strokeStyle = '#999'; g.lineWidth = 1.5; g.strokeRect(6, 26 + i * 26, 148, 21); C(g, c, 18, 36 + i * 26, 6); T(g, c, s, 150, 42 + i * 26, 'bold 16px sans-serif', 'right'); }); P(g, '#d8432f', [[136, 22], [142, 2], [148, 22]]); for (let k = 0; k < 6; k++) { const x = 8 + (k % 2) * 76, y = 116 + (k >> 1) * 46; g.strokeStyle = '#2c62b5'; g.strokeRect(x, y, 66, 11); for (let j = 0; j < 4; j++) R(g, '#999', x + 12, y + 16 + j * 6, 42 - j * 5, 2); } });
  X.vermelha = textura(96, 128, (g) => { R(g, '#7d1a22', 0, 0, 96, 128); R(g, '#5a1016', 47, 0, 2, 128); for (const x of [24, 72]) { C(g, '#e8b51c', x, 52, 13); R(g, '#222', x - 11, 48, 22, 8); R(g, '#c9c9c9', x - 8, 78, 16, 4); } });
  X.porta = textura(64, 128, (g) => { R(g, '#d8d3c2', 0, 0, 64, 128); g.strokeStyle = '#aaa48f'; g.lineWidth = 2; g.strokeRect(3, 3, 58, 122); R(g, '#777', 50, 62, 7, 14); });
  X.portaest = textura(64, 128, (g) => { R(g, '#24265f', 0, 0, 64, 128); for (let i = 0; i < 6; i++) R(g, i % 2 ? '#f6cf1c' : '#16173c', 0, 104 + i * 4, 64, 4); R(g, '#c81d5a', 8, 24, 48, 18); T(g, '#fff', 'NO AR', 32, 38, 'bold 13px sans-serif', 'center'); R(g, '#f6cf1c', 46, 62, 10, 15); });
  X.festao = textura(96, 128, (g) => { for (let i = 0; i < 48; i++) R(g, ['#1f9a3c', '#54d46a', '#0f6a27', '#b8ffc0'][i % 4], i * 2, 0, rnd() < .8 ? 2 : 1, 100 + rnd(28)); });
  X.sala = textura(128, 128, (g) => { R(g, '#20222c', 0, 0, 128, 128); for (let y = 6; y < 122; y += 10) { R(g, '#30343f', 5, y, 118, 8); for (let x = 0; x < 9; x++) R(g, ['#2fe07a', '#f6cf1c', '#1f9ff0', '#333'][rnd(4) | 0], 10 + x * 7, y + 3, 3, 2); R(g, '#14151b', 80, y + 2, 38, 4); } });
  X.estante = textura(128, 128, (g) => { R(g, '#3a3d44', 0, 0, 128, 128); const c = ['#1b1d4d', '#0f6a27', '#c81d5a', '#f08a24', '#16173c', '#1f6fc4', '#e8e4da', '#7a2f8a']; for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) { const k = c[(x * 3 + y * 5) % 8]; R(g, k, 4 + x * 25, 4 + y * 31, 22, 28); R(g, '#ffffffaa', 7 + x * 25, 9 + y * 31, 14, 2); R(g, '#ffffff66', 7 + x * 25, 13 + y * 31, 10, 2); C(g, c[(x + y * 3 + 2) % 8], 15 + x * 25, 24 + y * 31, 5); } });
  X.meia = textura(48, 64, (g) => { P(g, '#d32222', [[14, 10], [36, 10], [36, 40], [30, 60], [6, 60], [2, 50], [14, 38]]); for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) R(g, (x + y) % 2 ? '#1d1d1d' : '#a11', 12 + x * 4, 2 + y * 4, 4, 4); for (let i = 0; i < 4; i++) C(g, '#fff', 15 + i * 6, 15, 3, 4); C(g, '#fff', 24, 38, 8, 9); C(g, '#eab08e', 24, 33, 6, 4); P(g, '#b81414', [[17, 30], [31, 30], [24, 21]]); });
  X.painel = textura(64, 32, (g) => { R(g, '#a9a496', 0, 0, 64, 32); for (let y = 2; y < 32; y += 3) for (let x = 2; x < 64; x += 3) R(g, '#8f8a7c', x, y, 1, 1); });
  X.chroma = textura(64, 64, (g) => { R(g, '#1fc23c', 0, 0, 64, 64); for (let i = 0; i < 120; i++) R(g, '#1cb537', rnd(64), rnd(64), 3, 1); }, true);
  X.espuma = textura(64, 64, (g) => { R(g, '#25262e', 0, 0, 64, 64); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = (x + y) % 2; for (let i = 0; i < 4; i++) R(g, i % 2 ? '#30323d' : '#1b1c23', x * 16 + (v ? i * 4 : 0), y * 16 + (v ? 0 : i * 4), v ? 4 : 16, v ? 16 : 4); } }, true);
  X.qr = textura(29, 29, (g) => { R(g, '#fff', 0, 0, 29, 29); for (let y = 2; y < 27; y++) for (let x = 2; x < 27; x++) if (rnd() < .5) R(g, '#111', x, y, 1, 1); for (const [x, y] of [[2, 2], [20, 2], [2, 20]]) { R(g, '#111', x, y, 7, 7); R(g, '#fff', x + 1, y + 1, 5, 5); R(g, '#111', x + 2, y + 2, 3, 3); } });
  X.sombra = textura(64, 64, (g) => { const a = g.createRadialGradient(32, 32, 6, 32, 32, 32); a.addColorStop(0, '#000a'); a.addColorStop(1, '#0000'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); });
  X.cabo = textura(128, 64, (g) => { for (let i = 0; i < 6; i++) { g.strokeStyle = i == 2 ? '#2455b8' : i == 4 ? '#ddd' : '#16171a'; g.lineWidth = 2; g.beginPath(); g.moveTo(rnd(128), rnd(20)); g.bezierCurveTo(rnd(128), rnd(64), rnd(128), rnd(64), rnd(128), 20 + rnd(40)); g.stroke(); } });
  // andar de baixo e estúdios
  X.frio = textura(64, 64, (g) => { R(g, '#cfcabd', 0, 0, 64, 64); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) R(g, (x + y) % 2 ? '#d9d4c8' : '#e6e2d8', x * 32 + 1, y * 32 + 1, 30, 30); for (let i = 0; i < 90; i++) R(g, '#c9c3b5', rnd(64) | 0, rnd(64) | 0, 2, 1); }, true);
  X.vidro = textura(128, 64, (g) => { const a = g.createLinearGradient(0, 0, 128, 64); a.addColorStop(0, '#a9cbd6'); a.addColorStop(.5, '#d5eaf0'); a.addColorStop(1, '#9cc0cc'); g.fillStyle = a; g.fillRect(0, 0, 128, 64); for (const x of [20, 70]) P(g, '#ffffff55', [[x, 0], [x + 14, 0], [x - 10, 64], [x - 24, 64]]); R(g, '#e9f4f7', 0, 24, 128, 10); g.strokeStyle = '#4a4d58'; g.lineWidth = 3; g.strokeRect(1, 1, 126, 62); R(g, '#4a4d58', 63, 0, 2, 64); });
  X.cafemaq = textura(80, 100, (g) => { R(g, '#1d1e23', 0, 0, 80, 100); R(g, '#c02638', 0, 0, 80, 18); T(g, '#fff', 'CAFÉ', 40, 14, 'bold 13px sans-serif', 'center'); R(g, '#0a3a66', 8, 24, 38, 22); T(g, '#9fe0ff', 'PRONTO', 27, 38, 'bold 8px sans-serif', 'center'); ['#8a5228', '#d6964a', '#f4e3c0', '#5a3218', '#c81d5a', '#2fe07a'].forEach((c, i) => { R(g, '#44464f', 52 + (i % 2) * 13, 24 + (i >> 1) * 11, 10, 8); C(g, c, 57 + (i % 2) * 13, 28 + (i >> 1) * 11, 3); }); R(g, '#0b0b0d', 14, 58, 52, 40); R(g, '#8d9299', 34, 56, 12, 8); R(g, '#5a3218', 39, 64, 2, 16); P(g, '#f4f1ea', [[31, 80], [49, 80], [46, 96], [34, 96]]); C(g, '#5a3218', 40, 81, 8, 2); });
  X.cardapio = textura(260, 110, (g) => { R(g, '#23352b', 0, 0, 260, 110); g.strokeStyle = '#8a5a35'; g.lineWidth = 6; g.strokeRect(3, 3, 254, 104); T(g, '#f6cf1c', 'CARDÁPIO DO DIA', 130, 24, 'bold 17px sans-serif', 'center'); ['Arroz, feijão e prazo apertado', 'Bug à milanesa', 'Salada de cabos', 'Sobremesa: panetone (de novo)'].forEach((s, i) => T(g, '#f4f1ea', '• ' + s, 18, 46 + i * 18, '14px sans-serif')); });
  X.graficos = textura(192, 108, (g) => { R(g, '#f7f7fb', 0, 0, 192, 108); T(g, '#24265f', 'AULAS ENTREGUES', 10, 18, 'bold 12px sans-serif'); [30, 44, 38, 58, 66, 20].forEach((h, i) => R(g, i == 5 ? '#c81d5a' : '#1f6fc4', 14 + i * 28, 98 - h, 18, h)); L(g, '#f08a24', 3, [[22, 62], [50, 48], [78, 54], [106, 34], [134, 28], [164, 78]]); });
  X.agenda = textura(192, 108, (g) => { R(g, '#24265f', 0, 0, 192, 108); T(g, '#f6cf1c', 'REUNIÃO QUE', 96, 36, 'bold 17px sans-serif', 'center'); T(g, '#fff', 'PODIA SER E-MAIL', 96, 58, 'bold 17px sans-serif', 'center'); T(g, '#9fb4ff', '17h58 às 23h59', 96, 84, '14px sans-serif', 'center'); });
  X.telao = textura(256, 144, (g) => { R(g, '#fff', 0, 0, 256, 144); R(g, '#1f8a3b', 0, 0, 256, 10); R(g, '#c81d5a', 0, 134, 256, 10); T(g, '#24265f', 'KICKOFF 2027', 128, 58, 'bold 26px sans-serif', 'center'); T(g, '#555', 'Mesmo prazo, metade da equipe', 128, 86, '15px sans-serif', 'center'); T(g, '#999', 'slide 1 de 214', 246, 126, '10px sans-serif', 'right'); });
  X.postits = textura(208, 136, (g) => { R(g, '#f4f1ea', 0, 0, 208, 136); T(g, '#444', 'A FAZER       FAZENDO       FEITO', 12, 18, 'bold 11px sans-serif'); for (let i = 0; i < 17; i++) { const c = i < 10 ? 0 : i < 16 ? 1 : 2, k = c == 0 ? i : c == 1 ? i - 10 : 0, x = 10 + c * 70 + (k % 3) * 19, y = 28 + (k / 3 | 0) * 24; R(g, ['#f6cf1c', '#ec4a83', '#54d46a', '#5ab4f0'][i % 4], x, y, 16, 16); R(g, '#0005', x + 2, y + 4, 11, 1); R(g, '#0005', x + 2, y + 8, 8, 1); } });
  // cenários virtuais que entram no lugar do verde
  X.fundos = [
    (g) => { R(g, '#d9c9a8', 0, 0, 320, 180); R(g, '#8a5a35', 40, 22, 240, 96); R(g, '#23402f', 46, 28, 228, 84); T(g, '#f4f1ea', 'Aula 1', 62, 58, 'bold 22px sans-serif'); T(g, '#f4f1ea', 'a² + b² = c²', 62, 88, '18px sans-serif'); L(g, '#f6cf1c', 3, [[200, 98], [200, 50], [256, 98], [200, 98]]); R(g, '#9a7448', 0, 142, 320, 38); for (let i = 0; i < 9; i++) R(g, '#7f5e38', i * 38, 142, 2, 38); C(g, '#fff', 300, 34, 13); L(g, '#222', 2, [[300, 34], [300, 25]]); L(g, '#222', 2, [[300, 34], [307, 37]]); },
    (g) => { R(g, '#dfeaf0', 0, 0, 320, 180); for (const y of [36, 78]) { R(g, '#9ab0bd', 16, y + 24, 288, 5); for (let i = 0; i < 15; i++) { const h = 12 + (i * 7) % 12; R(g, ['#1f6fc4', '#c81d5a', '#f08a24', '#7a2f8a', '#35b8c9'][(i + y) % 5], 24 + i * 19, y + 24 - h, 11, h); } } R(g, '#f7f9fb', 0, 126, 320, 54); R(g, '#b7c6cf', 0, 126, 320, 4); L(g, '#24265f', 3, [[250, 126], [250, 100], [264, 92]]); C(g, '#24265f', 266, 90, 6); },
    (g) => { R(g, '#0a0b26', 0, 0, 320, 180); for (let i = 0; i < 160; i++) R(g, ['#fff', '#9fb4ff', '#ffe9a0'][i % 3], rnd(320) | 0, rnd(180) | 0, 1 + (i % 9 == 0), 1); C(g, '#c8602c', 66, 60, 34); C(g, '#e08a4a', 56, 52, 18, 10, -.4); g.save(); g.translate(66, 60); g.rotate(-.3); g.scale(1, .24); g.strokeStyle = '#f4d9a0'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.stroke(); g.restore(); C(g, '#1f55a8', 260, 214, 110); C(g, '#35b8c9', 236, 134, 30, 9, -.3); },
    (g) => { const a = g.createLinearGradient(0, 0, 0, 100); a.addColorStop(0, '#2b7fd6'); a.addColorStop(1, '#bfe6ff'); g.fillStyle = a; g.fillRect(0, 0, 320, 100); C(g, '#ffe27a', 258, 34, 17); R(g, '#1f86c9', 0, 96, 320, 34); for (let i = 0; i < 14; i++) R(g, '#c8f4ff', (i * 53) % 320, 101 + (i * 11) % 26, 22, 2); R(g, '#ecd9a0', 0, 128, 320, 52); L(g, '#8a5a35', 7, [[48, 150], [56, 96], [72, 54]]); for (let i = 0; i < 6; i++) { const k = -2.9 + i * .55; L(g, '#1c7a34', 7, [[72, 54], [72 + Math.cos(k) * 24, 46 + Math.sin(k) * 15], [72 + Math.cos(k) * 44, 58 + Math.sin(k) * 13]]); } },
  ].map(f => textura(320, 180, f));
  // telas dos monitores
  X.telas = [
    (g) => { R(g, '#1c1b2b', 0, 0, 96, 60); R(g, '#0c0c14', 3, 3, 40, 24); R(g, '#f4b62a', 48, 3, 45, 24); C(g, '#2a2a33', 70, 25, 9, 12); C(g, '#d9a184', 70, 10, 5); for (let i = 0; i < 26; i++) R(g, ['#3fbf8a', '#a65bd0', '#d84a7a', '#3f8fe0'][i % 4], 4 + rnd(84), 32 + (i % 6) * 4, 4 + rnd(14), 3); R(g, '#fff', 40, 30, 1, 28); },
    (g) => { R(g, '#0c0d12', 0, 0, 96, 60); for (let i = 0; i < 14; i++) { let x = 4 + (i * 7 % 3) * 5; for (let k = 0; k < 4; k++) { const w = 4 + rnd(14); R(g, ['#7fd68a', '#d8d8d8', '#e0a050', '#6fa8ff'][rnd(4) | 0], x, 4 + i * 4, w, 2); x += w + 3; } } },
    (g) => { R(g, '#fff', 0, 0, 96, 60); R(g, '#2b7a4b', 0, 0, 96, 7); for (let y = 11; y < 60; y += 6) for (let x = 0; x < 96; x += 16) { R(g, '#cfd6d2', x, y, 15, 5); if (rnd() < .6) R(g, '#667', x + 2, y + 2, 9, 1); } },
    (g) => { R(g, '#17181f', 0, 0, 96, 60); for (let i = 0; i < 4; i++) { R(g, '#eef2fa', 4 + (i % 2) * 46, 6 + (i >> 1) * 27, 42, 23); R(g, '#f6cf1c', 7 + (i % 2) * 46, 9 + (i >> 1) * 27, 16, 4); for (let k = 0; k < 3; k++) R(g, '#8a90a5', 7 + (i % 2) * 46, 16 + (i >> 1) * 27 + k * 4, 28 - k * 6, 2); } },
  ].map(f => textura(96, 60, f));
  X.barras = textura(160, 90, (g) => { ['#e8e8e8', '#e6d51f', '#22c7d6', '#25b83a', '#c829b8', '#d1262b', '#2435c4'].forEach((c, i) => R(g, c, i * 23, 0, 23, 66)); R(g, '#101114', 0, 66, 160, 24); R(g, '#fff', 30, 66, 30, 24); });
  X.azul = textura(160, 90, (g) => { R(g, '#1450e0', 0, 0, 160, 90); T(g, '#fff', 'SEM SINAL', 80, 44, 'bold 18px monospace', 'center'); T(g, '#b9ccff', 'chame o Seu Chico', 80, 62, '10px monospace', 'center'); });
  X.quebrada = textura(96, 60, (g) => { R(g, '#0a0a0d', 0, 0, 96, 60); for (let i = 0; i < 12; i++) { const a = rnd(TAU); L(g, '#9fb4c8', 1, [[48, 28], [48 + Math.cos(a) * 25, 28 + Math.sin(a) * 18], [48 + Math.cos(a + .3) * 60, 28 + Math.sin(a + .3) * 50]]); } C(g, '#000', 48, 28, 6); R(g, '#2f62d8', 0, 44, 96, 2); });
  return X;
}

function letreiro(s, fundo, cor) { // placa de sinalização; a largura acompanha o texto
  const w = Math.max(96, s.length * 15 + 24); return textura(w, 40, (g) => { R(g, fundo, 0, 0, w, 40); T(g, cor, s, w / 2, 29, 'bold 23px "Barlow Condensed", "Arial Narrow", sans-serif', 'center'); });
}

// ---------- monstros: quadros 0-1 andar, 2 atacar, 3 dor, 4 morto ----------
const contorno = (f, w, h) => (g) => { // desenha com contorno escuro, para leitura à distância
  const c = tela(w, h, f), s = tela(w, h, (q) => { q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; R(q, '#15101f', 0, 0, w, h); });
  for (const [x, y] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) g.drawImage(s, x, y); g.drawImage(c, 0, 0);
};
const dentes = (g, x, y, w, n, h, c = '#fff8e0') => { for (let i = 0; i < n; i++) P(g, c, [[x + i * w / n, y], [x + (i + 1) * w / n, y], [x + (i + .5) * w / n, y + h]]); };
const DESENHO = {
  bug: [96, 96, (q) => (g) => {
    if (q == 4) { C(g, '#5a1f7a', 48, 86, 38, 8); C(g, '#7b2fa3', 44, 80, 24, 10); C(g, '#f6cf1c', 66, 82, 8, 5); L(g, '#3c1352', 5, [[24, 82], [12, 70]]); L(g, '#3c1352', 5, [[36, 74], [30, 60]]); return; }
    const s = q == 1 ? 1 : -1, y = q == 2 ? -6 : 0;
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const k = (i % 2 ? s : -s) * 5; L(g, '#4a1a66', 6, [[48 + d * 18, 56 + i * 5], [48 + d * (36 + i), 52 + i * 8 + k], [48 + d * (40 - i * 3), 90 - (k > 0 ? k : 0)]]); }
    C(g, '#7b2fa3', 48, 50 + y, 29, 30); C(g, '#9a4cc6', 42, 40 + y, 19, 17); C(g, '#5a1f7a', 48, 70 + y, 22, 10);
    L(g, '#4a1a66', 4, [[36, 24 + y], [26, 8 + y]]); L(g, '#4a1a66', 4, [[60, 24 + y], [70, 8 + y]]); C(g, '#f0542d', 26, 8 + y, 4); C(g, '#f0542d', 70, 8 + y, 4);
    C(g, '#fff6c8', 48, 40 + y, 15, q == 3 ? 4 : 14); if (q != 3) { C(g, '#d8301f', 48, 41 + y, 8); C(g, '#111', 48, 41 + y, 3, 7); } P(g, '#4a1a66', [[30, 26 + y], [48, 34 + y], [66, 26 + y], [48, 28 + y]]);
    const b = q == 2 ? 13 : 6; C(g, '#2a0510', 48, 65 + y, 18, b); dentes(g, 32, 65 - b * .6 + y, 32, 6, 7); dentes(g, 34, 65 + b * .7 + y, 28, 5, -6);
  }],
  relogio: [96, 96, (q) => (g) => {
    if (q == 4) { C(g, '#7d1620', 48, 84, 32, 9); C(g, '#eee', 46, 80, 20, 7); L(g, '#e8b51c', 3, [[70, 82], [84, 74], [80, 90], [92, 84]]); C(g, '#e8b51c', 16, 84, 8, 6); return; }
    const u = q == 1 ? 18 : -12; for (const d of [-1, 1]) { P(g, '#3b2140', [[48 + d * 18, 46], [48 + d * 46, 34 - u], [48 + d * 40, 48 - u * .4], [48 + d * 34, 50], [48 + d * 28, 58], [48 + d * 18, 60]]); L(g, '#6b3f73', 2, [[48 + d * 18, 48], [48 + d * 45, 35 - u]]); }
    C(g, '#e8b51c', 32, 22, 11, 9, -.5); C(g, '#e8b51c', 64, 22, 11, 9, .5); R(g, '#b98a10', 45, 10, 6, 12); C(g, '#c3202c', 48, 50, 29); C(g, '#f5f0e0', 48, 50, 23); for (let i = 0; i < 12; i++) C(g, '#333', 48 + Math.cos(i * TAU / 12) * 19, 50 + Math.sin(i * TAU / 12) * 19, 1.6);
    for (const d of [-1, 1]) { C(g, q == 3 ? '#333' : '#ffdf3a', 48 + d * 9, 44, 6, q == 3 ? 1.5 : 5); if (q != 3) C(g, '#a00', 48 + d * 7, 45, 2.5); L(g, '#222', 3, [[48 + d * 15, 36], [48 + d * 3, 41]]); }
    C(g, '#2a0510', 48, 60, 12, q == 2 ? 9 : 4); dentes(g, 38, 57 - (q == 2 ? 4 : 0), 20, 5, 5); L(g, '#8a8a8a', 5, [[34, 76], [28, 88]]); L(g, '#8a8a8a', 5, [[62, 76], [68, 88]]);
  }],
  impressora: [128, 128, (q) => (g) => {
    if (q == 4) { P(g, '#a8a797', [[12, 118], [20, 90], [60, 82], [112, 96], [118, 118]]); R(g, '#3b3d42', 34, 100, 50, 8); for (let i = 0; i < 6; i++) { g.save(); g.translate(20 + i * 18, 116 - (i % 3) * 5); g.rotate(i); R(g, '#fff', -8, -5, 16, 11); g.restore(); } C(g, '#111', 88, 116, 22, 5); return; }
    const s = q == 1 ? 7 : -7; L(g, '#5a5c62', 11, [[42, 92], [36, 108 - s], [32, 122 - Math.max(0, s)]]); L(g, '#5a5c62', 11, [[86, 92], [92, 108 + s], [96, 122 + Math.min(0, s)]]); R(g, '#2c2d31', 20, 116 - Math.max(0, s), 24, 9); R(g, '#2c2d31', 84, 116 + Math.min(0, s), 24, 9);
    R(g, '#fff', 38, 4, 52, 26); for (let i = 0; i < 4; i++) R(g, '#9ab', 44, 9 + i * 5, 38 - i * 6, 2);
    P(g, '#d9d8c8', [[14, 38], [28, 22], [100, 22], [114, 38]]); R(g, '#c3c2b0', 12, 38, 104, 58); R(g, '#aaa997', 12, 84, 104, 12); R(g, '#e8e7da', 12, 38, 104, 6);
    for (const d of [-1, 1]) { P(g, '#1a1a1e', [[64 + d * 42, 44], [64 + d * 10, 52], [64 + d * 14, 62], [64 + d * 40, 60]]); C(g, q == 3 ? '#fff' : '#ff3a24', 64 + d * 25, 54, 6, q == 3 ? 2 : 4); }
    const b = q == 2 ? 24 : 13; R(g, '#18090d', 26, 66, 76, b); dentes(g, 26, 66, 76, 9, 9); dentes(g, 26, 66 + b, 76, 9, -7); if (q == 2) { P(g, '#fff', [[42, 78], [86, 78], [94, 108], [34, 108]]); T(g, '#c00', 'ERRO', 64, 98, 'bold 14px sans-serif', 'center'); }
    C(g, '#2fe07a', 104, 47, 3); L(g, '#8f8e7e', 9, [[12, 60], [3, 74 + s], [6, 88 + s]]); L(g, '#8f8e7e', 9, [[116, 60], [125, 74 - s], [122, 88 - s]]);
  }],
  chefe: [192, 192, (q) => (g) => { // Seu Chico: q 5 = gargalhada
    const pele = '#8fb04a', esc = '#6d8c34', mac = '#2b4fa0', mac2 = '#1f3a7a', bigode = '#e9e6dc';
    if (q == 4) { C(g, '#00000055', 96, 180, 84, 9); C(g, mac, 112, 160, 60, 22); C(g, '#fff', 126, 150, 20, 10); C(g, pele, 48, 162, 27, 22); P(g, '#f08a24', [[20, 158], [12, 140], [36, 132], [50, 142]]); R(g, bigode, 34, 166, 30, 8); L(g, '#222', 3, [[38, 154], [46, 160]]); L(g, '#222', 3, [[46, 154], [38, 160]]); L(g, '#222', 3, [[54, 154], [62, 160]]); L(g, '#222', 3, [[62, 154], [54, 160]]); R(g, '#3a2418', 164, 160, 20, 20); L(g, '#111', 5, [[90, 142], [120, 172], [150, 150]]); return; }
    const ri = q == 5, s = q == 1 ? 6 : -6, y = ri ? -5 : 0;
    // pernas e botas
    for (const d of [-1, 1]) { const k = d * s > 0 ? 6 : 0; R(g, mac2, 96 + d * 24 - 15, 134, 30, 42 - k); R(g, '#3a2418', 96 + d * 27 - 20, 172 - k, 40, 15); R(g, '#1b100a', 96 + d * 27 - 20, 183 - k, 40, 5); }
    // braços: o esquerdo segura um tripé como porrete
    const a = q == 2 ? 34 : 104 + s; L(g, '#26272c', 7, [[172, a + 14], [182, a - 62]]); for (const [x1, y1] of [[166, -88], [184, -92], [192, -80]]) L(g, '#8d9299', 5, [[182, a - 60], [x1, a + y1 + 4]]); L(g, pele, 23, [[148, 84 + y], [172, q == 2 ? 62 : 104], [172, a + 8]]); C(g, esc, 172, a + 12, 14);
    const b = q == 2 ? 58 : ri ? 112 : 118 - s; L(g, pele, 23, [[44, 84 + y], [20, 100], [ri ? 50 : 20, b + 8]]); C(g, esc, ri ? 52 : 20, b + 12, 14); for (let i = -1; i < 2; i++) { P(g, '#fff8e0', [[172 + i * 9 - 4, a + 20], [172 + i * 9 + 4, a + 20], [172 + i * 9, a + 31]]); if (!ri) P(g, '#fff8e0', [[20 + i * 9 - 4, b + 20], [20 + i * 9 + 4, b + 20], [20 + i * 9, b + 31]]); }
    // barriga, macacão, crachá, cabo enrolado e cinto
    C(g, '#f4f1ea', 96, 92 + y, 56, 34); C(g, mac, 96, 116 + y, 57, 40); R(g, mac, 62, 78 + y, 68, 30); R(g, mac2, 58, 68 + y, 13, 30); R(g, mac2, 121, 68 + y, 13, 30); C(g, '#f6cf1c', 65, 97 + y, 5); C(g, '#f6cf1c', 127, 97 + y, 5);
    for (const r of [0, 6]) L(g, r ? '#33363e' : '#111', 5, [[52 + r, 72 + y], [80, 112 + r + y], [124, 128 + r + y], [150, 112 + y]]);
    R(g, '#fff', 100, 86 + y, 26, 17); R(g, '#c81d2a', 100, 86 + y, 26, 5); T(g, '#1b1d2d', 'CHICO', 113, 100 + y, 'bold 8px sans-serif', 'center'); R(g, '#5a3218', 42, 136 + y, 108, 10); R(g, '#f6cf1c', 88, 134 + y, 16, 14); for (const [x, c] of [[56, '#8d9299'], [72, '#111'], [122, '#c81d5a'], [138, '#8d9299']]) { C(g, c, x, 150 + y, 8); C(g, '#2a2320', x, 150 + y, 3); }
    // cabeça: orelhas, boné com chifres, óculos, nariz e bigodão
    for (const d of [-1, 1]) { P(g, esc, [[96 + d * 34, 44 + y], [96 + d * 58, 32 + y], [96 + d * 38, 62 + y]]); P(g, '#fff8e0', [[96 + d * 24, 18 + y], [96 + d * 44, -2 + y + 4], [96 + d * 38, 28 + y]]); } C(g, pele, 96, 48 + y, 39, 34);
    P(g, '#f08a24', [[60, 34 + y], [66, 12 + y], [96, 5 + y], [126, 12 + y], [132, 34 + y]]); R(g, '#c96a12', 54, 30 + y, 84, 8); T(g, '#fff', 'VÍDEO', 96, 26 + y, 'bold 14px sans-serif', 'center');
    for (const d of [-1, 1]) { C(g, '#22242c', 96 + d * 17, 48 + y, 14, 12); C(g, q == 3 ? '#fff' : '#fffbe0', 96 + d * 17, 48 + y, 11, 9); if (ri || q == 3) { L(g, '#1b1d2d', 3, [[96 + d * 24, 51 + y], [96 + d * 17, 44 + y], [96 + d * 10, 51 + y]]); } else { C(g, '#d8301f', 96 + d * 15, 49 + y, 5); C(g, '#111', 96 + d * 15, 49 + y, 2); } if (q == 2) L(g, '#3c4a1c', 5, [[96 + d * 30, 34 + y], [96 + d * 6, 42 + y]]); } R(g, '#22242c', 92, 46 + y, 8, 3);
    const h = ri ? 17 : q == 2 ? 13 : q == 1 ? 7 : 4; C(g, '#2a0510', 96, 74 + y, 22, h); if (h > 5) { dentes(g, 77, 74 - h * .62 + y, 38, 6, 7); dentes(g, 80, 74 + h * .75 + y, 32, 5, -6); if (ri) C(g, '#d8506a', 96, 83 + y, 11, 5); } else dentes(g, 78, 72 + y, 36, 6, 6);
    P(g, bigode, [[96, 62 + y], [70, 62 + y], [54, 76 + y], [74, 73 + y], [96, 70 + y], [118, 73 + y], [138, 76 + y], [122, 62 + y]]); C(g, '#a5c45c', 96, 59 + y, 10, 8);
  }],
};
const ITENS = {
  cafe: (g) => { R(g, '#f4f1ea', 14, 26, 28, 26); R(g, '#d8d2c4', 14, 46, 28, 6); g.strokeStyle = '#f4f1ea'; g.lineWidth = 5; g.beginPath(); g.arc(44, 38, 8, -1.4, 1.4); g.stroke(); C(g, '#5a3218', 28, 27, 13, 4); L(g, '#ffffffbb', 3, [[22, 20], [25, 13], [21, 6]]); L(g, '#ffffffbb', 3, [[33, 20], [36, 13], [32, 6]]); },
  garrafa: (g) => { R(g, '#c02638', 22, 14, 22, 40); R(g, '#e85a68', 25, 14, 5, 40); R(g, '#222', 20, 8, 26, 9); R(g, '#222', 42, 22, 8, 22); R(g, '#c02638', 42, 27, 4, 12); T(g, '#fff', '+50', 33, 40, 'bold 11px sans-serif', 'center'); },
  sipat: (g) => { R(g, '#fff', 12, 18, 32, 36); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(46, 35, 9, -1.4, 1.4); g.stroke(); C(g, '#1f9a4a', 28, 33, 10); R(g, '#fff', 26, 26, 4, 14); R(g, '#fff', 21, 31, 14, 4); T(g, '#1f9a4a', 'SIPAT', 28, 51, 'bold 9px sans-serif', 'center'); },
  grampos: (g) => { R(g, '#1f6fc4', 8, 30, 48, 24); R(g, '#174f8c', 8, 46, 48, 8); T(g, '#fff', '26/6', 32, 45, 'bold 13px sans-serif', 'center'); for (let i = 0; i < 3; i++) L(g, '#d8dde2', 3, [[14 + i * 14, 28], [14 + i * 14, 18], [24 + i * 14, 18], [24 + i * 14, 28]]); },
  graos: (g) => { P(g, '#6b3a1c', [[14, 14], [50, 14], [54, 58], [10, 58]]); R(g, '#8a5228', 14, 10, 36, 8); C(g, '#f4e3c0', 32, 38, 13); C(g, '#4a240e', 32, 38, 6, 9, .5); L(g, '#f4e3c0', 2, [[29, 32], [34, 44]]); },
  panetone: (g) => { P(g, '#c81d2a', [[12, 32], [52, 32], [48, 58], [16, 58]]); C(g, '#b8742c', 32, 28, 23, 16); C(g, '#d6964a', 28, 22, 12, 6); for (let i = 0; i < 7; i++) C(g, i % 2 ? '#2f8a3c' : '#c81d2a', 16 + i * 5.5, 20 + (i * 7) % 12, 2.5); R(g, '#f6cf1c', 12, 40, 40, 4); },
  cracha: (g) => { L(g, '#c81d5a', 4, [[20, 4], [32, 20], [44, 4]]); R(g, '#f6cf1c', 14, 18, 36, 42); R(g, '#fff', 18, 24, 28, 18); C(g, '#1b1d4d', 32, 31, 5); C(g, '#1b1d4d', 32, 41, 9, 5); R(g, '#1b1d4d', 19, 47, 26, 3); R(g, '#1b1d4d', 19, 53, 18, 3); },
  cafeteira: (g) => { R(g, '#a3182a', 6, 22, 42, 20); R(g, '#d8dde2', 44, 26, 16, 5); R(g, '#d8dde2', 44, 34, 16, 5); R(g, '#222', 10, 40, 12, 18); R(g, '#d43a4c', 6, 22, 42, 5); },
  lancador: (g) => { R(g, '#1f6a34', 4, 22, 50, 20); C(g, '#111', 54, 32, 6, 11); R(g, '#f6cf1c', 14, 22, 6, 20); R(g, '#222', 18, 42, 9, 16); C(g, '#b8742c', 52, 32, 5, 8); },
  chave: (g) => { g.strokeStyle = '#f6cf1c'; g.lineWidth = 8; g.beginPath(); g.arc(20, 26, 11, 0, TAU); g.stroke(); L(g, '#f6cf1c', 7, [[30, 33], [54, 52]]); L(g, '#f6cf1c', 6, [[45, 45], [40, 52]]); L(g, '#f6cf1c', 6, [[53, 51], [48, 58]]); R(g, '#c81d5a', 4, 4, 20, 11); T(g, '#fff', 'TI', 14, 13, 'bold 10px sans-serif', 'center'); },
  claquete: (g) => { R(g, '#1b1d2d', 8, 28, 48, 30); P(g, '#f4f1ea', [[8, 18], [54, 6], [56, 15], [10, 27]]); for (let i = 0; i < 4; i++) P(g, '#1b1d2d', [[14 + i * 11, 17 - i * 3], [19 + i * 11, 15.5 - i * 3], [23 + i * 11, 23 - i * 3], [18 + i * 11, 24.5 - i * 3]]); T(g, '#f6cf1c', 'AULA', 32, 43, 'bold 12px sans-serif', 'center'); T(g, '#fff', 'take 1', 32, 54, '10px sans-serif', 'center'); },
  meta: (g) => { C(g, '#f6cf1c', 32, 34, 20); C(g, '#c99a10', 32, 34, 15); T(g, '#fff3b0', '$', 32, 44, 'bold 28px sans-serif', 'center'); },
};
const TIROS = {
  ponteiro: (g) => { P(g, '#ff4a2a', [[4, 32], [40, 20], [60, 32], [40, 44]]); P(g, '#ffe27a', [[14, 32], [40, 26], [54, 32], [40, 38]]); },
  papel: (g) => { g.translate(32, 32); g.rotate(.5); R(g, '#fff', -20, -14, 40, 28); for (let i = 0; i < 4; i++) R(g, '#c33', -14, -9 + i * 6, 28 - i * 4, 2); },
  erro: (g) => { C(g, '#3f8cff', 32, 32, 26); C(g, '#dfeaff', 32, 32, 18); L(g, '#0a2aa0', 6, [[24, 24], [40, 40]]); L(g, '#0a2aa0', 6, [[40, 24], [24, 40]]); },
  fita: (g) => { R(g, '#15161b', 4, 16, 56, 34); R(g, '#33363e', 4, 16, 56, 4); R(g, '#f4f1ea', 12, 22, 40, 9); T(g, '#c81d2a', 'VHS', 32, 30, 'bold 9px sans-serif', 'center'); for (const x of [20, 44]) { C(g, '#f4f1ea', x, 41, 7); C(g, '#15161b', x, 41, 3); } },
  portal: (g) => { for (let i = 0; i < 6; i++) { g.strokeStyle = ['#f6cf1c', '#1f8a3b', '#12a08a', '#1f6fc4', '#2b2f86', '#c81d5a'][i]; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 29 - i * 5, i, i + 4.6); g.stroke(); } },
  boom: (g) => { for (let i = 0; i < 12; i++) { const a = i * TAU / 12; P(g, '#f0542d', [[32 + Math.cos(a - .2) * 16, 32 + Math.sin(a - .2) * 16], [32 + Math.cos(a) * (i % 2 ? 31 : 24), 32 + Math.sin(a) * (i % 2 ? 31 : 24)], [32 + Math.cos(a + .2) * 16, 32 + Math.sin(a + .2) * 16]]); } C(g, '#f6a01c', 32, 32, 19); C(g, '#fff3b0', 32, 32, 11); },
};

// ---------- armas em primeira pessoa (tela de 320 x 180, base centralizada em x=0) ----------
function desenhaArma(g, w, t, bob, W, H) { // t: 1 logo após o tiro, 0 em repouso
  g.save(); g.translate(W / 2 + Math.min(48, W * .16) + Math.sin(bob) * 5, H + Math.abs(Math.cos(bob)) * 5 + 2); g.scale(.74, .74);
  const luva = '#2c8a86', luvaE = '#1d625f';
  if (w == 0) { // grampeador
    g.translate(0, t * 9); g.rotate(-.08 - t * .1);
    if (t > .6) { P(g, '#ffe27a', [[-32, -92], [-48, -118], [-28, -106], [-20, -128], [-14, -104], [4, -112], [-8, -90]]); }
    P(g, '#8f959c', [[-38, -74], [-8, -84], [30, -10], [-6, 6]]); P(g, '#c81d5a', [[-40, -88 + t * 9], [-10, -98 + t * 9], [34, -26], [0, -6]]); P(g, '#ec4a83', [[-40, -88 + t * 9], [-30, -92 + t * 9], [12, -16], [0, -6]]); R(g, '#33353e', -38, -78, 29, 7);
    P(g, luva, [[6, 8], [-6, -26], [6, -38], [44, -34], [62, 10]]); for (let i = 0; i < 4; i++) C(g, i % 2 ? luva : luvaE, 6 + i * 10, -35 + i * 2, 8, 9);
  } else if (w == 1) { // cafeteira de cano duplo
    g.translate(0, t * 16); if (t > .7) { C(g, '#f0542d', -30, -98, 24, 18); C(g, '#ffe9a0', -30, -98, 13, 10); }
    P(g, '#9aa1a9', [[-40, -86], [-29, -89], [2, -20], [-14, -12]]); P(g, '#c6ccd2', [[-28, -89], [-17, -92], [20, -26], [4, -20]]); C(g, '#1a1a1e', -35, -87, 5, 3); C(g, '#1a1a1e', -23, -90, 5, 3);
    P(g, '#a3182a', [[-22, -44], [16, -58], [64, 6], [-2, 14]]); P(g, '#d43a4c', [[-22, -44], [-10, -49], [22, 10], [-2, 14]]); C(g, '#f4f1ea', 20, -30, 9); C(g, '#5a3218', 20, -30, 6); L(g, '#fff', 2, [[20, -30], [24, -35]]);
    if (t > .2 && t < .7) for (let i = 0; i < 3; i++) C(g, '#ffffff66', -26 + i * 6, -100 - i * 9 - (1 - t) * 20, 6 + i * 2); P(g, luva, [[-30, 6], [-32, -28], [-12, -38], [2, -24], [4, 10]]); for (let i = 0; i < 3; i++) C(g, luvaE, -26 + i * 9, -30 + i * 2, 6, 8);
  } else { // lança-panetone
    g.translate(0, t * 22); if (t > .7) C(g, '#ffe9a0', -34, -98, 26, 20);
    P(g, '#1f6a34', [[-62, -78], [-14, -98], [70, 6], [-14, 22]]); P(g, '#3a9a55', [[-62, -78], [-50, -83], [4, 18], [-14, 22]]); P(g, '#f6cf1c', [[-40, -46], [10, -66], [18, -56], [-34, -34]]); C(g, '#0d2413', -38, -88, 25, 14, -.4); C(g, '#c81d2a', -38, -86, 18, 9, -.4); C(g, '#b8742c', -38, -89, 17, 8, -.4); C(g, '#2f8a3c', -43, -90, 2); C(g, '#c81d2a', -34, -91, 2);
    P(g, luva, [[10, 14], [2, -24], [24, -40], [54, -24], [66, 12]]); for (let i = 0; i < 3; i++) C(g, luvaE, 12 + i * 11, -30 + i * 3, 7, 9);
  }
  g.restore();
}
function desenhaChute(g, t, W, H) { // t de 0 a 1
  const k = Math.sin(t * Math.PI); g.save(); g.translate(W / 2 - 70 + k * 40, H + 80 - k * 108);
  P(g, '#24386b', [[-40, 110], [-22, 30], [22, 30], [36, 110]]); P(g, '#e8e4da', [[-24, 34], [-28, 0], [-20, -26], [20, -26], [28, 0], [24, 34]]); for (let i = 0; i < 5; i++) R(g, '#b9b4a8', -23 + i, -18 + i * 10, 46 - i * 2, 4); C(g, '#f0542d', 0, 26, 16, 5); g.restore();
}
function desenhaCara(g, hp, dor, riso) { // rosto do herói na barra
  R(g, '#0d0e2c', 0, 0, 32, 32); const pe = hp > 60 ? '#c98a63' : hp > 25 ? '#bd7a58' : '#a96a55';
  R(g, '#2c1a14', 6, 3, 20, 10); for (let i = 0; i < 5; i++) P(g, '#2c1a14', [[6 + i * 4, 5], [10 + i * 4, 5], [7 + i * 4.4, 0]]); R(g, pe, 7, 8, 18, 19); R(g, '#8a573d', 7, 24, 18, 4); R(g, pe, 11, 24, 10, 3);
  R(g, '#1f8a3b', 3, 11, 4, 9); R(g, '#1f8a3b', 25, 11, 4, 9); R(g, '#1f8a3b', 5, 2, 22, 2); R(g, '#1f8a3b', 4, 3, 2, 8); R(g, '#1f8a3b', 26, 3, 2, 8);
  R(g, '#2c1a14', 9, dor ? 13 : 11, 5, 2); R(g, '#2c1a14', 18, dor ? 13 : 11, 5, 2);
  if (hp <= 0) { L(g, '#111', 1, [[9, 14], [13, 18]]); L(g, '#111', 1, [[13, 14], [9, 18]]); L(g, '#111', 1, [[19, 14], [23, 18]]); L(g, '#111', 1, [[23, 14], [19, 18]]); }
  else { const o = dor ? 1 : 3; R(g, '#fff', 9, 15, 5, o); R(g, '#fff', 18, 15, 5, o); const x = Math.sin(performance.now() / 900) > .6 ? 2 : Math.sin(performance.now() / 900) < -.6 ? 0 : 1; R(g, '#111', 10 + x, 15, 2, o); R(g, '#111', 19 + x, 15, 2, o); R(g, '#7d4a4a', 9, 18, 5, 1); R(g, '#7d4a4a', 18, 18, 5, 1); }
  R(g, '#8a573d', 15, 17, 2, 4); if (riso) { R(g, '#fff', 11, 22, 10, 3); R(g, '#7a2f20', 11, 25, 10, 1); } else R(g, '#7a2f20', 12, dor ? 22 : 23, 8, dor ? 4 : 1);
  if (hp < 70) R(g, '#8d1a4d', 21, 9, 2, 5); if (hp < 45) { R(g, '#8d1a4d', 9, 20, 2, 5); R(g, '#8d1a4d', 14, 9, 3, 2); } if (hp < 25) R(g, '#8d1a4d', 17, 19, 6, 2);
}
