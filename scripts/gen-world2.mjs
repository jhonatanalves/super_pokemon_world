// Gera as fases do Mundo 2 (Costa Celeste). Na F6a: a fase de teste da água,
// public/assets/levels/test-f6a.json (2 telas de altura, correnteza e Magikarps).
// Uso, na raiz do projeto: node scripts/gen-world2.mjs
// Atenção: regrava os arquivos gerados. Mudanças feitas no Tiled nessas fases se perdem.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(
  fs.readFileSync(path.join(root, 'public/assets/levels/test-f4.json'), 'utf-8'),
);
const T = 16;
// Tiles (id no tileset; gid = id + 1)
const SOLID = 0,
  ONEWAY = 1,
  WATER = 13,
  CURRENT_RIGHT = 14,
  CURRENT_LEFT = 15;
const BUSH = 8;

/** Tileset da test-f4 com os tiles de correnteza (F6a). */
function tileset() {
  const ts = JSON.parse(JSON.stringify(base.tilesets[0]));
  const water = (id, current) => ({
    id,
    properties: [
      { name: 'current', type: 'string', value: current },
      { name: 'shape', type: 'string', value: 'water' },
    ],
  });
  ts.tiles = [
    ...ts.tiles.filter((t) => t.id !== CURRENT_RIGHT && t.id !== CURRENT_LEFT),
    water(CURRENT_RIGHT, 'right'),
    water(CURRENT_LEFT, 'left'),
  ];
  return ts;
}

/** Fase de W x H tiles; o chão padrão tem o topo em `floor` (linha). */
function level(W, H) {
  const terrain = new Array(W * H).fill(0);
  const back = new Array(W * H).fill(0);
  const objects = [];
  const set = (layer, x, y, id) => {
    if (x < 0 || x >= W || y < 0 || y >= H) throw new Error(`fora da fase: ${x},${y}`);
    layer[y * W + x] = id + 1;
  };
  const fill = (x0, x1, y0, y1, id) => {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) set(terrain, x, y, id);
  };
  const push = (o) =>
    objects.push({ id: objects.length + 1, name: '', rotation: 0, visible: true, ...o });
  const L = {
    /** Bloco sólido de x0 a x1, da linha `top` até o fundo da fase. */
    ground(x0, x1, top) {
      fill(x0, x1, top, H - 1, SOLID);
      return L;
    },
    wall(x0, x1, top, bottom) {
      fill(x0, x1, top, bottom, SOLID);
      return L;
    },
    oneWay(x0, x1, y) {
      fill(x0, x1, y, y, ONEWAY);
      return L;
    },
    /** Água parada (ou com correnteza: 'right' / 'left') de x0 a x1, das linhas y0 a y1. */
    water(x0, x1, y0, y1, current) {
      const id = current === 'right' ? CURRENT_RIGHT : current === 'left' ? CURRENT_LEFT : WATER;
      fill(x0, x1, y0, y1, id);
      return L;
    },
    bushes(y, ...xs) {
      for (const x of xs) {
        set(back, x, y, BUSH);
        set(back, x + 1, y, BUSH);
      }
      return L;
    },
    obj(type, x, y, w = 1, h = 1, props) {
      const o = { type, x: x * T, y: y * T, width: w * T, height: h * T };
      if (props)
        o.properties = Object.entries(props).map(([name, value]) => ({
          name,
          type: typeof value === 'number' ? 'int' : 'string',
          value,
        }));
      push(o);
      return L;
    },
    spawn(x, top) {
      push({ type: 'spawn', x: x * T + 8, y: top * T, width: 0, height: 0, point: true });
      return L;
    },
    /** Inimigos com os pés na linha `top`. */
    enemies(type, top, ...xs) {
      for (const x of xs) L.obj(type, x, top - 1);
      return L;
    },
    coins(x0, x1, y) {
      for (let x = x0; x <= x1; x++) L.obj('coin', x, y);
      return L;
    },
    pokeball(x, y) {
      return L.obj('pokeball-coin', x, y);
    },
    q(x, y, content) {
      return L.obj('question-block', x, y, 1, 1, content ? { content } : undefined);
    },
    checkpoint(x, top) {
      return L.obj('checkpoint', x, top - 3, 1, 3);
    },
    goal(x, top) {
      return L.obj('goal', x, top - 8, 2, 8);
    },
    build() {
      const map = JSON.parse(JSON.stringify(base));
      map.width = W;
      map.height = H;
      map.tilesets = [tileset()];
      map.layers[0] = { ...map.layers[0], width: W, height: H, data: back };
      map.layers[1] = { ...map.layers[1], width: W, height: H, data: terrain };
      map.layers[2] = { ...map.layers[2], objects };
      map.nextobjectid = objects.length + 1;
      // Aviso visível no Tiled (Mapa > Propriedades do mapa).
      map.properties = [
        {
          name: 'aviso',
          type: 'string',
          value:
            'Fase gerada por scripts/gen-world2.mjs. Rodar o script de novo regrava este arquivo e apaga as edições feitas no Tiled. Ao editar aqui, não rode mais o script ou passe a mudança para ele.',
        },
      ];
      return map;
    },
  };
  return L;
}

const levels = {};

// Fase de teste da F6a (96 x 28 tiles = 6 telas de largura e 2 de altura). Praia, um lago
// calmo para aprender a nadar (com o Lapras), o rio com correnteza para a direita, um trecho
// com correnteza para a esquerda por baixo de água calma, os Magikarps saltando e a fita.
// A superfície fica na linha 15; o fundo, na linha 26.
levels['test-f6a'] = level(96, 28)
  .ground(0, 11, 15)
  .spawn(3, 15)
  .bushes(14, 2, 7)
  .q(6, 11, 'water-stone')
  // Lago calmo e raso para aprender (linhas 15 a 19), sem inimigos.
  .water(12, 27, 15, 19)
  .ground(12, 27, 20)
  .obj('lapras', 14, 14)
  .coins(16, 24, 18)
  // Rio fundo com correnteza para a direita e Magikarps.
  .water(28, 55, 15, 25, 'right')
  .ground(28, 55, 26)
  .enemies('magikarp', 18, 34, 46)
  .pokeball(41, 24)
  .coins(30, 36, 22)
  // Calma em cima, correnteza para a esquerda embaixo.
  .water(56, 71, 15, 19)
  .water(56, 71, 20, 25, 'left')
  .ground(56, 71, 26)
  .enemies('magikarp', 17, 60, 67)
  .pokeball(64, 25)
  .wall(62, 62, 20, 22)
  .checkpoint(52, 15)
  .oneWay(50, 54, 15)
  // Lago final calmo, raso, e a praia com a fita.
  .water(72, 81, 15, 21)
  .ground(72, 81, 22)
  .enemies('magikarp', 17, 76)
  .ground(82, 95, 15)
  .goal(90, 15);

for (const [name, L] of Object.entries(levels)) {
  const file = path.join(root, 'public/assets/levels', `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(L.build()));
  console.log('ok', file);
}
