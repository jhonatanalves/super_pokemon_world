import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { BOSSES } from '../src/config/bosses';
import { GAME_CONFIG } from '../src/config/game';
import { FIXED_DT } from '../src/config/physics';
import worldsJson from '../src/content/worlds.json';
import {
  burrowerPhase,
  canStompBurrower,
  fallingRocks,
  hitBurrower,
  isBurrowerCleared,
  stepBurrowerBoss,
  type BurrowerBoss,
  type BurrowerMode,
} from '../src/entities/bosses/BurrowerBoss';
import { blockedByBoss, bossContacts } from '../src/logic/bossFight';
import { inDarkness } from '../src/logic/darkness';
import { enterLevel, newGame, returnFromLevel, testGameAtCheckpoint } from '../src/logic/game';
import { NO_INPUT, stepsFor } from '../src/logic/heroMotion';
import { parseLevel } from '../src/logic/level';
import { newSession } from '../src/logic/session';
import { overlaps, type Box } from '../src/logic/tileCollision';
import { createWorld } from '../src/logic/world';
import { parseWorlds } from '../src/logic/worldMap';
import { swimmer } from './helpers/swimmer';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const url = new URL('../public/assets/levels/castle-3.json', import.meta.url);
const level = parseLevel(JSON.parse(readFileSync(url, 'utf-8')), T);
const built = createWorld(level, CONTENT, newSession());
const castle = built.world;
const arena = castle.arena!;
const start = castle.boss as BurrowerBoss;
const awake = (b: BurrowerBoss = start): BurrowerBoss => ({ ...b, active: true });
const box = (x: number, y: number, width = 16, height = 16): Box => ({ x, y, width, height });
const floor = start.area.floor;
/** Herói parado no chão, com o centro em `cx`. */
const heroAt = (cx: number): Box => box(cx - 6, floor - 16, 12, 16);
const LEFT = heroAt(start.area.x + 2 * T);

function run(
  first: BurrowerBoss,
  hero: Box | ((b: BurrowerBoss) => Box),
  done: (b: BurrowerBoss) => boolean,
  max = 20,
): { boss: BurrowerBoss; modes: BurrowerMode[]; all: BurrowerBoss[] } {
  let boss = first;
  const modes: BurrowerMode[] = [boss.mode];
  const all: BurrowerBoss[] = [];
  for (let i = 0; i < stepsFor(max) && !done(boss); i++) {
    boss = stepBurrowerBoss(boss, typeof hero === 'function' ? hero(boss) : hero, FIXED_DT);
    all.push(boss);
    if (modes[modes.length - 1] !== boss.mode) modes.push(boss.mode);
  }
  return { boss, modes, all };
}

