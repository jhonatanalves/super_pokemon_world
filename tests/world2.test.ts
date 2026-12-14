import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { GAME_CONFIG } from '../src/config/game';
import { RULES } from '../src/config/rules';
import worldsJson from '../src/content/worlds.json';
import { newGame, returnFromLevel, testGameAt, type GameState } from '../src/logic/game';
import { resizeHero } from '../src/logic/heroBody';
import { NO_INPUT, stepsFor } from '../src/logic/heroMotion';
import { parseLevel, type Level } from '../src/logic/level';
import { mapScreenX } from '../src/logic/mapWalk';
import { heroHeightFor } from '../src/logic/powerups';
import { newSession } from '../src/logic/session';
import { isWaterAt } from '../src/logic/water';
import { createWorld, type World } from '../src/logic/world';
import { openPaths, parseWorlds } from '../src/logic/worldMap';
import { swimmer } from './helpers/swimmer';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const NAMES = ['2-1', '2-2', '2-3', '2-4', '2-5'] as const;
type Name = (typeof NAMES)[number];

const load = (name: Name) => {
  const url = new URL(`../public/assets/levels/${name}.json`, import.meta.url);
  const level = parseLevel(JSON.parse(readFileSync(url, 'utf-8')), T);
  return { level, ...createWorld(level, CONTENT, newSession()) };
};
const LEVELS = Object.fromEntries(NAMES.map((n) => [n, load(n)])) as Record<
  Name,
  ReturnType<typeof load>
>;
const WORLDS = parseWorlds(worldsJson, Object.keys(ASSETS.levels));

/** Sem inimigos e sem montarias, para o robô só testar o caminho. */
const bare = (w: World): World => ({ ...w, enemies: [], mounts: [] });

const hasWater = (level: Level) => level.terrain.some((row) => row.some((t) => t.kind === 'water'));

