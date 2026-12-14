// Construtor das fases geradas por script (Mundo 2 em diante): tileset da test-f4 com a
// correnteza e um montador encadeado de terreno e objetos no formato do Tiled.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(
  fs.readFileSync(path.join(root, 'public/assets/levels/test-f4.json'), 'utf-8'),
);
export const T = 16;
// Tiles (id no tileset; gid = id + 1)
const SOLID = 0,
  ONEWAY = 1,
  WATER = 13,
  CURRENT_RIGHT = 14,
  CURRENT_LEFT = 15;
const BUSH = 8;

/** Tileset da test-f4 com os tiles de correnteza (F6a). */
export function tileset() {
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
export function level(W, H, script) {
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
          value: `Fase gerada por scripts/${script}. Rodar o script de novo regrava este arquivo e apaga as edições feitas no Tiled. Ao editar aqui, não rode mais o script ou passe a mudança para ele.`,
        },
      ];
      return map;
    },
  };
  return L;
}

/** Grava cada fase em public/assets/levels/<nome>.json. */
export function writeLevels(levels) {
  for (const [name, L] of Object.entries(levels)) {
    const file = path.join(root, 'public/assets/levels', `${name}.json`);
    fs.writeFileSync(file, JSON.stringify(L.build()));
    console.log('ok', file);
  }
}
