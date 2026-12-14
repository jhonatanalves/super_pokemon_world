import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { BOSSES } from '../src/config/bosses';
import { GAME_CONFIG } from '../src/config/game';
import { FIXED_DT } from '../src/config/physics';
import worldsJson from '../src/content/worlds.json';
import { blockedByBoss, bossContacts } from '../src/logic/bossFight';
import {
  canStompSerpent,
  exposedY,
  hitSerpent,
  serpentPhase,
  serpentSpotX,
  stepSerpentBoss,
  underY,
  type SerpentBoss,
  type SerpentMode,
} from '../src/entities/bosses/SerpentBoss';
import { enterLevel, newGame, returnFromLevel, testGameAtCheckpoint } from '../src/logic/game';
import { NO_INPUT, stepsFor } from '../src/logic/heroMotion';
import { parseLevel } from '../src/logic/level';
import { newSession } from '../src/logic/session';
import { isWaterAt } from '../src/logic/water';
import { createWorld } from '../src/logic/world';
import { parseWorlds } from '../src/logic/worldMap';
import { swimmer } from './helpers/swimmer';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const url = new URL('../public/assets/levels/castle-2.json', import.meta.url);
const level = parseLevel(JSON.parse(readFileSync(url, 'utf-8')), T);
const built = createWorld(level, CONTENT, newSession());
const castle = built.world;
const arena = castle.arena!;
const start = castle.boss as SerpentBoss;
const awake = (b: SerpentBoss = start): SerpentBoss => ({ ...b, active: true });
const box = (x: number, y: number, width = 16, height = 16) => ({ x, y, width, height });

/** Herói parado no chão à esquerda da piscina, ou à direita. */
const LEFT_X = start.pool.x - 3 * T;
const RIGHT_X = start.pool.x + start.pool.width + 3 * T;

function run(
  first: SerpentBoss,
  heroX: number,
  done: (b: SerpentBoss) => boolean,
  max = 20,
): { boss: SerpentBoss; modes: SerpentMode[]; waves: { dir: number }[] } {
  let boss = first;
  const modes: SerpentMode[] = [boss.mode];
  const waves: { dir: number }[] = [];
  for (let i = 0; i < stepsFor(max) && !done(boss); i++) {
    const step = stepSerpentBoss(boss, heroX, FIXED_DT);
    boss = step.boss;
    waves.push(...step.waves);
    if (modes[modes.length - 1] !== boss.mode) modes.push(boss.mode);
  }
  return { boss, modes, waves };
}

