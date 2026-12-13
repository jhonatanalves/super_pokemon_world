import { CAMERA, type CameraConfig } from '../config/camera';
import { FIXED_DT } from '../config/physics';
import type { Point } from './level';
import { approach, clamp } from './math';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * Câmera da fase. Na horizontal: o herói anda livre dentro de uma zona morta; quando
 * empurra a borda dela, a zona vai junto e a câmera se adianta na direção do movimento.
 * Na vertical (F6a): só a zona morta, sem antecipação.
 */
export interface CameraState {
  /** Centro da zona morta (x do herói, em px, quando ele está no meio dela). */
  readonly anchor: number;
  /** Antecipação atual: deslocamento do centro da câmera em relação à zona morta. */
  readonly offset: number;
  /** Centro vertical da zona morta (F6a). */
  readonly anchorY: number;
  /** Canto superior esquerdo da área visível, em px inteiros e dentro da fase. */
  readonly scrollX: number;
  readonly scrollY: number;
}

/** Faixa horizontal em que a câmera fica presa (arena do chefe, F5e). */
export interface CameraLock {
  readonly x: number;
  readonly width: number;
}

function place(
  anchor: number,
  offset: number,
  anchorY: number,
  view: Size,
  world: Size,
  lock: CameraLock | null = null,
): CameraState {
  // Arredondar aqui (e não no desenho) faz câmera e herói andarem juntos, sem tremor de 1 px.
  const minX = lock ? lock.x : 0;
  const maxX = lock
    ? Math.max(lock.x + lock.width - view.width, minX)
    : Math.max(world.width - view.width, 0);
  const maxY = Math.max(world.height - view.height, 0);
  // A âncora vertical fica dentro do que a câmera pode mostrar: no fundo da fase, subir um
  // pouco não arrasta a câmera antes de o herói sair da zona morta.
  const top = view.height / 2;
  const clampedY = clamp(anchorY, top, maxY + top);
  return {
    anchor,
    offset,
    anchorY: clampedY,
    scrollX: clamp(Math.round(anchor + offset - view.width / 2), minX, maxX),
    scrollY: clamp(Math.round(clampedY - view.height / 2), 0, maxY),
  };
}

/** Câmera centrada em `target` (o centro do herói), sem antecipação. */
export function createCamera(target: Point, view: Size, world: Size): CameraState {
  return place(target.x, 0, target.y, view, world);
}

/** Zona morta numa direção: a âncora só anda quando o alvo empurra a borda. */
function follow(anchor: number, target: number, half: number): number {
  if (target > anchor + half) return target - half;
  if (target < anchor - half) return target + half;
  return anchor;
}

/** Um passo fixo da câmera seguindo `target`; com `lock`, presa nessa faixa. */
export function stepCamera(
  prev: CameraState,
  target: Point,
  view: Size,
  world: Size,
  dt: number = FIXED_DT,
  cfg: CameraConfig = CAMERA,
  lock: CameraLock | null = null,
): CameraState {
  const half = cfg.deadZoneWidth / 2;
  const step = cfg.lookaheadSpeed * dt;
  let { anchor, offset } = prev;
  if (target.x > anchor + half) {
    anchor = target.x - half;
    offset = approach(offset, cfg.lookahead, step);
  } else if (target.x < anchor - half) {
    anchor = target.x + half;
    offset = approach(offset, -cfg.lookahead, step);
  }
  const anchorY = follow(prev.anchorY, target.y, cfg.deadZoneHeight / 2);
  // Ao travar, a câmera desliza até a faixa em vez de pular para ela.
  const slide = lock && {
    x: Math.min(lock.x, prev.scrollX + cfg.lockSpeed * dt),
    width: lock.width + Math.max(lock.x - prev.scrollX - cfg.lockSpeed * dt, 0),
  };
  return place(anchor, offset, anchorY, view, world, slide);
}
