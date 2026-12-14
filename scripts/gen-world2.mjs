// Gera as fases do Mundo 2 (Costa Celeste): public/assets/levels/2-1.json a 2-5.json (F6b),
// o castelo com o chefe, castle-2.json (F6c), e a fase de teste da água, test-f6a.json (F6a: 2 telas de altura, correnteza e Magikarps).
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
    /**
     * Piscina de x0 a x1: água das linhas `top` a `bottom` e chão do fundo até a base da fase.
     * Com a terra em volta com o topo em `top`, a superfície fica no nível da terra.
     */
    pool(x0, x1, top, bottom, current) {
      L.water(x0, x1, top, bottom, current);
      fill(x0, x1, bottom + 1, H - 1, SOLID);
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

// ---- Mundo 2 (F6b) ----------------------------------------------------------------------
// Fases de 1 tela de altura: a terra tem o topo na linha 9 (LAND) e as piscinas vão da
// linha 9 à 12, com o fundo na 13. Assim a superfície fica no nível da terra e o herói sai
// da água com um pulo. Ilhas têm o topo na linha 8.
const LAND = 9;
const SEA = [LAND, 12];

// 2-1 · Praia (200 tiles = 12,5 telas). Ensina a nadar: a primeira piscina é rasa e sem
// inimigos; depois vem o Lapras e os primeiros Magikarps.
levels['2-1'] = level(200, 14)
  .ground(0, 19, LAND)
  .spawn(3, LAND)
  .bushes(LAND - 1, 2, 12)
  .q(8, 5, 'oran-berry')
  .enemies('rattata', LAND, 15)
  // Piscina rasa (2 tiles), segura.
  .pool(20, 27, LAND, 10)
  .coins(21, 26, 7)
  .ground(28, 39, LAND)
  // Piscina funda com o Lapras.
  .pool(40, 59, ...SEA)
  .obj('lapras', 41, LAND - 1)
  .pokeball(50, 12)
  .coins(44, 56, 11)
  .ground(60, 79, LAND)
  .enemies('shellder', LAND, 66)
  .enemies('rattata', LAND, 74)
  .oneWay(68, 72, 6)
  .pokeball(70, 4)
  .pool(80, 95, ...SEA)
  .enemies('magikarp', 12, 88)
  .ground(96, 119, LAND)
  .checkpoint(100, LAND)
  .enemies('rattata', LAND, 110)
  // Buraco de 2 tiles.
  .ground(122, 139, LAND)
  .enemies('rattata', LAND, 128, 134)
  .pokeball(136, 6)
  .pool(140, 163, ...SEA)
  .enemies('magikarp', 12, 146, 156)
  .pokeball(152, 12)
  .ground(164, 199, LAND)
  .enemies('rattata', LAND, 172)
  .oneWay(176, 180, 7)
  .pokeball(178, 5)
  .goal(192, LAND);

// 2-2 · Mar aberto (208 tiles = 13 telas). Magikarps saltando, ilhas e a Pedra d'Água.
levels['2-2'] = level(208, 14)
  .ground(0, 15, LAND)
  .spawn(3, LAND)
  .q(9, 5, 'water-stone')
  .pool(16, 59, ...SEA)
  .ground(30, 33, 8)
  .ground(46, 48, 8)
  .enemies('magikarp', 12, 22, 40, 53)
  .pokeball(26, 5)
  .pokeball(44, 12)
  .ground(60, 75, LAND)
  .q(64, 5, 'oran-berry')
  .enemies('rattata', LAND, 66)
  .enemies('shellder', LAND, 72)
  .pool(76, 91, ...SEA)
  .enemies('magikarp', 12, 80, 88)
  .ground(92, 111, LAND)
  .checkpoint(100, LAND)
  .oneWay(104, 108, 7)
  .pokeball(106, 5)
  .pool(112, 159, ...SEA)
  .ground(124, 126, 8)
  .ground(140, 142, 8)
  .enemies('magikarp', 12, 118, 132, 148, 154)
  .pokeball(133, 12)
  .coins(115, 121, 6)
  .ground(160, 207, LAND)
  .enemies('shellder', LAND, 170)
  .enemies('rattata', LAND, 180, 186)
  .oneWay(174, 178, 6)
  .pokeball(176, 4)
  .goal(200, LAND);

// 2-3 · Recife (208 x 28 tiles = 13 telas de largura e 2 de altura). Fase subaquática: a
// superfície fica na linha 9 e o fundo na 26. Rochas no teto e no fundo, correntezas e a
// saída secreta: a chave fica no fundo, na correnteza para a esquerda, e a fechadura fica na
// praia do fim, antes da fita.
const REEF_TOP = 9;
levels['2-3'] = level(208, 28)
  .ground(0, 7, REEF_TOP)
  .spawn(3, REEF_TOP)
  .q(5, 5, 'oran-berry')
  .pool(8, 195, REEF_TOP, 25)
  // Correntezas antes das rochas, para não apagá-las.
  .water(36, 66, REEF_TOP, 15, 'right')
  .water(100, 140, 16, 25, 'left')
  .water(156, 190, REEF_TOP, 15, 'right')
  .wall(30, 32, REEF_TOP, 13)
  .wall(46, 48, 18, 25)
  .wall(70, 72, REEF_TOP, 12)
  .wall(90, 92, 16, 25)
  .wall(130, 133, REEF_TOP, 14)
  .wall(150, 152, 17, 25)
  .wall(172, 174, REEF_TOP, 12)
  .enemies('magikarp', 12, 24, 82, 164)
  .enemies('magikarp', 21, 58, 118, 184)
  .enemies('shellder', 26, 60, 110, 160)
  .coins(12, 20, 12)
  .coins(76, 84, 18)
  .pokeball(40, 20)
  .pokeball(75, 24)
  .pokeball(112, 24)
  .pokeball(145, 12)
  .pokeball(180, 23)
  .checkpoint(100, 26)
  .obj('key', 124, 25)
  .ground(196, 207, REEF_TOP)
  .obj('keyhole', 199, REEF_TOP - 2, 1, 2)
  .goal(203, REEF_TOP);

// 2-4 · Píer (216 tiles = 13,5 telas). O Rapidash no começo, píeres de mão única sobre a água
// com Shellders, Magikarps por baixo e um buraco de 3 tiles.
levels['2-4'] = level(216, 14)
  .ground(0, 15, LAND)
  .spawn(3, LAND)
  .q(7, 5, 'oran-berry')
  .obj('rapidash', 10, LAND - 1)
  .pool(16, 55, ...SEA)
  .oneWay(20, 27, 7)
  .oneWay(32, 39, 7)
  .oneWay(44, 51, 7)
  .enemies('shellder', 7, 24, 36)
  .enemies('magikarp', 12, 30, 42)
  .pokeball(48, 5)
  .ground(56, 71, LAND)
  .enemies('rattata', LAND, 62, 68)
  .oneWay(64, 68, 7)
  .pokeball(66, 5)
  .pool(72, 103, ...SEA)
  .oneWay(76, 83, 7)
  .oneWay(90, 97, 7)
  .enemies('shellder', 7, 80, 94)
  .enemies('magikarp', 12, 87, 100)
  .pokeball(88, 12)
  .ground(104, 127, LAND)
  .checkpoint(108, LAND)
  .enemies('rattata', LAND, 116)
  .enemies('shellder', LAND, 122)
  // Buraco de 3 tiles.
  .ground(131, 147, LAND)
  .enemies('rattata', LAND, 138)
  .oneWay(138, 142, 6)
  .pokeball(140, 4)
  .pool(148, 187, ...SEA)
  .oneWay(152, 159, 7)
  .oneWay(168, 175, 7)
  .enemies('shellder', 7, 156, 172)
  .enemies('magikarp', 12, 162, 180)
  .pokeball(164, 12)
  .ground(188, 215, LAND)
  .enemies('rattata', LAND, 196)
  .goal(208, LAND);

// 2-5 · Tudo junto (240 tiles = 15 telas). Correntezas nas piscinas, píeres, ilhas, buracos
// de 3 tiles, as duas montarias e um Doce Raro.
levels['2-5'] = level(240, 14)
  .ground(0, 15, LAND)
  .spawn(3, LAND)
  .q(8, 5, 'oran-berry')
  .pool(16, 47, ...SEA, 'right')
  .obj('lapras', 18, LAND - 1)
  .enemies('magikarp', 12, 24, 38)
  .pokeball(32, 12)
  .ground(48, 63, LAND)
  .enemies('shellder', LAND, 54)
  .enemies('rattata', LAND, 60)
  .q(56, 5, 'rare-candy')
  // Buraco de 3 tiles.
  .ground(67, 79, LAND)
  .oneWay(70, 74, 6)
  .pokeball(72, 4)
  // Calma em cima, correnteza para a esquerda embaixo.
  .pool(80, 119, LAND, 10)
  .pool(80, 119, 11, 12, 'left')
  .oneWay(86, 93, 7)
  .oneWay(104, 111, 7)
  .enemies('shellder', 7, 90, 108)
  .enemies('magikarp', 12, 98, 116)
  .pokeball(100, 12)
  .ground(120, 139, LAND)
  .checkpoint(124, LAND)
  .obj('rapidash', 130, LAND - 1)
  .enemies('rattata', LAND, 136)
  // Buraco de 3 tiles.
  .ground(143, 159, LAND)
  .enemies('rattata', LAND, 150)
  .enemies('shellder', LAND, 156)
  .oneWay(150, 154, 6)
  .pokeball(152, 4)
  .pool(160, 207, ...SEA, 'right')
  .ground(176, 178, 8)
  .ground(192, 194, 8)
  .enemies('magikarp', 12, 168, 184, 200)
  .pokeball(186, 12)
  .ground(208, 239, LAND)
  .enemies('rattata', LAND, 216, 224)
  .goal(232, LAND);

// Castelo do Mundo 2 (F6c · 80 tiles = 5 telas): corredor de 4 telas com piscinas, Magikarps
// e Shellders, 2 blocos ? com Fruta Oran e o checkpoint antes da arena. Arena na última tela
// (colunas 64 a 79): chão dos dois lados e a piscina do chefe no meio (colunas 69 a 74, 4
// tiles de fundo), com a superfície no nível do chão. O retângulo do chefe é a piscina. Sem
// fita e sem Moedas Pokébola: a fase acaba ao vencer o chefe.
levels['castle-2'] = level(80, 14)
  .ground(0, 79, LAND)
  .wall(0, 79, 0, 0)
  .spawn(3, LAND)
  .q(8, 5, 'oran-berry')
  .enemies('rattata', LAND, 14)
  .pool(18, 25, ...SEA)
  .enemies('magikarp', 12, 21)
  .wall(28, 29, LAND - 2, LAND - 1)
  .enemies('shellder', LAND, 34)
  .pool(38, 47, ...SEA)
  .enemies('magikarp', 12, 40, 45)
  .coins(39, 46, 5)
  .q(52, 5, 'oran-berry')
  .enemies('shellder', LAND, 55)
  .checkpoint(60, LAND)
  // Arena.
  .pool(69, 74, ...SEA)
  .wall(79, 79, 1, LAND - 1)
  .obj('boss-arena', 64, 0, 16, 14)
  .obj('gyarados', 69, LAND, 6, 4);

for (const [name, L] of Object.entries(levels)) {
  const file = path.join(root, 'public/assets/levels', `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(L.build()));
  console.log('ok', file);
}