describe('chefe que cava (F6f)', () => {
  describe('acertos', () => {
    it('morre no 3º acerto e passa pelas 3 fases de ataque em ordem', () => {
      let b = awake();
      const phases = [burrowerPhase(b)];
      for (let i = 1; i <= BOSSES.hits; i++) {
        b = hitBurrower({ ...b, mode: 'rest' });
        expect(b.mode).toBe(i < BOSSES.hits ? 'hurt' : 'defeated');
        if (i < BOSSES.hits) phases.push(burrowerPhase(b));
      }
      expect(phases).toEqual([1, 2, 3]);
      expect(canStompBurrower(b)).toBe(false);
    });

    it('só o pisão com ele parado (cabeça baixa ou tonto) conta; andando, machuca', () => {
      const fall = (b: BurrowerBoss) => box(b.x + 16, b.y - 14);
      const walking = awake();
      expect(bossContacts(walking, [], fall(walking), 200, false)).toMatchObject({
        stomped: false,
        hurt: true,
      });
      for (const mode of ['rest', 'dizzy'] as const) {
        const still = { ...awake(), mode };
        expect(bossContacts(still, [], fall(still), 200, false).stomped).toBe(true);
      }
    });

    it('debaixo da terra não machuca nem pode ser pisado', () => {
      for (const mode of ['under', 'warn'] as const) {
        const hidden = { ...awake(), mode, y: floor };
        expect(bossContacts(hidden, [], box(hidden.x, floor - 16), 200, false)).toMatchObject({
          stomped: false,
          hurt: false,
        });
      }
    });

    it('decisão: faíscas batem no corpo e somem, sem acertá-lo; debaixo da terra passam', () => {
      const spark = (b: BurrowerBoss) => [box(b.x + 4, floor - 8, 4, 4)];
      const b = awake();
      expect(blockedByBoss(b, spark(b))).toHaveLength(0);
      const under = { ...b, mode: 'under' as const, y: floor };
      expect(blockedByBoss(under, spark(under))).toHaveLength(1);
      expect(b.hits).toBe(0);
    });
  });

  describe('fases de ataque', () => {
    it('fase 1: anda, para de cabeça baixa e volta a andar', () => {
      const r = run(awake(), LEFT, () => false, BOSSES.burrower.walkTime * 2 + 2);
      expect(r.modes.slice(0, 4)).toEqual(['walk', 'rest', 'walk', 'rest']);
      expect(r.all.every((b) => b.y === floor - b.height)).toBe(true);
    });

    it('fase 1: nunca atravessa o herói parado no caminho; vira ao encostar nele', () => {
      // Herói no meio da área, bem na frente dele.
      const hero = heroAt(start.x - 2 * T);
      const r = run(awake(), hero, () => false, 12);
      expect(r.all.some((b) => overlaps(b, hero))).toBe(false);
      expect(r.all.some((b) => b.dir === 1)).toBe(true);
    });

    it('fase 1: fica dentro da área e vira nas paredes', () => {
      const high = box(0, 0, 12, 16); // herói fora do caminho (no alto, longe)
      const r = run(awake(), high, () => false, 20);
      for (const b of r.all) {
        expect(b.x).toBeGreaterThanOrEqual(start.area.x);
        expect(b.x + b.width).toBeLessThanOrEqual(start.area.x + start.area.width);
      }
      expect(r.all.some((b) => b.x === start.area.x)).toBe(true);
    });

    it('fase 2: afunda, avisa embaixo do herói e irrompe ali, soltando 2 pedras em arco', () => {
      const phase2 = { ...awake(), hits: 1 };
      const r = run(phase2, LEFT, (b) => b.mode === 'rest');
      expect(r.modes).toEqual(['walk', 'burrow', 'under', 'warn', 'erupt', 'rest']);
      const warn = r.all.find((b) => b.mode === 'warn')!;
      expect(warn.x + warn.width / 2).toBeCloseTo(LEFT.x + LEFT.width / 2, 0);
      expect(r.boss.x).toBe(warn.x);
      expect(r.boss.rocks.map((k) => Math.sign(k.vx)).sort()).toEqual([-1, 1]);
      expect(r.boss.rocks.every((k) => k.vy < 0 && k.wait === 0)).toBe(true);
    });

    it('fase 2: depois do aviso, o ponto de saída não muda mesmo se o herói fugir', () => {
      const phase2 = { ...awake(), hits: 1 };
      const warn = run(phase2, LEFT, (b) => b.mode === 'warn').boss;
      const away = heroAt(start.area.x + start.area.width - 2 * T);
      const up = run(warn, away, (b) => b.mode === 'rest').boss;
      expect(up.x).toBe(warn.x);
    });

    it('fase 2: as pedras em arco caem e somem no chão', () => {
      const phase2 = { ...awake(), hits: 1 };
      const up = run(phase2, LEFT, (b) => b.mode === 'rest').boss;
      const later = run(up, LEFT, (b) => b.rocks.length === 0, 3).boss;
      expect(later.rocks).toEqual([]);
    });

    it('fase 3: investida até a parede; ao bater, fica tonto e caem pedras do teto com aviso', () => {
      const phase3 = { ...awake(), hits: 2, mode: 'charge' as const };
      const r = run(phase3, box(0, 0, 12, 16), (b) => b.mode === 'dizzy');
      expect(r.boss.x).toBe(start.area.x);
      expect(r.boss.rocks).toHaveLength(BOSSES.rock.ceilingCount);
      expect(r.boss.rocks.every((k) => k.wait > 0 && k.y === start.area.ceiling)).toBe(true);
      expect(fallingRocks(r.boss)).toEqual([]);
      // Depois do aviso elas caem e machucam o herói que estiver embaixo.
      const fell = run(r.boss, box(0, 0, 12, 16), (b) => fallingRocks(b).length > 0).boss;
      const rock = fallingRocks(fell)[0]!;
      const under = box(rock.x, rock.y + 2, 12, 16);
      expect(bossContacts(fell, [], under, 0, false).hurt).toBe(true);
    });

    it('fase 3: tonto, depois investe para o outro lado', () => {
      const dizzy = { ...awake(), hits: 2, mode: 'dizzy' as const, x: start.area.x };
      const r = run(dizzy, box(0, 0, 12, 16), (b) => b.mode === 'charge');
      expect(r.boss.dir).toBe(1);
    });

    it('depois do acerto pisca e volta ao ataque da fase nova; vencido, a fase acaba', () => {
      const hurt = hitBurrower({ ...awake(), mode: 'rest' });
      expect(run(hurt, LEFT, (b) => b.mode !== 'hurt').boss.mode).toBe('walk');
      const hurt3 = hitBurrower({ ...awake(), hits: 1, mode: 'rest' });
      expect(run(hurt3, LEFT, (b) => b.mode !== 'hurt').boss.mode).toBe('charge');
      const done = hitBurrower({ ...awake(), hits: 2, mode: 'dizzy' });
      const end = run(done, LEFT, () => false, BOSSES.defeatTime + 1).boss;
      expect(isBurrowerCleared(end, FIXED_DT)).toBe(true);
      expect(end.rocks).toEqual([]);
    });
  });

  describe('castelo 3', () => {
    it('carrega sem erros: corredor escuro, checkpoint antes da arena e arena clara', () => {
      expect(built.errors).toEqual([]);
      expect(ASSETS.levels['level-castle-3']).toBe('assets/levels/castle-3.json');
      expect(start.behavior).toBe('burrower');
      expect(arena.x + arena.width).toBe(level.width);
      expect(castle.checkpoint!.respawn.x).toBeLessThan(arena.x);
      expect(inDarkness(castle.darkness, 30 * T, 8 * T)).toBe(true);
      expect(inDarkness(castle.darkness, arena.x + arena.width / 2, 8 * T)).toBe(false);
      expect(castle.goal).toBeNull();
      expect(castle.pokeballsTotal).toBe(0);
    });

    it('o castelo está ligado no worlds.json (3-5 e atalho da 3-3) e abre o Mundo 4 "em breve"', () => {
      const data = parseWorlds(worldsJson, Object.keys(ASSETS.levels));
      expect(data.nodes.get('w3-castle')).toMatchObject({
        kind: 'castle',
        world: 3,
        level: 'level-castle-3',
      });
      expect(data.nodes.get('w4-start')?.kind).toBe('soon');
      const game = { ...newGame(data), node: 'w3-castle' };
      const back = returnFromLevel(data, game, {
        kind: 'clear',
        exit: 'normal',
        session: game.session,
      });
      expect(back.opened).toEqual(['castle3>w4']);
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

    it('3 pisões vencem o chefe; a fase acaba pela saída normal, sem estrelas', () => {
      const sim = new WorldSim({ ...castle, enemies: [], boss: awake() });
      const waiting = { invincibleSteps: stepsFor(60) };
      for (let hit = 0; hit < BOSSES.hits; hit++) {
        sim.world = { ...sim.world, hurt: waiting };
        sim.until(NO_INPUT, (w) => canStompBurrower(w.boss as BurrowerBoss), stepsFor(20));
        const b = sim.world.boss as BurrowerBoss;
        sim.world = {
          ...sim.world,
          hero: {
            ...sim.world.hero,
            x: b.x + 16,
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

    it('"CHEFE DO MUNDO 3" do menu de testes começa no checkpoint, logo antes da arena', () => {
      const data = parseWorlds(worldsJson, Object.keys(ASSETS.levels));
      const game = testGameAtCheckpoint(data, 3, 'w3-castle');
      const w = createWorld(level, CONTENT, enterLevel(game, game.node)).world;
      expect(w.hero.x).toBeLessThan(arena.x);
      expect(arena.x - w.hero.x).toBeLessThanOrEqual(6 * T);
    });

    it('morrendo, a fase recomeça com o chefe inteiro, do checkpoint', () => {
      const again = createWorld(level, CONTENT, { ...newSession(), checkpoint: true }).world;
      expect(again.boss).toMatchObject({ hits: 0, active: false, mode: 'walk', rocks: [] });
      expect(again.hero.x).toBeLessThan(arena.x);
    });
  });
});
