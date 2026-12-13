// Gera as fases do Mundo 1: public/assets/levels/1-1.json a 1-5.json (F5d) e castle-1.json (F5e).
// Uso, na raiz do projeto: node scripts/gen-world1.mjs
// Atenção: regrava os 6 arquivos. Mudanças feitas no Tiled nessas fases se perdem.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(
  fs.readFileSync(path.join(root, 'public/assets/levels/test-f4.json'), 'utf-8'),
);
const H = 14;
const T = 16;
// Tiles (id no tileset; gid = id + 1)
const SOLID = 0,
  ONEWAY = 1,
  UP45 = 2,
  DOWN45 = 3,
  UP22A = 4,
  UP22B = 5,
  DOWN22A = 6,
  DOWN22B = 7;
const BUSH = 8,
  PIPE_TL = 9,
  PIPE_TR = 10,
  PIPE_L = 11,
  PIPE_R = 12;

function level(W) {
  const terrain = new Array(W * H).fill(0);
  const back = new Array(W * H).fill(0);
  const objects = [];
  const set = (layer, x, y, id) => {
    if (x < 0 || x >= W || y < 0 || y >= H) throw new Error(`fora da fase: ${x},${y}`);
    layer[y * W + x] = id + 1;
  };
  const push = (o) =>
    objects.push({ id: objects.length + 1, name: '', rotation: 0, visible: true, ...o });
  const L = {
    /** ChÃ£o em trechos [x0, x1] (inclusive), com o topo na linha `top`. */
    ground(...segments) {
      for (const [x0, x1, top = 12] of segments)
        for (let x = x0; x <= x1; x++) for (let y = top; y < H; y++) set(terrain, x, y, SOLID);
      return L;
    },
    /** Bloco sÃ³lido de x0 a x1, da linha `top` atÃ© `bottom`. */
    wall(x0, x1, top, bottom = 11) {
      for (let x = x0; x <= x1; x++) for (let y = top; y <= bottom; y++) set(terrain, x, y, SOLID);
      return L;
    },
    oneWay(x0, x1, y) {
      for (let x = x0; x <= x1; x++) set(terrain, x, y, ONEWAY);
      return L;
    },
    /** Morro de 45Â° com `h` linhas a partir de x0, com platÃ´ de `flat` tiles. */
    hill(x0, h, flat, top = 12) {
      for (let i = 0; i < h; i++) {
        const y = top - 1 - i;
        const left = x0 + i;
        const right = x0 + 2 * h - 1 + flat - i;
        set(terrain, left, y, UP45);
        set(terrain, right, y, DOWN45);
        for (let x = left + 1; x < right; x++) set(terrain, x, y, SOLID);
      }
      return L;
    },
    /** Morro suave (22,5Â°): cada linha sobe em 2 tiles. */
    softHill(x0, h, flat, top = 12) {
      for (let i = 0; i < h; i++) {
        const y = top - 1 - i;
        const left = x0 + 2 * i;
        const right = x0 + 4 * h - 1 + flat - 2 * i;
        set(terrain, left, y, UP22A);
        set(terrain, left + 1, y, UP22B);
        set(terrain, right - 1, y, DOWN22A);
        set(terrain, right, y, DOWN22B);
        for (let x = left + 2; x < right - 1; x++) set(terrain, x, y, SOLID);
      }
      return L;
    },
    /** Cano de 2 tiles com a boca na linha `top`, atÃ© `bottom`; `piper` pÃµe um inimigo nele. */
    pipe(x, top, piper = false, bottom = 11) {
      set(terrain, x, top, PIPE_TL);
      set(terrain, x + 1, top, PIPE_TR);
      for (let y = top + 1; y <= bottom; y++) {
        set(terrain, x, y, PIPE_L);
        set(terrain, x + 1, y, PIPE_R);
      }
      if (piper) L.obj('bellsprout', x, top - 1, 2, 1);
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
    spawn(x, top = 12) {
      push({ type: 'spawn', x: x * T + 8, y: top * T, width: 0, height: 0, point: true });
      return L;
    },
    /** Inimigos com os pÃ©s na linha `top`. */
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
    hidden(x, y, content) {
      return L.obj('hidden-block', x, y, 1, 1, content ? { content } : undefined);
    },
    bricks(x0, x1, y) {
      for (let x = x0; x <= x1; x++) L.obj('brick-block', x, y);
      return L;
    },
    note(x, y) {
      return L.obj('note-block', x, y);
    },
    checkpoint(x, top = 12) {
      return L.obj('checkpoint', x, top - 3, 1, 3);
    },
    goal(x, top = 12) {
      return L.obj('goal', x, top - 8, 2, 8);
    },
    build() {
      const map = JSON.parse(JSON.stringify(base));
      map.width = W;
      map.layers[0] = { ...map.layers[0], width: W, data: back };
      map.layers[1] = { ...map.layers[1], width: W, data: terrain };
      map.layers[2] = { ...map.layers[2], objects };
      map.nextobjectid = objects.length + 1;
      // Aviso visível no Tiled (Mapa > Propriedades do mapa).
      map.properties = [
        {
          name: 'aviso',
          type: 'string',
          value:
            'Fase gerada por scripts/gen-world1.mjs. Rodar o script de novo regrava este arquivo e apaga as edições feitas no Tiled. Ao editar aqui, não rode mais o script ou passe a mudança para ele.',
        },
      ];
      return map;
    },
  };
  return L;
}

const levels = {};

// 1-1 Â· IntroduÃ§Ã£o (200 tiles = 12,5 telas). ChÃ£o largo, Rattatas, blocos ? e a primeira Fruta Oran.
// Buracos de 2 tiles, vencÃ­veis andando.
levels['1-1'] = level(200)
  .ground([0, 67], [70, 117], [120, 199])
  .bushes(11, 6, 26, 48, 76, 104, 132, 160, 186)
  .spawn(3)
  .q(12, 8, 'oran-berry')
  .q(15, 8)
  .bricks(16, 16, 8)
  .q(17, 8)
  .coins(15, 17, 5)
  .enemies('rattata', 12, 24)
  .wall(30, 31, 10)
  .coins(30, 31, 8)
  .enemies('rattata', 12, 38, 42)
  .oneWay(44, 48, 9)
  .pokeball(46, 6)
  .hill(52, 2, 6)
  .coins(55, 60, 8)
  .enemies('rattata', 12, 64)
  .coins(67, 70, 9)
  .bricks(78, 82, 8)
  .q(80, 8)
  .pokeball(86, 8)
  .enemies('rattata', 12, 86, 90)
  .checkpoint(98)
  .wall(104, 105, 11)
  .wall(108, 109, 10)
  .wall(112, 113, 9)
  .coins(112, 113, 7)
  .pokeball(118, 10)
  .hidden(124, 8)
  .enemies('rattata', 12, 126, 130, 134)
  .q(140, 8, 'oran-berry')
  .q(142, 8)
  .hill(146, 3, 8)
  .coins(150, 157, 7)
  .pokeball(153, 5)
  .enemies('rattata', 9, 154)
  .enemies('rattata', 12, 166, 170)
  .oneWay(172, 176, 9)
  .coins(172, 176, 7)
  .pokeball(178, 6)
  .goal(190);

// 1-2 Â· Morros (208 tiles = 13 telas). Ladeiras de 22,5Â° e 45Â°, Shellders, buracos de 3 tiles.
levels['1-2'] = level(208)
  .ground([0, 49], [53, 99], [103, 147], [151, 207])
  .bushes(11, 8, 40, 60, 110, 160, 196)
  .spawn(3)
  .softHill(10, 2, 6)
  .coins(14, 19, 8)
  .enemies('shellder', 10, 16)
  .q(24, 8, 'oran-berry')
  .q(26, 8)
  .enemies('rattata', 12, 32, 36)
  .hill(40, 3, 2)
  .pokeball(43, 5)
  .coins(50, 52, 9)
  .softHill(56, 3, 4)
  .coins(62, 65, 7)
  .enemies('shellder', 9, 63)
  .enemies('rattata', 12, 72)
  .bricks(76, 79, 8)
  .q(77, 8)
  .pokeball(81, 7)
  .enemies('shellder', 12, 84)
  .enemies('rattata', 12, 88)
  .wall(94, 95, 10)
  .wall(96, 97, 9)
  .checkpoint(106)
  .hill(110, 2, 4)
  .softHill(118, 2, 2)
  .enemies('shellder', 12, 128, 131)
  .oneWay(134, 138, 9)
  .pokeball(136, 6)
  .q(142, 8, 'oran-berry')
  .coins(148, 150, 9)
  .hill(154, 4, 4)
  .coins(158, 161, 6)
  .pokeball(159, 4)
  .enemies('rattata', 8, 159)
  .enemies('shellder', 12, 170)
  .enemies('rattata', 12, 174, 178)
  .softHill(180, 2, 3)
  .hidden(184, 6)
  .pokeball(186, 6)
  .goal(198);

// 1-3 Â· Plataformas (208 tiles = 13 telas). MÃ£o Ãºnica sobre buracos, Zubats e a saÃ­da secreta:
// a chave fica no alto, numa plataforma, e a fechadura antes da fita.
levels['1-3'] = level(208)
  .ground([0, 29], [36, 59], [66, 89], [96, 119], [126, 151], [158, 207])
  .bushes(11, 6, 44, 70, 100, 130, 170)
  .spawn(3)
  .q(10, 8, 'oran-berry')
  .coins(14, 17, 8)
  .enemies('rattata', 12, 20, 24)
  .oneWay(30, 35, 9)
  .coins(30, 35, 7)
  .enemies('zubat', 9, 46)
  .oneWay(48, 52, 9)
  .pokeball(50, 6)
  .oneWay(60, 65, 9)
  .enemies('zubat', 8, 62)
  .q(72, 8)
  .oneWay(74, 78, 9)
  .pokeball(76, 6)
  .enemies('shellder', 12, 82)
  .oneWay(90, 95, 9)
  .coins(90, 95, 7)
  .checkpoint(100)
  .enemies('zubat', 9, 108, 114)
  .oneWay(120, 125, 9)
  .oneWay(122, 124, 6)
  .pokeball(123, 3)
  .enemies('rattata', 12, 130, 134)
  // Chave: plataformas em escada atÃ© o alto.
  .oneWay(134, 140, 9)
  .oneWay(139, 145, 6)
  .obj('key', 143, 5)
  .enemies('zubat', 9, 146)
  .oneWay(152, 157, 9)
  .coins(152, 154, 7)
  .pokeball(156, 6)
  .enemies('shellder', 12, 164)
  .enemies('rattata', 12, 168)
  .q(172, 8, 'oran-berry')
  .pokeball(176, 8)
  .obj('keyhole', 184, 10, 1, 2)
  .goal(198);

// 1-4 Â· Canos (216 tiles = 13,5 telas). Bellsprouts nos canos, buracos de 3 a 4 tiles, Zubats.
levels['1-4'] = level(216)
  .ground([0, 39], [43, 79], [83, 119], [124, 163], [167, 215])
  .bushes(11, 6, 50, 92, 130, 176, 200)
  .spawn(3)
  .q(10, 8, 'oran-berry')
  .q(12, 8)
  .pipe(18, 10)
  .pipe(26, 9, true)
  .enemies('rattata', 12, 32, 36)
  .coins(39, 43, 9)
  .pipe(48, 9, true)
  .pokeball(52, 5)
  .oneWay(51, 53, 8)
  .enemies('shellder', 12, 58)
  .pipe(64, 10)
  .pipe(68, 9, true)
  .enemies('zubat', 9, 74)
  .coins(79, 83, 9)
  .bricks(88, 92, 8)
  .q(90, 8, 'oran-berry')
  .pokeball(94, 7)
  .checkpoint(100)
  .pipe(106, 9, true)
  .enemies('rattata', 12, 112, 116)
  .coins(119, 124, 9)
  .pipe(128, 10)
  .pipe(132, 9, true)
  .pipe(136, 10)
  .enemies('zubat', 8, 134)
  .oneWay(142, 146, 9)
  .pokeball(144, 6)
  .enemies('shellder', 12, 150)
  .enemies('rattata', 12, 154)
  .pipe(158, 9, true)
  .coins(163, 167, 9)
  .hidden(172, 8, 'oran-berry')
  .pokeball(172, 11)
  .pipe(178, 9, true)
  .pipe(186, 10)
  .enemies('rattata', 12, 192, 196)
  .q(198, 8)
  .pokeball(200, 7)
  .goal(206);

// 1-5 Â· Tudo junto (240 tiles = 15 telas). Morros, canos, plataformas, buracos de 4 tiles e um Doce Raro.
levels['1-5'] = level(240)
  .ground([0, 35], [40, 71], [76, 103], [108, 139], [144, 179], [184, 239])
  .bushes(11, 6, 48, 82, 114, 150, 190, 220)
  .spawn(3)
  .q(10, 8, 'oran-berry')
  .q(12, 8)
  .q(14, 8)
  .enemies('rattata', 12, 20, 23, 26)
  .hill(28, 2, 2)
  .coins(36, 39, 8)
  .enemies('shellder', 12, 44)
  .pipe(50, 9, true)
  .enemies('zubat', 9, 58)
  .softHill(60, 2, 2)
  .pokeball(65, 6)
  .coins(72, 75, 8)
  .wall(80, 81, 10)
  .wall(84, 85, 9)
  .wall(88, 89, 10)
  .enemies('rattata', 12, 92, 96)
  .q(98, 8, 'rare-candy')
  .oneWay(103, 108, 9)
  .pokeball(105, 6)
  .checkpoint(116)
  .pipe(122, 9, true)
  .pipe(130, 10)
  .enemies('zubat', 9, 126, 134)
  .oneWay(139, 144, 9)
  .coins(139, 144, 7)
  .hill(148, 3, 3)
  .enemies('shellder', 9, 152)
  .bricks(158, 163, 8)
  .q(160, 8, 'oran-berry')
  .pokeball(165, 7)
  .enemies('rattata', 12, 168, 172)
  .pipe(174, 9, true)
  .coins(179, 184, 8)
  .wall(188, 189, 10)
  .wall(190, 191, 9)
  .wall(192, 193, 9)
  .pokeball(192, 5)
  .enemies('zubat', 8, 198)
  .enemies('shellder', 12, 204)
  .enemies('rattata', 12, 210, 214)
  .hidden(218, 8)
  .pokeball(222, 6)
  .oneWay(220, 224, 9)
  .goal(230);

// Castelo do Mundo 1 (F5e · 80 tiles = 5 telas): corredor de 4 telas com inimigos e o
// checkpoint, e a arena do chefe na última tela. Sem fita e sem Moedas Pokébola: a fase
// acaba ao vencer o chefe. A arena fecha atrás do herói (parede na coluna 64); a parede da
// direita é fixa.
levels['castle-1'] = level(80)
  .ground([0, 79])
  .wall(0, 79, 0, 0)
  .spawn(3)
  .q(8, 8, 'oran-berry')
  .enemies('rattata', 12, 14, 18)
  .wall(22, 23, 10)
  .enemies('zubat', 9, 28)
  .oneWay(30, 34, 9)
  .coins(30, 34, 7)
  .enemies('shellder', 12, 38)
  .wall(42, 43, 9)
  .wall(46, 47, 10)
  .enemies('rattata', 12, 50, 53)
  .q(56, 8, 'oran-berry')
  .checkpoint(60)
  .wall(79, 79, 1)
  .obj('boss-arena', 64, 0, 16, 14)
  .obj('snorlax', 73, 10, 2, 2);

for (const [name, L] of Object.entries(levels)) {
  const file = path.join(root, 'public/assets/levels', `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(L.build()));
  console.log('ok', file);
}
