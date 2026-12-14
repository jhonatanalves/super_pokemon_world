import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { GAME_CONFIG } from '../src/config/game';
import { RULES } from '../src/config/rules';
import worldsJson from '../src/content/worlds.json';
import { inDarkness } from '../src/logic/darkness';
import { newGame, returnFromLevel, testGameAt, type GameState } from '../src/logic/game';
import { resizeHero } from '../src/logic/heroBody';
import { NO_INPUT, stepsFor } from '../src/logic/heroMotion';
import { parseLevel } from '../src/logic/level';
import { mapScreenX } from '../src/logic/mapWalk';
import { heroHeightFor } from '../src/logic/powerups';
import { newSession } from '../src/logic/session';
import { isWaterAt } from '../src/logic/water';
import { createWorld, type World } from '../src/logic/world';
import { openPaths, parseWorlds } from '../src/logic/worldMap';
import { swimmer } from './helpers/swimmer';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const NAMES = ['3-1', '3-2', '3-3', '3-4', '3-5'] as const;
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

describe('Mundo 3 · Caverna de Pedra (F6e)', () => {
  it('F6-A1 (fases): as 5 fases estão ligadas no worlds.json, em ordem até o castelo 3', () => {
    for (const n of NAMES) {
      const node = WORLDS.nodes.get(n);
      expect(node?.world).toBe(3);
      expect(node?.level).toBe(`level-${n}`);
      expect(ASSETS.levels[`level-${n}`]).toBe(`assets/levels/${n}.json`);
    }
    expect(WORLDS.nodes.get('w3-start')?.kind).toBe('start');
    let state: GameState = testGameAt(WORLDS, 3, 'w3-start');
    for (const n of NAMES) {
      state = { ...state, node: n };
      state = returnFromLevel(WORLDS, state, {
        kind: 'clear',
        exit: 'normal',
        session: state.session,
      }).state;
    }
    const open = openPaths(WORLDS, state.cleared);
    expect(open).toContain('castle2>w3');
    expect(open).toContain('3-5>castle');
    expect(WORLDS.nodes.get('w3-castle')?.world).toBe(3);
  });

  it('jogo de teste do título: Mundos 1 e 2 vencidos, herói no início do Mundo 3', () => {
    const state = testGameAt(WORLDS, 3, 'w3-start');
    expect(state.node).toBe('w3-start');
    expect(state.cleared).toContain('w2-castle:normal');
    expect(state.cleared.some((c) => c.startsWith('3-'))).toBe(false);
    const open = openPaths(WORLDS, state.cleared);
    expect(open).toContain('w3>3-1');
    expect(open).not.toContain('3-1>3-2');
  });

  it('a saída secreta da 3-3 abre o atalho para o castelo 3', () => {
    const state = { ...newGame(WORLDS), node: '3-3' };
    const back = returnFromLevel(WORLDS, state, {
      kind: 'clear',
      exit: 'secret',
      session: state.session,
    });
    expect(back.opened).toEqual(['3-3>castle']);
  });

  it('o mapa do Mundo 3 fica na terceira tela', () => {
    for (const n of ['w3-start', ...NAMES, 'w3-castle']) {
      const node = WORLDS.nodes.get(n)!;
      expect(mapScreenX({ x: (node.x + 0.5) * 16, y: 0 }, GAME_CONFIG.width)).toBe(
        2 * GAME_CONFIG.width,
      );
    }
  });

  describe.each(NAMES)('fase %s', (name) => {
    const { level, world, errors } = LEVELS[name];

    it('carrega sem erros, com 12 a 15 telas de largura e 1 de altura', () => {
      expect(errors).toEqual([]);
      const screens = level.width / GAME_CONFIG.width;
      expect(screens).toBeGreaterThanOrEqual(12);
      expect(screens).toBeLessThanOrEqual(15);
      expect(level.height).toBe(GAME_CONFIG.height);
    });

    it('F6-A2: tem exatamente 5 Moedas Pokébola', () => {
      expect(world.pokeballsTotal).toBe(RULES.pokeballsPerLevel);
    });

    it('tem a fita no fim, checkpoint, Geodudes e Fruta Oran', () => {
      expect(world.goal).not.toBeNull();
      expect(world.goal!.x).toBeGreaterThan(level.width - GAME_CONFIG.width);
      expect(world.checkpoint).not.toBeNull();
      expect(world.enemies.filter((e) => e.behavior === 'dropper').length).toBeGreaterThan(1);
      expect(world.blocks.some((b) => b.content === 'grow')).toBe(true);
    });

    it('tem escuridão, com lâmpadas no checkpoint e na fita', () => {
      const d = world.darkness;
      expect(d.regions.length).toBeGreaterThan(0);
      const lit = (x: number) => d.lamps.some((p) => Math.abs(p.x - x) < 6 * T);
      expect(lit(world.checkpoint!.box.x)).toBe(true);
      expect(lit(world.goal!.x)).toBe(true);
    });

    it('cada Magikarp nasce na água', () => {
      for (const e of world.enemies.filter((f) => f.behavior === 'leaper')) {
        expect(isWaterAt(level, e.x + e.width / 2, e.y + e.height / 2)).toBe(true);
      }
    });

    it('tem a saída secreta (chave e fechadura) só na 3-3', () => {
      expect(world.key !== null).toBe(name === '3-3');
      expect(world.keyhole !== null).toBe(name === '3-3');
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

  it('mecânica ensinada antes do risco: a 3-1 começa clara, com Geodudes no claro', () => {
    const { level, world } = LEVELS['3-1'];
    const d = world.darkness;
    expect(inDarkness(d, level.spawn.x, level.spawn.y - 8)).toBe(false);
    const rocks = world.enemies.filter((e) => e.behavior === 'dropper');
    const lit = rocks.filter((e) => !inDarkness(d, e.x + e.width / 2, e.y + e.height / 2));
    expect(lit.length).toBeGreaterThanOrEqual(2);
    // Os primeiros Geodudes vêm antes da escuridão.
    const firstDark = Math.min(...d.regions.map((r) => r.x));
    expect(Math.min(...rocks.map((e) => e.x))).toBeLessThan(firstDark);
  });

  it('a Pedra do Trovão aparece na 3-2 e na 3-5; o Doce Raro na 3-5', () => {
    const has = (n: Name, power: string) => LEVELS[n].world.blocks.some((b) => b.content === power);
    expect(has('3-2', 'electric')).toBe(true);
    expect(has('3-5', 'electric')).toBe(true);
    expect(has('3-5', 'star')).toBe(true);
  });

  it('o Lapras está na 3-4 e na 3-5', () => {
    expect(LEVELS['3-4'].world.mounts.map((m) => m.kind)).toEqual(['water']);
    expect(LEVELS['3-5'].world.mounts.map((m) => m.kind)).toEqual(['water']);
  });

  it('3-3: segurando X, o herói pega a chave na galeria e a leva até a fechadura', () => {
    const { world, level } = LEVELS['3-3'];
    const key = world.key!;
    // A chave fica no alto, fora do caminho e no escuro.
    expect(key.y).toBeLessThan(6 * T);
    expect(inDarkness(world.darkness, key.x, key.y)).toBe(true);
    const sim = new WorldSim(bare(world));
    const HOLD = { ...NO_INPUT, run: true };
    sim.placeHero(key.x - 8, key.y);
    expect(sim.until(HOLD, (w) => w.carry?.kind === 'key', stepsFor(2))).toBe(true);
    const keyhole = world.keyhole!;
    sim.placeHero(keyhole.x - 6 * T, keyhole.y + keyhole.height - 2 * T);
    const robot = swimmer(level);
    for (let i = 0; i < stepsFor(20) && !sim.world.clear; i++) {
      sim.step({ ...HOLD, right: true, jump: robot(sim.world.hero) });
    }
    expect(sim.eventsOf('level-complete')).toMatchObject([{ exit: 'secret' }]);
  });
});
