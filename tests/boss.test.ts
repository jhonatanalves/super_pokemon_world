import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { BOSSES } from '../src/config/bosses';
import { FIXED_DT } from '../src/config/physics';
import { GAME_CONFIG } from '../src/config/game';
import worldsJson from '../src/content/worlds.json';
import {
  bossPhase,
  canStompBoss,
  hitBoss,
  stepHeavyBoss,
  type BossMode,
  type HeavyBoss,
} from '../src/entities/bosses/HeavyBoss';
import { arenaWallCol, blockedByBoss, bossContacts, withArenaWall } from '../src/logic/bossFight';
import { createCamera, stepCamera } from '../src/logic/camera';
import { newGame, returnFromLevel } from '../src/logic/game';
import { heroBox } from '../src/logic/heroBody';
import { NO_INPUT, stepsFor } from '../src/logic/heroMotion';
import { parseLevel, tileAt } from '../src/logic/level';
import { newSession } from '../src/logic/session';
import { createWorld, type World } from '../src/logic/world';
import { parseWorlds } from '../src/logic/worldMap';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const url = new URL('../public/assets/levels/castle-1.json', import.meta.url);
const level = parseLevel(JSON.parse(readFileSync(url, 'utf-8')), T);
const built = createWorld(level, CONTENT, newSession());
const castle = built.world;
const arena = castle.arena!;
const closed = withArenaWall(castle.collision, arena);

// O chefe do castelo 1 é o pesado (desde a F6c, World.boss é qualquer chefe).
const castleBoss = castle.boss as HeavyBoss;
const awake = (b: HeavyBoss = castleBoss): HeavyBoss => ({ ...b, active: true });
const box = (x: number, y: number, width = 16, height = 16) => ({ x, y, width, height });
/** Herói caindo bem em cima da cabeça do chefe. */
const above = (b: HeavyBoss) => box(b.x + 8, b.y - 14);

/** Anda o chefe sozinho até `done` (ou `max` segundos); devolve os modos por onde passou. */
function run(
  start: HeavyBoss,
  heroX: number,
  done: (b: HeavyBoss) => boolean,
  max = 20,
): { boss: HeavyBoss; modes: BossMode[]; waves: number } {
  let boss = start;
  const modes: BossMode[] = [boss.mode];
  let waves = 0;
  for (let i = 0; i < stepsFor(max) && !done(boss); i++) {
    const step = stepHeavyBoss(boss, closed, heroX, FIXED_DT);
    boss = step.boss;
    waves += step.waves.length;
    if (modes[modes.length - 1] !== boss.mode) modes.push(boss.mode);
  }
  return { boss, modes, waves };
}

