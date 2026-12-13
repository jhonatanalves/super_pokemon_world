import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { GAME_CONFIG } from '../src/config/game';
import { RULES } from '../src/config/rules';
import worldsJson from '../src/content/worlds.json';
import { resizeHero, type HeroBody } from '../src/logic/heroBody';
import { NO_INPUT, stepsFor } from '../src/logic/heroMotion';
import { parseLevel, tileAt, type Level } from '../src/logic/level';
import { heroHeightFor } from '../src/logic/powerups';
import { newSession } from '../src/logic/session';
import { createWorld, type World } from '../src/logic/world';
import { parseWorlds } from '../src/logic/worldMap';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const NAMES = ['1-1', '1-2', '1-3', '1-4', '1-5'] as const;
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

/** Sem inimigos, para os robôs só testarem o caminho. */
const noEnemies = (w: World): World => ({ ...w, enemies: [] });

/**
 * Robô que corre para a direita e pula, com o botão segurado até o alto, na beira de um buraco
 * e diante de uma parede, como um jogador. O robô cego das fases de teste (pula sem parar)
 * cai em buracos de 3 tiles quando chega neles no meio de um pulo baixo.
 */
function edgeJumper(level: Level, alsoJumpWhen: (h: HeroBody) => boolean = () => false) {
  let jump = false;
  return (h: HeroBody): boolean => {
    const ahead = Math.floor((h.x + GAME_CONFIG.heroWidth + 6) / T);
    const feet = Math.floor((h.y + h.height) / T);
    const free = (row: number) => row >= level.rows || tileAt(level, ahead, row).kind === 'empty';
    const gap = free(feet) && free(feet + 1) && free(feet + 2);
    const wants = gap || h.contacts.wallRight || alsoJumpWhen(h);
    jump = h.contacts.ground ? !jump && wants : jump && h.motion.vy < 0;
    return jump;
  };
}

describe('Mundo 1 (F5d)', () => {
  it('F5-A7: as 5 fases e o castelo estão ligados no worlds.json', () => {
    const worlds = parseWorlds(worldsJson, Object.keys(ASSETS.levels));
    expect(worlds).toBeTruthy();
    for (const n of NAMES) {
      expect(worldsJson.nodes[n].level).toBe(`level-${n}`);
      expect(ASSETS.levels[`level-${n}`]).toBe(`assets/levels/${n}.json`);
    }
    expect(worldsJson.nodes['w1-castle'].world).toBe(1);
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

    it('F5-A8: tem exatamente 5 Moedas Pokébola', () => {
      expect(RULES.pokeballsPerLevel).toBe(5);
      expect(world.pokeballsTotal).toBe(RULES.pokeballsPerLevel);
    });

    it('tem a fita no fim, um checkpoint, inimigos e Fruta Oran, sem montaria (Mundo 2)', () => {
      expect(world.goal).not.toBeNull();
      expect(world.goal!.x).toBeGreaterThan(level.width - GAME_CONFIG.width);
      expect(world.checkpoint).not.toBeNull();
      expect(world.enemies.length).toBeGreaterThan(5);
      expect(world.blocks.some((b) => b.content === 'grow')).toBe(true);
      expect(world.mounts).toEqual([]);
    });

    it('tem a saída secreta (chave e fechadura) só na 1-3', () => {
      const secret = name === '1-3';
      expect(world.key !== null).toBe(secret);
      expect(world.keyhole !== null).toBe(secret);
    });

    it.each([
      ['pequeno', 'small'],
      ['grande', 'big'],
    ] as const)('o herói %s chega à fita pela saída normal', (_, form) => {
      // Sem a chave, a fechadura não acaba a fase no caminho.
      const start = { ...noEnemies(world), key: null, power: { form, starSteps: 0 } };
      const sim = new WorldSim({ ...start, hero: resizeHero(start.hero, heroHeightFor(form)) });
      const robot = edgeJumper(level);
      for (let i = 0; i < stepsFor(60) && !sim.world.clear; i++) {
        sim.step({ ...NO_INPUT, right: true, run: true, jump: robot(sim.world.hero) });
        expect(sim.world.hero.motion.state).not.toBe('dead');
      }
      expect(sim.eventsOf('level-complete')).toMatchObject([{ exit: 'normal' }]);
    });
  });

  it('1-3: segurando X, o herói sobe pelas plataformas, pega a chave e a leva à fechadura', () => {
    const { level, world } = LEVELS['1-3'];
    const sim = new WorldSim(noEnemies(world));
    const keyX = world.key!.x;
    // Perto da chave, pula sempre, para subir a escada de plataformas at� ela.
    const robot = edgeJumper(level, (h) => h.x > keyX - 8 * T && h.x < keyX);
    for (let i = 0; i < stepsFor(60) && !sim.world.clear; i++) {
      const h = sim.world.hero;
      // Perto da chave, pula sempre, para subir a escada de plataformas até ela.
      const climbing = h.x > keyX - 8 * T && h.x < keyX && h.contacts.ground;
      const jump = robot(h) || climbing;
      sim.step({ ...NO_INPUT, right: true, run: true, jump });
      expect(sim.world.hero.motion.state).not.toBe('dead');
    }
    expect(sim.eventsOf('level-complete')).toMatchObject([{ exit: 'secret' }]);
  });
});
