import { ENEMIES } from '../../config/enemies';
import { stepsFor } from '../../logic/heroMotion';
import type { Point } from '../../logic/level';
import type { TransitionTable } from '../../systems/StateMachine';
import { enterState, tick, type EnemyBase, type EnemyContext } from './EnemyBase';

/**
 * Peixe que salta (F6a, papel do Cheep Cheep): nada de um lado para o outro em torno do ponto
 * inicial e, a cada `swimTime`, salta da água num arco fixo, que atravessa o cenário e acaba na
 * altura de onde saiu. Na água não pode ser pisado; no salto, o pisão o derrota.
 */
export type LeaperState = 'swim' | 'leap' | 'dead';

export const LEAPER_TRANSITIONS: TransitionTable<LeaperState> = {
  swim: ['leap', 'dead'],
  leap: ['swim', 'dead'],
  dead: [],
};

export interface LeaperEnemy extends EnemyBase {
  readonly behavior: 'leaper';
  readonly state: LeaperState;
  /** Canto superior esquerdo no ponto inicial: o nado acontece nessa altura. */
  readonly homeX: number;
  readonly homeY: number;
  readonly dir: 1 | -1;
  /** Velocidade vertical no salto (px/s, positiva para baixo). */
  readonly vy: number;
}

export function createLeaper(id: number, creature: string, foot: Point): LeaperEnemy {
  const { width, height } = ENEMIES.leaper;
  const x = foot.x - width / 2;
  const y = foot.y - height;
  return {
    behavior: 'leaper',
    id,
    creature,
    x,
    y,
    width,
    height,
    active: false,
    state: 'swim',
    stateSteps: 0,
    homeX: x,
    homeY: y,
    dir: -1,
    vy: 0,
  };
}

function swim(e: LeaperEnemy, dt: number): LeaperEnemy {
  const c = ENEMIES.leaper;
  if (e.stateSteps + 1 >= stepsFor(c.swimTime, dt)) {
    return { ...enterState(e, LEAPER_TRANSITIONS, 'leap'), vy: -c.leapSpeedY };
  }
  // Vira ao passar do alcance indo para fora; o salto pode deixá-lo fora dele, e aí ele só
  // nada de volta (sem pular de lugar).
  const dx = e.x - e.homeX;
  const dir: 1 | -1 =
    (dx >= c.range && e.dir > 0) || (dx <= -c.range && e.dir < 0) ? (e.dir > 0 ? -1 : 1) : e.dir;
  return tick({ ...e, x: e.x + dir * c.swimSpeed * dt, dir });
}

function leap(e: LeaperEnemy, dt: number): LeaperEnemy {
  const c = ENEMIES.leaper;
  const vy = e.vy + c.gravity * dt;
  const y = e.y + vy * dt;
  const x = e.x + e.dir * c.leapSpeedX * dt;
  if (vy > 0 && y >= e.homeY) {
    // Voltou à água: nada de novo, sempre em torno do ponto inicial.
    return enterState({ ...e, x, y: e.homeY, vy: 0 }, LEAPER_TRANSITIONS, 'swim');
  }
  return tick({ ...e, x, y, vy });
}

export function stepLeaper(e: LeaperEnemy, ctx: EnemyContext): LeaperEnemy {
  if (e.state === 'swim') return swim(e, ctx.dt);
  if (e.state === 'leap') return leap(e, ctx.dt);
  return tick(e);
}

export function killLeaper(e: LeaperEnemy): LeaperEnemy {
  return enterState(e, LEAPER_TRANSITIONS, 'dead');
}
