import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { DARKNESS } from '../src/config/darkness';
import { ENEMIES } from '../src/config/enemies';
import { GAME_CONFIG } from '../src/config/game';
import type { DropperEnemy } from '../src/entities/enemies/DropperEnemy';
import {
  darknessAt,
  darknessRects,
  dropperRevealed,
  inDarkness,
  lightsFor,
  parseDarkness,
  type Darkness,
} from '../src/logic/darkness';
import { NO_INPUT, stepsFor } from '../src/logic/heroMotion';
import { parseLevel, type LevelObject } from '../src/logic/level';
import { newSession } from '../src/logic/session';
import { createWorld } from '../src/logic/world';
import { swimmer } from './helpers/swimmer';
import { CONTENT, makeWorld, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const obj = (type: string, x: number, y: number, width: number, height: number): LevelObject => ({
  type,
  x,
  y,
  width,
  height,
  properties: new Map(),
});

/** Região escura de 0 a 400 px, sem lâmpadas. */
const CAVE: Darkness = { regions: [{ x: 0, y: 0, width: 400, height: 224 }], lamps: [] };
const heroAt = (x: number, y: number) => ({ x: x - 8, y: y - 8, width: 16, height: 16 });

describe('escuridão (F6d): regra', () => {
  it('lê regiões e lâmpadas; região sem tamanho é erro', () => {
    const d = parseDarkness([obj('darkness', 32, 0, 64, 48), obj('lamp', 48, 16, 16, 16)]);
    expect(d.regions).toEqual([{ x: 32, y: 0, width: 64, height: 48 }]);
    expect(d.lamps).toEqual([{ x: 56, y: 24 }]);
    expect(inDarkness(d, 40, 10)).toBe(true);
    expect(inDarkness(d, 10, 10)).toBe(false);
    expect(() => parseDarkness([obj('darkness', 0, 0, 0, 16)])).toThrow(/largura e altura/);
  });

  it('a área escura mostra só o entorno do herói', () => {
    const lights = lightsFor(CAVE, heroAt(200, 100), 'small', []);
    const r = DARKNESS.heroRadius;
    expect(darknessAt(CAVE, lights, 200, 100)).toBe(0);
    expect(darknessAt(CAVE, lights, 200 + r - DARKNESS.edge - 1, 100)).toBe(0);
    // Na borda, um degrau intermediário.
    const edge = darknessAt(CAVE, lights, 200 + r - DARKNESS.edge / 2, 100);
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(1);
    expect(darknessAt(CAVE, lights, 200 + r + 1, 100)).toBe(1);
    expect(darknessAt(CAVE, lights, 20, 20)).toBe(1);
    // Fora da região, nada escurece.
    expect(darknessAt(CAVE, lights, 500, 100)).toBe(0);
  });

  it('forma elétrica ilumina mais; faíscas e lâmpadas também iluminam', () => {
    const at = DARKNESS.heroRadius + 8;
    const small = lightsFor(CAVE, heroAt(200, 100), 'small', []);
    const electric = lightsFor(CAVE, heroAt(200, 100), 'electric', []);
    expect(darknessAt(CAVE, small, 200 + at, 100)).toBe(1);
    expect(darknessAt(CAVE, electric, 200 + at, 100)).toBe(0);
    const spark = { x: 296, y: 96, width: 8, height: 8 };
    expect(darknessAt(CAVE, lightsFor(CAVE, heroAt(200, 100), 'small', [spark]), 300, 100)).toBe(0);
    const lamp: Darkness = { ...CAVE, lamps: [{ x: 50, y: 50 }] };
    expect(darknessAt(lamp, lightsFor(lamp, heroAt(200, 100), 'small', []), 50, 50)).toBe(0);
  });

  it('máscara da tela: o centro do herói fica de fora e o resto é preto', () => {
    const lights = lightsFor(CAVE, heroAt(128, 112), 'small', []);
    const rects = darknessRects(CAVE, lights, { x: 0, y: 0, width: 256, height: 224 });
    const covers = (x: number, y: number) =>
      rects.find((r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height);
    expect(covers(128, 112)).toBeUndefined();
    expect(covers(10, 10)?.alpha).toBe(1);
    // Fora da região (x >= 400), nada.
    expect(darknessRects(CAVE, lights, { x: 400, y: 0, width: 256, height: 224 })).toEqual([]);
    // Sem regiões, nada.
    expect(
      darknessRects({ regions: [], lamps: [] }, lights, { x: 0, y: 0, width: 256, height: 224 }),
    ).toEqual([]);
  });

  it('o Geodude aparece um pouco além da luz, e não longe dela', () => {
    const lights = lightsFor(CAVE, heroAt(200, 150), 'small', []);
    const r = DARKNESS.heroRadius;
    const box = (x: number) => ({ x, y: 142, width: 24, height: 24 });
    // Borda da caixa a r + reveal - 1 do herói: aparece. A r + reveal + 1: não.
    expect(dropperRevealed(CAVE, lights, box(200 + r + DARKNESS.dropperReveal - 1))).toBe(true);
    expect(dropperRevealed(CAVE, lights, box(200 + r + DARKNESS.dropperReveal + 1))).toBe(false);
    // Fora do escuro, sempre.
    expect(dropperRevealed(CAVE, lights, box(500))).toBe(true);
  });

  it('a escuridão não muda o jogo: o mesmo passo com e sem ela', () => {
    const lines = ['................', '.S..............', '################'];
    const plain = new WorldSim(makeWorld(lines));
    const dark = new WorldSim(makeWorld(lines, [obj('darkness', 0, 0, 256, 48)]));
    expect(dark.world.darkness.regions.length).toBe(1);
    for (let i = 0; i < 60; i++) {
      plain.step({ ...NO_INPUT, right: true, jump: i < 20 });
      dark.step({ ...NO_INPUT, right: true, jump: i < 20 });
    }
    expect(dark.world.hero).toEqual(plain.world.hero);
  });
});

describe('Geodude (Mundo 3): cai no tempo certo', () => {
  // Teto na linha 0, chão na 6; o Geodude pendurado na coluna 8.
  const lines = [
    '################',
    '................',
    '................',
    '................',
    '................',
    'S...............',
    '################',
  ];
  const c = ENEMIES.dropper;
  const geodude = obj('geodude', 8 * T, 2 * T, T, T);

  it('parado enquanto o herói está longe; cai no passo em que ele entra no gatilho', () => {
    const sim = new WorldSim(makeWorld(lines, [geodude]));
    const rock = () => sim.world.enemies[0] as DropperEnemy;
    const rockCenter = rock().x + rock().width / 2;
    // Herói longe (bem fora do gatilho).
    sim.placeHero(rockCenter - c.trigger - 40, 5 * T);
    sim.hold(NO_INPUT, stepsFor(1));
    expect(rock().state).toBe('wait');
    // Herói logo fora do gatilho: ainda espera.
    sim.placeHero(rockCenter - c.trigger - 8 - 1, 5 * T);
    sim.step(NO_INPUT);
    expect(rock().state).toBe('wait');
    // Dentro do gatilho: cai no mesmo passo.
    sim.placeHero(rockCenter - c.trigger + 8 + 1, 5 * T);
    sim.step(NO_INPUT);
    expect(rock().state).toBe('fall');
  });

  it('chega ao chão, espera groundTime e volta à altura de onde caiu', () => {
    const sim = new WorldSim(makeWorld(lines, [geodude]));
    const rock = () => sim.world.enemies[0] as DropperEnemy;
    const home = rock().y;
    sim.placeHero(rock().x + 40, 5 * T);
    expect(sim.until(NO_INPUT, () => rock().state === 'land', stepsFor(1))).toBe(true);
    expect(rock().y + rock().height).toBe(6 * T);
    const landed = sim.world.steps;
    sim.placeHero(-100, 5 * T);
    expect(sim.until(NO_INPUT, () => rock().state === 'rise', stepsFor(2))).toBe(true);
    expect(sim.world.steps - landed).toBe(stepsFor(c.groundTime) + 1);
    expect(sim.until(NO_INPUT, () => rock().state === 'wait', stepsFor(5))).toBe(true);
    expect(rock().y).toBe(home);
  });
});

describe('fase de teste da F6d (caverna)', () => {
  const url = new URL('../public/assets/levels/test-f6d.json', import.meta.url);
  const level = parseLevel(JSON.parse(readFileSync(url, 'utf-8')), T);
  const { world, errors } = createWorld(level, CONTENT, newSession());

  it('carrega sem erros, está no ASSETS e tem 5 Moedas Pokébola', () => {
    expect(errors).toEqual([]);
    expect(ASSETS.levels[ASSETS.caveTestLevel]).toBe('assets/levels/test-f6d.json');
    expect(world.pokeballsTotal).toBe(5);
    expect(world.goal).not.toBeNull();
  });

  it('começa clara e escurece depois; tem lâmpadas, checkpoint e Pedra do Trovão', () => {
    const d = world.darkness;
    expect(inDarkness(d, level.spawn.x, level.spawn.y - 8)).toBe(false);
    expect(d.regions.length).toBe(1);
    expect(d.lamps.length).toBeGreaterThanOrEqual(3);
    expect(inDarkness(d, world.checkpoint!.box.x, world.checkpoint!.box.y)).toBe(true);
    expect(world.blocks.some((b) => b.content === 'electric')).toBe(true);
  });

  it('os Geodudes ficam pendurados no teto, no claro e no escuro', () => {
    const rocks = world.enemies.filter((e) => e.behavior === 'dropper');
    expect(rocks.length).toBeGreaterThanOrEqual(4);
    const lit = rocks.filter((e) => !inDarkness(world.darkness, e.x + e.width / 2, e.y));
    expect(lit.length).toBeGreaterThanOrEqual(2);
    for (const e of rocks) expect(e.y).toBeLessThan(4 * T);
  });

  it('o herói (sem inimigos) atravessa e chega à fita, pequeno e grande', () => {
    for (const form of ['small', 'big'] as const) {
      const built = createWorld(level, CONTENT, { ...newSession(), form });
      const sim = new WorldSim({ ...built.world, enemies: [] });
      const robot = swimmer(level);
      for (let i = 0; i < stepsFor(60) && !sim.world.clear; i++) {
        sim.step({ ...NO_INPUT, right: true, jump: robot(sim.world.hero) });
        expect(sim.world.hero.motion.state).not.toBe('dead');
      }
      expect(sim.eventsOf('level-complete').length).toBe(1);
    }
  });
});
