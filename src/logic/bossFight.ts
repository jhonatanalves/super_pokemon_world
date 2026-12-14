import { BOSSES, type BossesConfig } from '../config/bosses';
import {
  bossBody,
  bossCanBeStomped,
  bossHazards,
  bossTouchHurts,
  hitAnyBoss,
  type Boss,
} from '../entities/bosses/Boss';
import type { Wave } from '../entities/bosses/HeavyBoss';
import { tileAt, type Level, type LevelObject } from './level';
import { isStomp } from './stomp';
import { overlaps, type Box } from './tileCollision';

/**
 * Luta com o chefe (F5e), sem Phaser: a arena (objeto `boss-arena` do Tiled), a parede que
 * fecha a volta quando o herói entra, as ondas de choque e os toques herói × chefe.
 */

export const ARENA_TYPE = 'boss-arena';

export function isArenaObject(o: LevelObject): boolean {
  return o.type === ARENA_TYPE;
}

/** Lê a arena: no máximo 1, com a largura de uma tela (a câmera trava nela). */
export function parseArena(objects: readonly LevelObject[], screenWidth: number): Box | null {
  const found = objects.filter(isArenaObject);
  if (found.length > 1) throw new Error(`Mapa inválido: no máximo 1 "${ARENA_TYPE}"`);
  const o = found[0];
  if (!o) return null;
  if (o.width !== screenWidth) {
    throw new Error(`Mapa inválido: "${ARENA_TYPE}" precisa ter ${screenWidth} px de largura`);
  }
  return { x: o.x, y: o.y, width: o.width, height: o.height };
}

/** O herói entrou inteiro na arena, já depois da coluna da parede. */
export function heroInArena(arena: Box, hero: Box, tileSize: number): boolean {
  return hero.x >= arena.x + tileSize;
}

/** Coluna da parede que fecha a arena: a primeira coluna dela. */
export function arenaWallCol(arena: Box, tileSize: number): number {
  return Math.floor(arena.x / tileSize);
}

/** A fase com a parede da arena: a coluna inteira vira sólida onde estava vazia. */
export function withArenaWall(level: Level, arena: Box): Level {
  const col = arenaWallCol(arena, level.tileSize);
  const terrain = level.terrain.map((row, r) =>
    row.map((t, c) =>
      c === col && tileAt(level, c, r).kind === 'empty' ? { kind: 'solid' as const } : t,
    ),
  );
  return { ...level, terrain };
}

/** As ondas andam pelo chão e somem ao bater numa parede ou sair da arena. */
export function stepWaves(
  waves: readonly Wave[],
  level: Level,
  arena: Box | null,
  dt: number,
  c: BossesConfig = BOSSES,
): Wave[] {
  const s = level.tileSize;
  return waves
    .map((w) => ({ ...w, x: w.x + w.dir * c.wave.speed * dt }))
    .filter((w) => {
      const front = w.dir > 0 ? w.x + w.width : w.x;
      const row = Math.floor((w.y + w.height / 2) / s);
      if (tileAt(level, Math.floor(front / s), row).kind === 'solid') return false;
      return !arena || (w.x + w.width > arena.x && w.x < arena.x + arena.width);
    });
}

/**
 * Herói × chefe e ondas. Invencível (estrela), nada acontece. Pisão na cabeça, quando vale,
 * é um acerto (`stomped` pede o quique). Encostar no corpo ou numa onda machuca.
 */
export function bossContacts(
  boss: Boss,
  waves: readonly Wave[],
  hero: Box,
  vy: number,
  star: boolean,
): { boss: Boss; stomped: boolean; hurt: boolean } {
  if (star) return { boss, stomped: false, hurt: false };
  const touchingWave = [...waves, ...bossHazards(boss)].some((w) => overlaps(hero, w));
  if (!boss.active || !overlaps(hero, boss)) {
    return { boss, stomped: false, hurt: touchingWave };
  }
  if (bossCanBeStomped(boss) && isStomp(hero, vy, boss)) {
    return { boss: hitAnyBoss(boss), stomped: true, hurt: false };
  }
  return { boss, stomped: false, hurt: touchingWave || bossTouchHurts(boss) };
}

/** Faíscas e cuspe batem no chefe e somem, sem machucá-lo (o submerso não é atingido). */
export function blockedByBoss<P extends Box>(boss: Boss | null, projectiles: readonly P[]): P[] {
  const body = boss && bossBody(boss);
  if (!body) return [...projectiles];
  return projectiles.filter((pr) => !overlaps(pr, body));
}
