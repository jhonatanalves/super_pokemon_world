import { BOSSES, type BossesConfig } from '../../config/bosses';
import { stepsFor } from '../../logic/heroMotion';
import type { LevelObject } from '../../logic/level';
import type { Box } from '../../logic/tileCollision';
import { centerX } from '../enemies/EnemyBase';
import type { BossPhase, Wave } from './HeavyBoss';

/**
 * Chefe serpente (F6c), sem Phaser. Mora numa piscina no meio da arena (o retângulo do
 * objeto no Tiled é a piscina: o topo é a superfície) e sobe por uma das bordas. Só o pisão
 * na cabeça exposta conta. Cada acerto passa para a fase de ataque seguinte:
 * 1 · sobe, fica com a cabeça exposta e mergulha, alternando as bordas;
 * 2 · igual, mas ao subir cospe um jato que corre pelo chão na direção do herói;
 * 3 · sobe na borda longe do herói e salta em arco até a outra, perto dele; ao cair na água
 *     solta ondas para os dois lados e fica exposto, cansado, antes de mergulhar.
 */

/**
 * `under`: submerso (não machuca nem pode ser pisado). `rise` / `dive`: subindo e afundando.
 * `exposed`: cabeça fora d'água, a hora do pisão. `leap`: salto da fase 3. `hurt`: acabou de
 * levar um acerto. `defeated`: vencido, afundando devagar.
 */
export type SerpentMode = 'under' | 'rise' | 'exposed' | 'dive' | 'leap' | 'hurt' | 'defeated';

/** Borda da piscina: 0 = esquerda, 1 = direita. */
export type Spot = 0 | 1;

export interface SerpentBoss extends Box {
  readonly behavior: 'serpent';
  readonly creature: string;
  readonly active: boolean;
  readonly mode: SerpentMode;
  readonly modeSteps: number;
  readonly hits: number;
  /** Para onde olha (o herói, ao subir). */
  readonly dir: 1 | -1;
  readonly spot: Spot;
  readonly vx: number;
  readonly vy: number;
  /** A piscina: x e largura em px, e o y da superfície. */
  readonly pool: { readonly x: number; readonly width: number; readonly surface: number };
}

export function serpentSpotX(boss: SerpentBoss, spot: Spot, c: BossesConfig = BOSSES): number {
  const { pool } = boss;
  return spot === 0
    ? pool.x + c.serpent.edgeGap
    : pool.x + pool.width - boss.width - c.serpent.edgeGap;
}

export function exposedY(boss: SerpentBoss, c: BossesConfig = BOSSES): number {
  return boss.pool.surface - c.serpent.headAbove;
}

export function underY(boss: SerpentBoss, c: BossesConfig = BOSSES): number {
  return boss.pool.surface + c.serpent.underDepth;
}

export function createSerpentBoss(
  creature: string,
  o: LevelObject,
  c: BossesConfig = BOSSES,
): SerpentBoss {
  const { width, height, edgeGap, underDepth } = c.serpent;
  if (o.width < 2 * (width + edgeGap) || o.height < height + underDepth) {
    throw new Error(`Mapa inválido: a piscina do chefe "${creature}" é pequena demais`);
  }
  return {
    behavior: 'serpent',
    creature,
    x: o.x + o.width - width - edgeGap,
    y: o.y + underDepth,
    width,
    height,
    active: false,
    mode: 'under',
    modeSteps: 0,
    hits: 0,
    dir: -1,
    spot: 1,
    vx: 0,
    vy: 0,
    pool: { x: o.x, width: o.width, surface: o.y },
  };
}

export function serpentPhase(boss: SerpentBoss, c: BossesConfig = BOSSES): BossPhase {
  return Math.min(boss.hits + 1, c.hits) as BossPhase;
}

export function canStompSerpent(boss: SerpentBoss): boolean {
  return boss.active && boss.mode === 'exposed';
}

/** Machuca fora d'água (subindo, exposto, afundando ou saltando). */
export function serpentHarms(boss: SerpentBoss): boolean {
  return boss.active && ['rise', 'exposed', 'dive', 'leap'].includes(boss.mode);
}

/** O corpo bate em faíscas e cuspe; submerso ou vencido, não. */
export function serpentBody(boss: SerpentBoss): Box | null {
  return boss.active && boss.mode !== 'under' && boss.mode !== 'defeated' ? boss : null;
}

export function hitSerpent(boss: SerpentBoss, c: BossesConfig = BOSSES): SerpentBoss {
  const hits = boss.hits + 1;
  return { ...boss, hits, mode: hits >= c.hits ? 'defeated' : 'hurt', modeSteps: 0, vx: 0, vy: 0 };
}