describe('chefe serpente (F6c)', () => {
  describe('acertos', () => {
    it('F6-A4: morre no 3º acerto, nem antes nem depois', () => {
      let b = awake();
      for (let i = 1; i <= BOSSES.hits; i++) {
        b = hitSerpent({ ...b, mode: 'exposed' });
        expect(b.mode).toBe(i < BOSSES.hits ? 'hurt' : 'defeated');
      }
      expect(b.hits).toBe(BOSSES.hits);
      expect(canStompSerpent(b)).toBe(false);
    });

    it('F6-A5: as 3 fases de ataque são alcançadas em ordem', () => {
      let b = awake();
      const phases = [serpentPhase(b)];
      for (let i = 1; i < BOSSES.hits; i++) {
        b = hitSerpent({ ...b, mode: 'exposed' });
        phases.push(serpentPhase(b));
      }
      expect(phases).toEqual([1, 2, 3]);
    });

    it('só o pisão na cabeça exposta conta; submerso ou subindo, não', () => {
      const up = run(awake(), LEFT_X, (b) => b.mode === 'exposed').boss;
      const fall = (b: SerpentBoss) => box(b.x + 4, b.y - 14);
      expect(bossContacts(up, [], fall(up), 200, false)).toMatchObject({ stomped: true });
      const rising = run(awake(), LEFT_X, (b) => b.mode === 'rise').boss;
      expect(bossContacts(rising, [], fall(rising), 200, false)).toMatchObject({
        stomped: false,
        hurt: true,
      });
      // Submerso: nada acontece, nem com o herói nadando em cima dele.
      const under = awake();
      expect(bossContacts(under, [], box(under.x, under.y), 200, false)).toMatchObject({
        stomped: false,
        hurt: false,
      });
    });

    it('de lado, exposto, machuca; depois de um acerto não machuca', () => {
      const up = run(awake(), LEFT_X, (b) => b.mode === 'exposed').boss;
      expect(bossContacts(up, [], box(up.x - 8, up.y + 8), 0, false).hurt).toBe(true);
      const hurt = hitSerpent(up);
      expect(bossContacts(hurt, [], box(hurt.x - 8, hurt.y + 8), 0, false).hurt).toBe(false);
    });

    it('faíscas passam por cima dele submerso e batem nele fora d’água', () => {
      const spark = (b: SerpentBoss) => [box(b.x + 4, b.y + 4, 4, 4)];
      expect(blockedByBoss(awake(), spark(awake()))).toHaveLength(1);
      const up = run(awake(), LEFT_X, (b) => b.mode === 'exposed').boss;
      expect(blockedByBoss(up, spark(up))).toHaveLength(0);
    });
  });

  describe('fases de ataque', () => {
    it('fase 1: sobe, fica exposto, mergulha e alterna as bordas, sem soltar nada', () => {
      const r = run(awake(), LEFT_X, () => false, 12);
      expect(r.modes.slice(0, 5)).toEqual(['under', 'rise', 'exposed', 'dive', 'under']);
      expect(r.waves).toEqual([]);
      const spots: number[] = [];
      let b = awake();
      for (let i = 0; i < 3; i++) {
        b = run(b, LEFT_X, (x) => x.mode === 'exposed').boss;
        spots.push(b.spot);
        expect(b.y).toBe(exposedY(b));
        expect(b.x).toBe(serpentSpotX(b, b.spot));
        b = run(b, LEFT_X, (x) => x.mode === 'under').boss;
      }
      expect(spots).toEqual([0, 1, 0]);
    });

    it('fase 2: ao subir, cospe um jato na direção do herói', () => {
      const phase2 = { ...awake(), hits: 1 };
      const left = run(phase2, LEFT_X, (b) => b.mode === 'exposed');
      expect(left.waves).toEqual([expect.objectContaining({ dir: -1 })]);
      const right = run(phase2, RIGHT_X, (b) => b.mode === 'exposed');
      expect(right.waves).toEqual([expect.objectContaining({ dir: 1 })]);
    });

    it('fase 3: sobe longe do herói, salta até a borda dele e solta 2 ondas ao cair', () => {
      const phase3 = { ...awake(), hits: 2 };
      for (const [heroX, near] of [
        [LEFT_X, 0],
        [RIGHT_X, 1],
      ] as const) {
        const rise = run(phase3, heroX, (b) => b.mode === 'rise').boss;
        expect(rise.spot).toBe(near === 0 ? 1 : 0);
        const r = run(rise, heroX, (b) => b.mode === 'exposed');
        expect(r.modes).toEqual(['rise', 'leap', 'exposed']);
        expect(r.boss.spot).toBe(near);
        expect(r.boss.x).toBe(serpentSpotX(r.boss, near));
        expect(r.waves.map((w) => w.dir).sort()).toEqual([-1, 1]);
      }
    });

    it('fase 3: o salto passa alto, acima da superfície, e fica dentro da arena', () => {
      const rise = run({ ...awake(), hits: 2 }, LEFT_X, (b) => b.mode === 'leap').boss;
      let b = rise;
      let top = b.y;
      while (b.mode === 'leap') {
        b = stepSerpentBoss(b, LEFT_X, FIXED_DT).boss;
        top = Math.min(top, b.y);
        expect(b.x).toBeGreaterThanOrEqual(arena.x);
        expect(b.x + b.width).toBeLessThanOrEqual(arena.x + arena.width);
      }
      expect(top).toBeLessThan(exposedY(b) - 3 * T);
      expect(top).toBeGreaterThan(0);
    });

    it('depois do acerto pisca e mergulha; vencido, afunda e a fase acaba depois de defeatTime', () => {
      const up = run(awake(), LEFT_X, (b) => b.mode === 'exposed').boss;
      const r = run(hitSerpent(up), LEFT_X, (b) => b.mode === 'under');
      expect(r.modes).toEqual(['hurt', 'dive', 'under']);
      const done = run(hitSerpent({ ...up, hits: 2 }), LEFT_X, () => false, BOSSES.defeatTime + 1);
      expect(done.boss.mode).toBe('defeated');
      expect(done.boss.y).toBe(underY(done.boss));
    });
  });

  describe('castelo 2', () => {
    it('carrega sem erros: corredor, checkpoint antes da arena e a piscina do chefe', () => {
      expect(built.errors).toEqual([]);
      expect(ASSETS.levels['level-castle-2']).toBe('assets/levels/castle-2.json');
      expect(arena.x + arena.width).toBe(level.width);
      expect(castle.checkpoint!.respawn.x).toBeLessThan(arena.x);
      expect(start.behavior).toBe('serpent');
      expect(isWaterAt(level, start.pool.x + 4, start.pool.surface + 4)).toBe(true);
      expect(isWaterAt(level, start.pool.x - 4, start.pool.surface + 4)).toBe(false);
      expect(castle.goal).toBeNull();
      expect(castle.pokeballsTotal).toBe(0);
    });

    it('F6-A1: o castelo está ligado no worlds.json, depois da 2-5, e abre o Mundo 3', () => {
      const data = parseWorlds(worldsJson, Object.keys(ASSETS.levels));
      const node = data.nodes.get('w2-castle')!;
      expect(node).toMatchObject({ kind: 'castle', world: 2, level: 'level-castle-2' });
      const game = { ...newGame(data), node: 'w2-castle' };
      const back = returnFromLevel(data, game, {
        kind: 'clear',
        exit: 'normal',
        session: game.session,
      });
      expect(back.opened).toEqual(['castle2>w3']);
      // Desde a F6e, o nó é o início do Mundo 3 (o id é o mesmo, por causa dos saves).
      expect(data.nodes.get('w3-start')?.kind).toBe('start');
    });

    it('o herói atravessa o corredor e entra na arena, que fecha, e o chefe acorda', () => {
      const sim = new WorldSim({ ...castle, enemies: [] });
      const robot = swimmer(level);
      for (let i = 0; i < stepsFor(40) && !sim.world.boss!.active; i++) {
        sim.step({ ...NO_INPUT, right: true, jump: robot(sim.world.hero) });
        expect(sim.world.hero.motion.state).not.toBe('dead');
      }
      expect(sim.world.boss!.active).toBe(true);
    });

    it('3 pisões na cabeça vencem o chefe; a fase acaba pela saída normal, sem estrelas', () => {
      const sim = new WorldSim({ ...castle, enemies: [], boss: awake() });
      const waiting = { invincibleSteps: stepsFor(60) };
      for (let hit = 0; hit < BOSSES.hits; hit++) {
        sim.world = { ...sim.world, hurt: waiting };
        sim.until(NO_INPUT, (w) => canStompSerpent(w.boss as SerpentBoss), stepsFor(20));
        const b = sim.world.boss as SerpentBoss;
        sim.world = {
          ...sim.world,
          hero: {
            ...sim.world.hero,
            x: b.x + 4,
            y: b.y - 18,
            motion: { ...sim.world.hero.motion, state: 'fall', vy: 200 },
          },
          hurt: { invincibleSteps: 0 },
        };
        sim.until(NO_INPUT, (w) => w.boss!.hits > hit || w.hero.motion.state === 'dead', 30);
        expect(sim.world.boss!.hits).toBe(hit + 1);
      }
      expect(sim.world.boss!.mode).toBe('defeated');
      sim.until(NO_INPUT, (w) => w.clear !== null, stepsFor(BOSSES.defeatTime + 1));
      expect(sim.eventsOf('level-complete')).toEqual([
        { type: 'level-complete', exit: 'normal', stars: 0, totalStars: 0 },
      ]);
    });

    it('"TESTE CHEFE 2" do título começa no checkpoint, logo antes da arena', () => {
      const data = parseWorlds(worldsJson, Object.keys(ASSETS.levels));
      const game = testGameAtCheckpoint(data, 2, 'w2-castle');
      const w = createWorld(level, CONTENT, enterLevel(game, game.node)).world;
      expect(w.hero.x).toBeLessThan(arena.x);
      expect(arena.x - w.hero.x).toBeLessThanOrEqual(6 * T);
    });

    it('morrendo, a fase recomeça com o chefe inteiro, do checkpoint', () => {
      const again = createWorld(level, CONTENT, { ...newSession(), checkpoint: true }).world;
      expect(again.boss).toMatchObject({ hits: 0, active: false, mode: 'under' });
      expect(again.hero.x).toBeLessThan(arena.x);
    });
  });
});
