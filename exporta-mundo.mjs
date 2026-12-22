// Gera mundo.json (colisões, portas, monstros e itens) para o servidor PHP, a partir de dados.js e mapa.js.
// Uso: node exporta-mundo.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url)), le = f => fs.readFileSync(dir + f, 'utf8');
// o mapa também desenha; aqui só interessam as colisões, então three.js e canvas viram um objeto que aceita tudo
const nada = new Proxy(function () { }, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : nada, apply: () => nada, construct: () => nada, set: () => true });
const c = vm.createContext({ THREE: nada, document: nada, console });
const fim = `;cena = THREE; montaMapa(); JSON.stringify({ hash: assinatura(), caixas: colis.map(c => [c.x0, c.x1, c.z0, c.z1, c.y0, c.y1, c.esc ? 1 : 0].map(v => +v.toFixed(4))),
 portas: Object.fromEntries(portas.map(p => [p.nome, { caixa: colis.indexOf(p.c), x: p.x, z: p.z }])), alvos: alvos.map(a => a.tipo), maquinas: maquinas.length, estudios: estudios.length,
 grade: { GX, GZ, CEL, GW, GH }, ALT, PISO2, PB, ESC, TIPOS, DIF, INICIO, MONSTROS, MONSTROS_SENIOR, COISAS: COISAS.map(([k, x, z, y]) => [k, x, z, y ?? terreno(x, z)]), CONSUMO, ONDAS, CAFE_VIDA, CAFE_ESPERA, CHICO })`;
const s = vm.runInContext(['dados.js', 'arte.js', 'mapa.js'].map(le).join('\n') + fim, c);
fs.writeFileSync(dir + 'mundo.json', s); const m = JSON.parse(s);
// todo monstro e item precisa ser alcançável a pé, com as portas abertas
const ruins = vm.runInContext(`portas.forEach(p => p.c.on = false); calculaCampo(INICIO.x, INICIO.z);
 [...MONSTROS, ...MONSTROS_SENIOR, ...Object.values(ONDAS).flat(), ...COISAS, ...CHICO.ajuda, ['chefe', CHICO.x, CHICO.z]].filter(([k, x, z, y]) => !(y > terreno(x, z) + .3) && !(${`campo.chao[cel(x, z)]`} >= 0)).map(a => a.join(' '))`, c);
console.log(`mundo.json: ${m.caixas.length} caixas, ${Object.keys(m.portas).length} portas, ${m.MONSTROS.length} monstros, ${m.COISAS.length} itens`);
console.log(ruins.length ? 'ATENÇÃO, fora do alcance: ' + JSON.stringify(ruins) : 'Tudo alcançável.');