export function isSerpentCleared(boss: SerpentBoss, dt: number, c: BossesConfig = BOSSES): boolean {
  return boss.mode === 'defeated' && boss.modeSteps >= stepsFor(c.defeatTime, dt);
}

function enter(
  boss: SerpentBoss,
  mode: SerpentMode,
  changes: Partial<SerpentBoss> = {},
): SerpentBoss {
  return { ...boss, ...changes, mode, modeSteps: 0 };
}

/** Onda (ou jato) na superfície, saindo da lateral do corpo. */
function waveFrom(boss: SerpentBoss, dir: 1 | -1, c: BossesConfig): Wave {
  const { width, height } = c.wave;
  const x = dir > 0 ? boss.x + boss.width : boss.x - width;
  return { x, y: boss.pool.surface - height, width, height, dir };
}

/**
 * Um passo fixo do chefe serpente. `heroX` é o centro do herói. Devolve as ondas e jatos
 * soltos neste passo.
 */
export function stepSerpentBoss(
  boss: SerpentBoss,
  heroX: number,
  dt: number,
  c: BossesConfig = BOSSES,
): { boss: SerpentBoss; waves: Wave[] } {
  if (!boss.active) return { boss, waves: [] };
  const s = c.serpent;
  const phase = serpentPhase(boss, c);
  const elapsed = (time: number) => boss.modeSteps + 1 >= stepsFor(time, dt);
  const toward: 1 | -1 = heroX < centerX(boss) ? -1 : 1;
  const next: SerpentBoss = { ...boss, modeSteps: boss.modeSteps + 1 };
  const top = exposedY(boss, c);
  const bottom = underY(boss, c);

  switch (boss.mode) {
    case 'under': {
      if (!elapsed(s.underTime)) return { boss: next, waves: [] };
      // Fases 1 e 2: alterna as bordas. Fase 3: a borda mais longe do herói, para saltar até ele.
      const far: Spot = heroX < boss.pool.x + boss.pool.width / 2 ? 1 : 0;
      const spot: Spot = phase === 3 ? far : boss.spot === 0 ? 1 : 0;
      const x = serpentSpotX(boss, spot, c);
      const dir: 1 | -1 = heroX < x + boss.width / 2 ? -1 : 1;
      return { boss: enter(next, 'rise', { spot, x, y: bottom, dir }), waves: [] };
    }
    case 'rise': {
      const y = boss.y - s.riseSpeed * dt;
      if (y > top) return { boss: { ...next, y }, waves: [] };
      const up = { ...next, y: top, dir: toward };
      if (phase === 3) {
        // Salto até a outra borda: o tempo de voo (subir e voltar à mesma altura) dá a velocidade.
        const spot: Spot = boss.spot === 0 ? 1 : 0;
        const flight = (2 * s.leapSpeed) / s.gravity;
        const vx = (serpentSpotX(boss, spot, c) - boss.x) / flight;
        return { boss: enter(up, 'leap', { spot, vx, vy: -s.leapSpeed }), waves: [] };
      }
      const jet = phase === 2 ? [waveFrom(up, toward, c)] : [];
      return { boss: enter(up, 'exposed'), waves: jet };
    }
    case 'leap': {
      const vy = boss.vy + s.gravity * dt;
      const y = boss.y + vy * dt;
      if (vy > 0 && y >= top) {
        const landed = enter(next, 'exposed', {
          x: serpentSpotX(boss, boss.spot, c),
          y: top,
          vx: 0,
          vy: 0,
          dir: toward,
        });
        return { boss: landed, waves: [waveFrom(landed, -1, c), waveFrom(landed, 1, c)] };
      }
      return { boss: { ...next, x: boss.x + boss.vx * dt, y, vy }, waves: [] };
    }
    case 'exposed':
      if (elapsed(phase === 3 ? s.tiredTime : s.exposedTime))
        return { boss: enter(next, 'dive'), waves: [] };
      return { boss: next, waves: [] };
    case 'hurt':
      if (elapsed(c.hurtTime)) return { boss: enter(next, 'dive'), waves: [] };
      return { boss: next, waves: [] };
    case 'dive': {
      const y = boss.y + s.diveSpeed * dt;
      if (y >= bottom) return { boss: enter(next, 'under', { y: bottom }), waves: [] };
      return { boss: { ...next, y }, waves: [] };
    }
    case 'defeated':
      return { boss: { ...next, y: Math.min(boss.y + s.sinkSpeed * dt, bottom) }, waves: [] };
  }
}