describe('Mundo 2 · Costa Celeste (F6b)', () => {
  it('F6-A1 (fases): as 5 fases estão ligadas no worlds.json, em ordem', () => {
    for (const n of NAMES) {
      const node = WORLDS.nodes.get(n);
      expect(node?.world).toBe(2);
      expect(node?.level).toBe(`level-${n}`);
      expect(ASSETS.levels[`level-${n}`]).toBe(`assets/levels/${n}.json`);
    }
    // Vencer o castelo do Mundo 1 e depois cada fase pela saída normal chega ao castelo 2.
    let state: GameState = { ...newGame(WORLDS), cleared: ['w1-castle:normal'] };
    for (const n of NAMES) {
      state = { ...state, node: n };
      state = returnFromLevel(WORLDS, state, {
        kind: 'clear',
        exit: 'normal',
        session: state.session,
      }).state;
    }
    const open = openPaths(WORLDS, state.cleared);
    expect(open).toContain('castle>w2');
    expect(open).toContain('2-5>castle');
    expect(WORLDS.nodes.get('w2-castle')?.world).toBe(2);
  });

  it('jogo de teste do título ("TESTE F6B"): Mundo 1 vencido, herói no início do Mundo 2', () => {
    const state = testGameAt(WORLDS, 2, 'w2-start');
    expect(state.node).toBe('w2-start');
    expect(state.cleared).toContain('w1-castle:normal');
    expect(state.cleared).toContain('1-3:secret');
    expect(state.cleared.some((c) => c.startsWith('2-'))).toBe(false);
    const open = openPaths(WORLDS, state.cleared);
    expect(open).toContain('castle>w2');
    expect(open).toContain('w2>2-1');
    expect(open).not.toContain('2-1>2-2');
  });

  it('a saída secreta da 2-3 abre o atalho para o castelo 2', () => {
    const state = { ...newGame(WORLDS), node: '2-3' };
    const back = returnFromLevel(WORLDS, state, {
      kind: 'clear',
      exit: 'secret',
      session: state.session,
    });
    expect(back.opened).toEqual(['2-3>castle']);
  });

  it('o mapa do Mundo 2 fica na segunda tela', () => {
    for (const n of ['w2-start', ...NAMES, 'w2-castle']) {
      const node = WORLDS.nodes.get(n)!;
      expect(mapScreenX({ x: (node.x + 0.5) * 16, y: 0 }, GAME_CONFIG.width)).toBe(
        GAME_CONFIG.width,
      );
    }
    const castle1 = WORLDS.nodes.get('w1-castle')!;
    expect(mapScreenX({ x: (castle1.x + 0.5) * 16, y: 0 }, GAME_CONFIG.width)).toBe(0);
  });

  describe.each(NAMES)('fase %s', (name) => {
    const { level, world, errors } = LEVELS[name];

    it('carrega sem erros, com 12 a 15 telas de largura e água', () => {
      expect(errors).toEqual([]);
      const screens = level.width / GAME_CONFIG.width;
      expect(screens).toBeGreaterThanOrEqual(12);
      expect(screens).toBeLessThanOrEqual(15);
      expect(level.height).toBe((name === '2-3' ? 2 : 1) * GAME_CONFIG.height);
      expect(hasWater(level)).toBe(true);
    });

    it('F6-A2: tem exatamente 5 Moedas Pokébola', () => {
      expect(world.pokeballsTotal).toBe(RULES.pokeballsPerLevel);
    });

    it('tem a fita no fim, checkpoint, Magikarps e Fruta Oran', () => {
      expect(world.goal).not.toBeNull();
      expect(world.goal!.x).toBeGreaterThan(level.width - GAME_CONFIG.width);
      expect(world.checkpoint).not.toBeNull();
      expect(world.enemies.some((e) => e.behavior === 'leaper')).toBe(true);
      expect(world.blocks.some((b) => b.content === 'grow')).toBe(true);
    });

    it('cada Magikarp nasce na água', () => {
      for (const e of world.enemies.filter((f) => f.behavior === 'leaper')) {
        expect(isWaterAt(level, e.x + e.width / 2, e.y + e.height / 2)).toBe(true);
      }
    });

    it('tem a saída secreta (chave e fechadura) só na 2-3', () => {
      expect(world.key !== null).toBe(name === '2-3');
      expect(world.keyhole !== null).toBe(name === '2-3');
    });

    it.each([
      ['pequeno', 'small'],
      ['grande', 'big'],
    ] as const)('o herói %s chega à fita pela saída normal', (_, form) => {
      const start = { ...bare(world), key: null, power: { form, starSteps: 0 } };
      const sim = new WorldSim({ ...start, hero: resizeHero(start.hero, heroHeightFor(form)) });
      const robot = swimmer(level);
      for (let i = 0; i < stepsFor(120) && !sim.world.clear; i++) {
        sim.step({ ...NO_INPUT, right: true, jump: robot(sim.world.hero) });
        expect(sim.world.hero.motion.state).not.toBe('dead');
      }
      expect(sim.eventsOf('level-complete')).toMatchObject([{ exit: 'normal' }]);
    });
  });

  it('mecânica ensinada antes do risco: na 2-1, a primeira água é rasa e sem inimigos', () => {
    const { level, world } = LEVELS['2-1'];
    const firstWater = level.terrain[9].findIndex((t) => t.kind === 'water');
    const end = level.terrain[9].findIndex((t, c) => c > firstWater && t.kind !== 'water');
    expect(level.terrain[11][firstWater].kind).toBe('solid');
    const fish = world.enemies.filter((e) => e.behavior === 'leaper');
    expect(fish.every((e) => e.x > end * T)).toBe(true);
  });

  it('montarias: Lapras na 2-1 e na 2-5, Rapidash na 2-4 e na 2-5', () => {
    const kinds = (n: Name) => LEVELS[n].world.mounts.map((m) => m.kind).sort();
    expect(kinds('2-1')).toEqual(['water']);
    expect(kinds('2-4')).toEqual(['land']);
    expect(kinds('2-5')).toEqual(['land', 'water']);
  });

  it('a 2-3 tem correnteza nos dois sentidos', () => {
    const currents = new Set(
      LEVELS['2-3'].level.terrain.flat().map((t) => (t.kind === 'water' ? t.current : 0)),
    );
    expect(currents.has(1) && currents.has(-1)).toBe(true);
  });

  it('2-3: segurando X, o herói pega a chave no fundo e a leva até a fechadura', () => {
    const { world } = LEVELS['2-3'];
    const key = world.key!;
    const sim = new WorldSim(bare(world));
    const HOLD = { ...NO_INPUT, run: true };
    sim.placeHero(key.x - 8, key.y);
    expect(sim.until(HOLD, (w) => w.carry?.kind === 'key', stepsFor(2))).toBe(true);
    // Sai da água pela praia do fim, nadando e pulando, sem soltar o X.
    const keyhole = world.keyhole!;
    sim.placeHero(keyhole.x - 6 * T, keyhole.y + keyhole.height - 2 * T);
    const robot = swimmer(LEVELS['2-3'].level);
    for (let i = 0; i < stepsFor(20) && !sim.world.clear; i++) {
      sim.step({ ...HOLD, right: true, jump: robot(sim.world.hero) });
    }
    expect(sim.eventsOf('level-complete')).toMatchObject([{ exit: 'secret' }]);
  });
});
