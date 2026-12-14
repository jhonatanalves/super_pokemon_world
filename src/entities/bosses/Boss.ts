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
  burrowerBody,
  burrowerHarms,
  burrowerPhase,
  canStompBurrower,
  createBurrowerBoss,
  fallingRocks,
  hitBurrower,
  isBurrowerCleared,
  stepBurrowerBoss,
  type BurrowerBoss,
} from './BurrowerBoss';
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
export type Boss = HeavyBoss | SerpentBoss | BurrowerBoss;

export function createBoss(behavior: BossBehavior, creature: string, o: LevelObject): Boss {
  switch (behavior) {
    case 'heavy':
      return createHeavyBoss(creature, objectFoot(o));
    case 'serpent':
      return createSerpentBoss(creature, o);
    case 'burrower':
      return createBurrowerBoss(creature, o);
  }
}

/** Um passo fixo do chefe; devolve as ondas (ou jatos) soltas neste passo. */
export function stepBoss(
  boss: Boss,
  level: Level,
  hero: Box,
  dt: number,
): { boss: Boss; waves: Wave[] } {
  const heroX = hero.x + hero.width / 2;
  switch (boss.behavior) {
    case 'heavy':
      return stepHeavyBoss(boss, level, heroX, dt);
    case 'serpent':
      return stepSerpentBoss(boss, heroX, dt);
    case 'burrower':
      return { boss: stepBurrowerBoss(boss, hero, dt), waves: [] };
  }
}

export function phaseOf(boss: Boss): BossPhase {
  switch (boss.behavior) {
    case 'heavy':
      return bossPhase(boss);
    case 'serpent':
      return serpentPhase(boss);
    case 'burrower':
      return burrowerPhase(boss);
  }
}

export function bossCanBeStomped(boss: Boss): boolean {
  switch (boss.behavior) {
    case 'heavy':
      return canStompBoss(boss);
    case 'serpent':
      return canStompSerpent(boss);
    case 'burrower':
      return canStompBurrower(boss);
  }
}

export function bossTouchHurts(boss: Boss): boolean {
  switch (boss.behavior) {
    case 'heavy':
      return bossHarms(boss);
    case 'serpent':
      return serpentHarms(boss);
    case 'burrower':
      return burrowerHarms(boss);
  }
}

export function hitAnyBoss(boss: Boss): Boss {
  switch (boss.behavior) {
    case 'heavy':
      return hitBoss(boss);
    case 'serpent':
      return hitSerpent(boss);
    case 'burrower':
      return hitBurrower(boss);
  }
}

export function bossCleared(boss: Boss, dt: number): boolean {
  switch (boss.behavior) {
    case 'heavy':
      return isBossCleared(boss, dt);
    case 'serpent':
      return isSerpentCleared(boss, dt);
    case 'burrower':
      return isBurrowerCleared(boss, dt);
  }
}

/** Caixa que encosta em faíscas e cuspe; null se agora não há corpo para bater. */
export function bossBody(boss: Boss): Box | null {
  if (boss.behavior === 'serpent') return serpentBody(boss);
  if (boss.behavior === 'burrower') return burrowerBody(boss);
  return boss.active ? boss : null;
}

/** Perigos soltos pelo próprio chefe, além das ondas (as pedras do chefe que cava). */
export function bossHazards(boss: Boss): Box[] {
  return boss.behavior === 'burrower' ? fallingRocks(boss) : [];
}
