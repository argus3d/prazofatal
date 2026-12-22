// DADOS: números e posições usados pelo navegador E pelo servidor PHP.
// Mudou algo aqui ou no mapa.js? Rode: node exporta-mundo.mjs
const TIPOS = {
  bug: { hp: 26, vel: 3.1, w: 1.05, h: 1.05, r: .32, pts: 100, dano: 9, cor: '#8b38b8', voz: 'bug' },
  relogio: { hp: 32, vel: 2.4, w: 1.05, h: 1.05, r: .32, pts: 150, dano: 9, cor: '#e8b51c', voz: 'relogio', voa: 1, alc: 13, tiro: 'ponteiro', vt: 8 },
  impressora: { hp: 80, vel: 1.7, w: 1.5, h: 1.5, r: .4, pts: 300, dano: 13, cor: '#d9d8c8', voz: 'impressora', alc: 15, tiro: 'papel', vt: 9 },
  chefe: { hp: 900, vel: 1.9, w: 2.8, h: 2.8, r: .75, pts: 5000, dano: 12, cor: '#3f7cff', voz: 'chefe', alc: 30, tiro: 'erro', vt: 7.5 },
};
const DIF = [{ d: .5, hp: .8, n: 'Estagiário' }, { d: 1, hp: 1, n: 'Pleno' }, { d: 1.5, hp: 1.25, n: 'Sênior sem férias' }];
const INICIO = { x: 9.6, y: 0, z: 8.5, yaw: Math.PI / 2 + .12 };
const PB = -3.6, SUB = PB + .76; // piso do andar de baixo e tampo das mesas de lá
const MONSTROS = [
  ['bug', 2, 3.2], ['bug', 6.4, 3.6], ['bug', 11.3, 4], ['relogio', 1.8, 7.6], ['bug', 16, 8.8], ['relogio', 17, 3.6], ['impressora', 20.5, 4.2], ['bug', 22.6, 9.8], ['bug', -3.6, 10], ['impressora', 27.5, 6], ['relogio', 28.5, 5.2], ['bug', -.8, 15.8],
  // ala de estúdios
  ['bug', 10, 14.5], ['relogio', 5, 14.5], ['bug', 6.8, 20], ['impressora', 14.4, 20.6], ['bug', 22.8, 20.4], ['relogio', 17.4, 20.4],
  // andar de baixo: corredor, refeitório, copa e reuniões
  ['bug', 10.5, -9.3], ['relogio', 5, -9.3], ['bug', 12.1, -12.2], ['relogio', 18.5, -12.3], ['impressora', 15.3, -18.4], ['bug', 1.2, -12.4], ['bug', 5.4, -6.3], ['relogio', 10.2, -6.4], ['bug', 17.2, -6.3], ['impressora', 28.4, -9.3], ['bug', 26, -13.4], ['bug', 29, -1.8],
];
const MONSTROS_SENIOR = [['impressora', 11, 9.4], ['relogio', 6, 9], ['bug', 21, 11], ['impressora', 12, 14.5], ['bug', 6.6, -17], ['impressora', 20, -9.3]];
const COISAS = [
  ['cafe', 8, 11.9], ['cafe', 10.2, 12], ['grampos', 6.2, 8.6], ['grampos', 16.4, 3.6], ['cafeteira', 11.4, 6.2], ['graos', 1, 11], ['graos', 21, 2], ['garrafa', 22.8, 1], ['sipat', 1, 1], ['cracha', 29.2, 6, .8], ['graos', 25.2, 8.3], ['cafe', 25.2, 3.7], ['meta', -3, 15], ['meta', -1, 15], ['meta', -2, 14.4], ['garrafa', -.2, 15.2], ['panetone', -3, 16.4], ['panetone', -1, 16.5], ['lancador', -1, 7.6], ['garrafa', -1, 1], ['graos', -1, 6.4], ['graos', -9.8, 8], ['panetone', -9.8, .8], ['panetone', -1, 3.2], ['cafe', -5.5, .8], ['cafe', -5.5, 8], ['sipat', 22.9, 7.4], ['grampos', -6.5, 8],
  ['claquete', 1.8, 22.2], ['claquete', 15.2, 22.2], ['claquete', 23.3, 22.2], ['grampos', 2, 14.5], ['graos', 7.6, 16.8], ['cafe', 9.3, 20], ['garrafa', 20.6, 16.6], ['graos', 23.4, 18.6],
  ['chave', 26.8, -4.2, SUB], ['grampos', 22.2, -9.2], ['cafe', 1, -9.3], ['graos', 1.2, -1.8], ['garrafa', 12.7, -1.8], ['grampos', 19.8, -1.8], ['sipat', 7.1, -12], ['meta', 1, -20.2], ['panetone', 28.8, -20], ['graos', 23, -12], ['cafe', 14.4, -12], ['cafe', 18.6, -18.4], ['garrafa', 29.2, -12],
];
const CONSUMO = ['cafe', 'garrafa', 'sipat', 'grampos', 'graos', 'panetone']; // no multiplayer, voltam depois de um tempo
const ONDAS = { // [tipo, x, z, atraso]
  chave: [['bug', 26.8, -9.2, .3], ['bug', 22.2, -9.4, 1], ['relogio', 16, -9.3, 2], ['bug', 12.4, -9.4, 2.6]],
  cracha: [['bug', 21, 5.6, 0], ['bug', 20.6, 9.6, 1.1], ['relogio', 16, 4, 2.2], ['impressora', 11.2, 9, 3.3], ['bug', 6.4, 9.2, 4.4], ['relogio', 7, 3.6, 5.5], ['bug', 2, 10.6, 6.6], ['impressora', 1.8, 8, 7.7]],
  fase1: [['bug', -7, 1.5, 0], ['bug', -7, 7.4, .4], ['relogio', -9.5, 4.4, .8]],
  fase2: [['bug', -7, 1.5, 0], ['bug', -7, 7.4, .4], ['impressora', -9.5, 4.4, .8]],
  vitoria: [['bug', 6, 9, 3], ['bug', 15, 9, 3], ['impressora', 20, 9.6, 3], ['relogio', 10, 4, 3]],
};
const CAFE_VIDA = 30, CAFE_ESPERA = 20; // máquinas de café
