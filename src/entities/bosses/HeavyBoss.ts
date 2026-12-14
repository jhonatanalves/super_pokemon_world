import { BOSSES, type BossesConfig } from '../../config/bosses';
import { PHYSICS, type PhysicsConfig } from '../../config/physics';
import { turnAtWalls, walkAndFall } from '../../logic/enemyMotion';
import { stepsFor } from '../../logic/heroMotion';
import type { Level, Point } from '../../logic/level';
import { clamp } from '../../logic/math';
import type { Box } from '../../logic/tileCollision';
import { centerX } from '../enemies/EnemyBase';

/**
 * Chefe pesado (F5e), sem Phaser: estado imutável e um passo que o avança, como os inimigos.
 * Leva `BOSSES.hits` pisões na cabeça; cada um passa para a fase de ataque seguinte:
 * 1 · passeio (anda e pula soltando ondas), 2 · rolada (rola até a parede e fica tonto),
 * 3 · pulos (pulos grandes mirando o herói e, depois de alguns, descansa).
 */

/**
 * `walk`: anda (na fase 3, espera parado entre os pulos). `hop`: pulinho da fase 1. `roll`:
 * rolando (fase 2). `dizzy`: tonto depois da rolada. `leap`: pulo grande (fase 3). `rest`:
 * descansa depois dos pulos. `hurt`: acabou de levar um acerto. `defeated`: vencido.
 */
export type BossMode = 'walk' | 'hop' | 'roll' | 'dizzy' | 'leap' | 'rest' | 'hurt' | 'defeated';

/** Fase de ataque: 1, 2 ou 3. */
export type BossPhase = 1 | 2 | 3;

export interface HeavyBoss extends Box {
  readonly behavior: 'heavy';
  /** Tipo do objeto no Tiled; chave dos chefes em creatures.json (nome e cor). */
  readonly creature: string;
  /** Acorda quando o herói entra na arena. */
  readonly active: boolean;
  readonly mode: BossMode;
  /** Passos desde a entrada no modo atual. */
  readonly modeSteps: number;
  readonly hits: number;
  readonly dir: 1 | -1;
  readonly vx: number;
  readonly vy: number;
  readonly ground: boolean;
  /** Pulos grandes seguidos desde o último descanso (fase 3). */
  readonly leaps: number;
}

/** Onda de choque solta na queda de um pulo; corre pelo chão. */
export interface Wave extends Box {
  readonly dir: 1 | -1;
}

export function createHeavyBoss(
  creature: string,
  foot: Point,
  c: BossesConfig = BOSSES,
): HeavyBoss {
  const { width, height } = c.heavy;
  return {
    behavior: 'heavy',
    creature,
    x: foot.x - width / 2,
    y: foot.y - height,
    width,
    height,
    active: false,
    mode: 'walk',
    modeSteps: 0,
    hits: 0,
    dir: -1,
    vx: 0,
    vy: 0,
    ground: true,
    leaps: 0,
  };
}

export function bossPhase(boss: HeavyBoss, c: BossesConfig = BOSSES): BossPhase {
  return Math.min(boss.hits + 1, c.hits) as BossPhase;
}

/** Pisão na cabeça conta: em todo modo, menos rolando, logo depois de um acerto e vencido. */
export function canStompBoss(boss: HeavyBoss): boolean {
  return boss.active && !['roll', 'hurt', 'defeated'].includes(boss.mode);
}

/** Encostar no corpo machuca; logo depois de um acerto e vencido, não. */
export function bossHarms(boss: HeavyBoss): boolean {
  return boss.active && boss.mode !== 'hurt' && boss.mode !== 'defeated';
}

/** Um acerto: o último vence o chefe; os outros o deixam piscando e passam de fase. */
export function hitBoss(boss: HeavyBoss, c: BossesConfig = BOSSES): HeavyBoss {
  const hits = boss.hits + 1;
  const mode: BossMode = hits >= c.hits ? 'defeated' : 'hurt';
  return { ...boss, hits, mode, modeSteps: 0, vx: 0, leaps: 0 };
}

export function isBossCleared(boss: HeavyBoss, dt: number, c: BossesConfig = BOSSES): boolean {
  return boss.mode === 'defeated' && boss.modeSteps >= stepsFor(c.defeatTime, dt);
}

function enter(boss: HeavyBoss, mode: BossMode, changes: Partial<HeavyBoss> = {}): HeavyBoss {
  return { ...boss, ...changes, mode, modeSteps: 0 };
}

/**
 * Tempo no ar de um pulo com velocidade `speed`, voltando à mesma altura: sobe freando com a
 * gravidade e desce acelerando até a queda máxima.
 */
