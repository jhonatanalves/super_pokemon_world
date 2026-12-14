import type { BossBehavior } from '../../logic/creatures';
import { objectFoot, type Level, type LevelObject } from '../../logic/level';
import type { Box } from '../../logic/tileCollision';
import {
  bossHarms,
  bossPhase,
  canStompBoss,
  createHeavyBoss,
  hitBoss,
  isBossCleared,
  stepHeavyBoss,
  type BossPhase,
  type HeavyBoss,
  type Wave,
} from './HeavyBoss';
import {
  canStompSerpent,
  createSerpentBoss,
  hitSerpent,
  isSerpentCleared,
  serpentBody,
  serpentHarms,
  serpentPhase,
  stepSerpentBoss,
  type SerpentBoss,
} from './SerpentBoss';

/**
 * Todo chefe da fase (F6c); `behavior` diz qual classe (vem de creatures.json, seção
 * `bosses`). Estas funções só escolhem a de cada comportamento.
 */
export type Boss = HeavyBoss | SerpentBoss;

export function createBoss(behavior: BossBehavior, creature: string, o: LevelObject): Boss {
  return behavior === 'heavy'
    ? createHeavyBoss(creature, objectFoot(o))
    : createSerpentBoss(creature, o);
}

/** Um passo fixo do chefe; devolve as ondas (ou jatos) soltas neste passo. */
export function stepBoss(
  boss: Boss,
  level: Level,
  heroX: number,
  dt: number,
): { boss: Boss; waves: Wave[] } {
  return boss.behavior === 'heavy'
    ? stepHeavyBoss(boss, level, heroX, dt)
    : stepSerpentBoss(boss, heroX, dt);
}

export function phaseOf(boss: Boss): BossPhase {
  return boss.behavior === 'heavy' ? bossPhase(boss) : serpentPhase(boss);
}

export function bossCanBeStomped(boss: Boss): boolean {
  return boss.behavior === 'heavy' ? canStompBoss(boss) : canStompSerpent(boss);
}

export function bossTouchHurts(boss: Boss): boolean {
  return boss.behavior === 'heavy' ? bossHarms(boss) : serpentHarms(boss);
}

export function hitAnyBoss(boss: Boss): Boss {
  return boss.behavior === 'heavy' ? hitBoss(boss) : hitSerpent(boss);
}

export function bossCleared(boss: Boss, dt: number): boolean {
  return boss.behavior === 'heavy' ? isBossCleared(boss, dt) : isSerpentCleared(boss, dt);
}

/** Caixa que encosta em faíscas e cuspe; null se agora não há corpo para bater. */
export function bossBody(boss: Boss): Box | null {
  if (boss.behavior === 'serpent') return serpentBody(boss);
  return boss.active ? boss : null;
}