describe('chefe pesado (F5e)', () => {
  describe('acertos', () => {
    it('F6-A4: morre no 3º acerto, não antes e não depois', () => {
      let boss = awake();
      for (let hit = 1; hit <= BOSSES.hits; hit++) {
        boss = { ...hitBoss(boss), mode: hit < BOSSES.hits ? 'walk' : 'defeated' };
        expect(boss.hits).toBe(hit);
        expect(boss.mode === 'defeated').toBe(hit === BOSSES.hits);
      }
      expect(BOSSES.hits).toBe(3);
      // Vencido, não leva mais acertos.
      expect(canStompBoss(boss)).toBe(false);
    });

    it('o pisão na cabeça é um acerto e pede o quique', () => {
      const boss = awake();
      const hit = bossContacts(boss, [], above(boss), 200, false);
      expect(hit).toMatchObject({ stomped: true, hurt: false });
      expect(hit.boss).toMatchObject({ hits: 1, mode: 'hurt' });
    });

    it('encostar no corpo de lado, ou subindo por baixo, machuca', () => {
      const boss = awake();
      const side = bossContacts(boss, [], box(boss.x - 8, boss.y + 16), 0, false);
      const rising = bossContacts(boss, [], above(boss), -200, false);
      expect(side).toMatchObject({ stomped: false, hurt: true });
      expect(rising).toMatchObject({ stomped: false, hurt: true });
      expect(side.boss.hits).toBe(0);
    });

    it('rolando não pode ser pisado: machuca', () => {
      const boss = { ...awake(), hits: 1, mode: 'roll' as const };
      expect(bossContacts(boss, [], above(boss), 200, false)).toMatchObject({
        stomped: false,
        hurt: true,
      });
    });

    it('logo depois de um acerto ele pisca: nem leva outro acerto nem machuca', () => {
      const boss = hitBoss(awake());
      expect(bossContacts(boss, [], above(boss), 200, false)).toMatchObject({
        stomped: false,
        hurt: false,
      });
      expect(bossContacts(boss, [], box(boss.x, boss.y), 0, false).hurt).toBe(false);
    });

    it('invencível (estrela), o toque não faz nada: nem dano, nem acerto', () => {
      const boss = awake();
      expect(bossContacts(boss, [], above(boss), 200, true)).toMatchObject({
        stomped: false,
        hurt: false,
      });
    });

    it('faíscas e cuspe batem nele e somem, sem acerto', () => {
      const boss = awake();
      const spark = box(boss.x + 4, boss.y + 4, 8, 8);
      const far = box(boss.x - 100, boss.y, 8, 8);
      expect(blockedByBoss(boss, [spark, far])).toEqual([far]);
      expect(blockedByBoss(null, [spark])).toEqual([spark]);
    });

    it('as ondas de choque machucam', () => {
      const boss = awake();
      const wave = { ...box(boss.x - 40, boss.y + 24, 8, 8), dir: -1 as const };
      expect(bossContacts(boss, [wave], box(boss.x - 44, boss.y + 16), 0, false).hurt).toBe(true);
    });
  });

  describe('fases de ataque', () => {
    it('F6-A5: as 3 fases são alcançadas em ordem, uma por acerto', () => {
      let boss = awake();
      const phases = [bossPhase(boss)];
      for (let i = 0; i < BOSSES.hits - 1; i++) {
        boss = hitBoss(boss);
        // Passa o tempo do acerto e volta a atacar na fase nova.
        boss = run(boss, arena.x + 40, (b) => b.mode !== 'hurt').boss;
        phases.push(bossPhase(boss));
      }
      expect(phases).toEqual([1, 2, 3]);
    });

    it('fase 1: anda, dá pulinhos e solta 2 ondas a cada queda', () => {
      const result = run(awake(), arena.x + 40, () => false, BOSSES.heavy.hopInterval * 2.5);
      expect(result.modes.slice(0, 3)).toEqual(['walk', 'hop', 'walk']);
      expect(result.waves).toBeGreaterThanOrEqual(4);
      expect(result.waves % 2).toBe(0);
    });

    it('fase 2: rola até a parede, fica tonto e volta a andar', () => {
      const boss = { ...awake(), hits: 1 };
      const time = BOSSES.heavy.rollInterval + BOSSES.heavy.dizzyTime + 3;
      const result = run(boss, arena.x + 40, () => false, time);
      expect(result.modes.slice(0, 4)).toEqual(['walk', 'roll', 'dizzy', 'walk']);
    });

    it('fase 2: rolando vai na direção do herói', () => {
      const boss = { ...awake(), hits: 1 };
      const heroLeft = run(boss, arena.x + 24, (b) => b.mode === 'roll').boss;
      const heroRight = run(
        { ...boss, dir: -1 },
        arena.x + arena.width - 24,
        (b) => b.mode === 'roll',
      ).boss;
      expect(heroLeft.dir).toBe(-1);
      expect(heroRight.dir).toBe(1);
    });

    it('fase 3: pula mirando o herói e descansa depois de 3 pulos', () => {
      const boss = { ...awake(), hits: 2 };
      const heroX = arena.x + 48;
      const result = run(boss, heroX, (b) => b.mode === 'rest');
      expect(result.boss.mode).toBe('rest');
      expect(result.modes.filter((m) => m === 'leap')).toHaveLength(BOSSES.heavy.leapsBeforeRest);
      expect(result.waves).toBe(2 * BOSSES.heavy.leapsBeforeRest);
      // O primeiro pulo cai perto do herói.
      const first = run(
        boss,
        heroX,
        (b) => b.mode === 'walk' && b.modeSteps === 1 && b.leaps === 1,
      );
      expect(Math.abs(first.boss.x + first.boss.width / 2 - heroX)).toBeLessThan(T * 2);
      // Descansando, pode ser pisado.
      expect(canStompBoss(result.boss)).toBe(true);
    });
  });

  describe('castelo e arena', () => {
    it('a fase do castelo carrega sem erros, com o chefe, a arena de 1 tela e um checkpoint', () => {
      expect(built.errors).toEqual([]);
      expect(castle.boss).not.toBeNull();
      expect(arena.width).toBe(GAME_CONFIG.width);
      expect(arena.x + arena.width).toBe(level.width);
      expect(castle.checkpoint!.box.x).toBeLessThan(arena.x);
      expect(castle.goal).toBeNull();
    });

    it('está ligada ao castelo do Mundo 1 no worlds.json', () => {
      parseWorlds(worldsJson, Object.keys(ASSETS.levels));
      expect(worldsJson.nodes['w1-castle'].level).toBe('level-castle-1');
    });

    it('ao fechar, a parede ocupa a primeira coluna da arena', () => {
      const col = arenaWallCol(arena, T);
      expect(tileAt(castle.collision, col, 11).kind).toBe('empty');
      expect(tileAt(closed, col, 11).kind).toBe('solid');
    });

    it('a câmera presa na arena desliza até ela e não sai mais', () => {
      const view = { width: GAME_CONFIG.width, height: GAME_CONFIG.height };
      const world = { width: level.width, height: level.height };
      const heroAt = { x: arena.x + 24, y: 100 };
      let cam = createCamera(heroAt, view, world);
      const before = cam.scrollX;
      cam = stepCamera(cam, heroAt, view, world, FIXED_DT, undefined, arena);
      expect(cam.scrollX).toBeGreaterThan(before);
      expect(cam.scrollX - before).toBeLessThanOrEqual(2);
      for (let i = 0; i < stepsFor(5); i++) {
        cam = stepCamera(
          cam,
          { x: arena.x - 200, y: 100 },
          view,
          world,
          FIXED_DT,
          undefined,
          arena,
        );
      }
      expect(cam.scrollX).toBe(arena.x);
    });

    it('o herói atravessa o corredor, entra na arena, que fecha, e o chefe acorda', () => {
      const sim = new WorldSim({ ...castle, enemies: [] });
      let jump = false;
      // Robô simples: anda e pula nas paredes.
      for (let i = 0; i < stepsFor(40) && !sim.world.boss!.active; i++) {
        const h = sim.world.hero;
        jump = h.contacts.ground ? !jump && h.contacts.wallRight : jump && h.motion.vy < 0;
        sim.step({ ...NO_INPUT, right: true, jump });
        expect(h.motion.state).not.toBe('dead');
      }
      expect(sim.world.boss!.active).toBe(true);
      const col = arenaWallCol(arena, T);
      expect(tileAt(sim.world.collision, col, 11).kind).toBe('solid');
      expect(heroBox(sim.world.hero).x).toBeGreaterThanOrEqual(arena.x + T);
    });

    it('3 pisões vencem o chefe; a fase acaba pela saída normal, sem estrelas', () => {
      const sim = new WorldSim({ ...castle, enemies: [], boss: awake() });
      // Enquanto espera, o herói fica invencível (o dano do toque, não a estrela), para o
      // chefe e as ondas não o atrapalharem.
      const waiting = { invincibleSteps: stepsFor(60) };
      for (let hit = 0; hit < BOSSES.hits; hit++) {
        // Espera o chefe poder ser pisado e no chão, e solta o herói em cima da cabeça.
        sim.world = { ...sim.world, hurt: waiting };
        sim.until(
          NO_INPUT,
          (w) => canStompBoss(w.boss as HeavyBoss) && (w.boss as HeavyBoss).ground,
          stepsFor(20),
        );
        const b = sim.world.boss!;
        sim.world = {
          ...sim.world,
          hero: {
            ...sim.world.hero,
            x: b.x + 8,
            y: b.y - 18,
            motion: { ...sim.world.hero.motion, vy: 200 },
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

    it('vencer o castelo abre o caminho para o Mundo 2 no mapa', () => {
      const data = parseWorlds(worldsJson, Object.keys(ASSETS.levels));
      const game = { ...newGame(data), node: 'w1-castle' };
      const back = returnFromLevel(data, game, {
        kind: 'clear',
        exit: 'normal',
        session: game.session,
      });
      expect(back.opened).toContain('castle>w2');
    });

    it('morrendo, a fase recomeça com o chefe inteiro (3 acertos)', () => {
      const again: World = createWorld(level, CONTENT, { ...newSession(), checkpoint: true }).world;
      expect(again.boss).toMatchObject({ hits: 0, active: false });
      expect(again.hero.x).toBeLessThan(arena.x);
    });
  });
});