export function flightTime(speed: number, p: PhysicsConfig = PHYSICS): number {
  const g = p.gravityDown;
  const height = (speed * speed) / (2 * g);
  const toMax = p.maxFallSpeed / g;
  const fallToMax = (p.maxFallSpeed * p.maxFallSpeed) / (2 * g);
  const down =
    fallToMax >= height
      ? Math.sqrt((2 * height) / g)
      : toMax + (height - fallToMax) / p.maxFallSpeed;
  return speed / g + down;
}

/** Ondas para os dois lados, saindo da base do chefe. */
function landingWaves(boss: HeavyBoss, c: BossesConfig): Wave[] {
  const { width, height } = c.wave;
  const y = boss.y + boss.height - height;
  return [
    { x: boss.x - width, y, width, height, dir: -1 },
    { x: boss.x + boss.width, y, width, height, dir: 1 },
  ];
}

/**
 * Um passo fixo do chefe. `heroX` é o centro do herói (para virar e mirar). Devolve as ondas
 * soltas neste passo, que o mundo passa a andar.
 */
export function stepHeavyBoss(
  boss: HeavyBoss,
  level: Level,
  heroX: number,
  dt: number,
  c: BossesConfig = BOSSES,
  p: PhysicsConfig = PHYSICS,
): { boss: HeavyBoss; waves: Wave[] } {
  if (!boss.active) return { boss, waves: [] };
  const h = c.heavy;
  const phase = bossPhase(boss, c);
  const elapsed = (time: number) => boss.modeSteps >= stepsFor(time, dt);
  const toward: 1 | -1 = heroX < centerX(boss) ? -1 : 1;

  // Velocidade de cada modo; o pulo grande mantém a que tinha ao sair do chão.
  const walkSpeed = phase === 1 ? h.walkSpeed : phase === 2 ? h.walkSpeedFast : 0;
  const vx =
    boss.mode === 'walk' || boss.mode === 'hop'
      ? boss.dir * walkSpeed
      : boss.mode === 'roll'
        ? boss.dir * h.rollSpeed
        : boss.mode === 'leap'
          ? boss.vx
          : 0;
  const moved = walkAndFall(boss, vx, level, dt, p);
  const landed = moved.contacts.ground && !boss.ground;
  let next: HeavyBoss = {
    ...boss,
    x: moved.x,
    y: moved.y,
    vy: moved.vy,
    ground: moved.contacts.ground,
    modeSteps: boss.modeSteps + 1,
  };
  const wall =
    (boss.dir < 0 && moved.contacts.wallLeft) || (boss.dir > 0 && moved.contacts.wallRight);

  switch (boss.mode) {
    case 'walk':
      next = { ...next, dir: turnAtWalls(boss.dir, moved.contacts) };
      if (!next.ground) break;
      if (phase === 1 && elapsed(h.hopInterval)) {
        next = enter(next, 'hop', { vy: -h.hopSpeed, ground: false });
      } else if (phase === 2 && elapsed(h.rollInterval)) {
        next = enter(next, 'roll', { dir: toward });
      } else if (phase === 3 && elapsed(h.leapPause)) {
        // Mira: o tempo de voo do pulo e a distância até o herói dão a velocidade.
        const flight = flightTime(h.leapSpeed, p);
        const aim = clamp((heroX - centerX(boss)) / flight, -h.leapMaxSpeedX, h.leapMaxSpeedX);
        next = enter(next, 'leap', { vy: -h.leapSpeed, ground: false, vx: aim, dir: toward });
      }
      break;
    case 'hop':
      next = { ...next, dir: turnAtWalls(boss.dir, moved.contacts) };
      if (landed) return { boss: enter(next, 'walk'), waves: landingWaves(next, c) };
      break;
    case 'roll':
      if (wall) next = enter(next, 'dizzy', { dir: -boss.dir as 1 | -1 });
      break;
    case 'dizzy':
      if (elapsed(h.dizzyTime)) next = enter(next, 'walk');
      break;
    case 'leap':
      if (landed) {
        const leaps = boss.leaps + 1;
        const rest = leaps >= h.leapsBeforeRest;
        const after = enter(next, rest ? 'rest' : 'walk', { vx: 0, leaps: rest ? 0 : leaps });
        return { boss: after, waves: landingWaves(next, c) };
      }
      break;
    case 'rest':
      if (elapsed(h.restTime)) next = enter(next, 'walk', { dir: toward });
      break;
    case 'hurt':
      if (elapsed(c.hurtTime)) next = enter(next, 'walk', { dir: toward });
      break;
    case 'defeated':
      break;
  }
  return { boss: next, waves: [] };
}
