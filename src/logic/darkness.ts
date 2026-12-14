import { DARKNESS, type DarknessConfig } from '../config/darkness';
import type { LevelObject, Point } from './level';
import type { Form } from './powerups';
import type { Box } from './tileCollision';

/**
 * Escuridão do Mundo 3 (F6d, aprovado: regiões no Tiled). Dentro de um retângulo `darkness`,
 * só aparece o que está perto de uma luz: o herói (mais forte na forma elétrica), as faíscas
 * e as lâmpadas (`lamp`). Fora das regiões, tudo aparece. Só muda o que se vê: nada aqui
 * altera colisão, inimigos ou dano. O HUD fica em outra cena e nunca escurece.
 */
export interface Darkness {
  readonly regions: readonly Box[];
  readonly lamps: readonly Point[];
}

export const NO_DARKNESS: Darkness = { regions: [], lamps: [] };

export interface Light {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** Retângulo da máscara escura, com a opacidade (de 0 a 1). */
export interface DarkRect extends Box {
  readonly alpha: number;
}

export function isDarknessObject(o: LevelObject): boolean {
  return o.type === 'darkness' || o.type === 'lamp';
}

/** Regiões escuras e lâmpadas. A lâmpada acende no centro do retângulo dela. */
export function parseDarkness(objects: readonly LevelObject[]): Darkness {
  const regions: Box[] = [];
  const lamps: Point[] = [];
  for (const o of objects) {
    if (o.type === 'darkness') {
      if (o.width <= 0 || o.height <= 0) {
        throw new Error('Mapa inválido: a região "darkness" precisa ter largura e altura');
      }
      regions.push({ x: o.x, y: o.y, width: o.width, height: o.height });
    } else if (o.type === 'lamp') {
      lamps.push({ x: o.x + o.width / 2, y: o.y + o.height / 2 });
    }
  }
  return { regions, lamps };
}

/** O ponto está dentro de alguma região escura? */
export function inDarkness(d: Darkness, x: number, y: number): boolean {
  return d.regions.some((r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height);
}

/** Luzes do momento: o herói, cada faísca e as lâmpadas. */
export function lightsFor(
  d: Darkness,
  hero: Box,
  form: Form,
  sparks: readonly Box[],
  c: DarknessConfig = DARKNESS,
): Light[] {
  const center = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const radius = form === 'electric' ? c.electricRadius : c.heroRadius;
  return [
    { ...center(hero), radius },
    ...sparks.map((s) => ({ ...center(s), radius: c.sparkRadius })),
    ...d.lamps.map((p) => ({ ...p, radius: c.lampRadius })),
  ];
}

/**
 * Quanto o ponto fica escuro: 0 (aparece) a 1 (preto). Fora das regiões é 0. Dentro, cada
 * luz clareia o seu círculo; na borda (`edge` px antes do raio) o escuro sobe em `steps`
 * degraus. Vale a luz mais forte no ponto.
 */
export function darknessAt(
  d: Darkness,
  lights: readonly Light[],
  x: number,
  y: number,
  c: DarknessConfig = DARKNESS,
): number {
  if (!inDarkness(d, x, y)) return 0;
  let dark = 1;
  for (const l of lights) {
    const dist = Math.hypot(x - l.x, y - l.y);
    const t = Math.min(Math.max((dist - (l.radius - c.edge)) / c.edge, 0), 1);
    dark = Math.min(dark, t);
    if (dark === 0) return 0;
  }
  const levels = c.steps + 1;
  return Math.ceil(dark * levels) / levels;
}

/**
 * Inimigo que cai do teto: aparece se algum ponto dele estiver a menos de `dropperReveal` px
 * da borda de uma luz (aprovado: a queda não é uma surpresa injusta). Fora do escuro, sempre.
 */
export function dropperRevealed(
  d: Darkness,
  lights: readonly Light[],
  box: Box,
  c: DarknessConfig = DARKNESS,
): boolean {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  if (!inDarkness(d, cx, cy)) return true;
  return lights.some((l) => {
    // Distância da luz ao ponto mais próximo da caixa.
    const nx = Math.min(Math.max(l.x, box.x), box.x + box.width);
    const ny = Math.min(Math.max(l.y, box.y), box.y + box.height);
    return Math.hypot(nx - l.x, ny - l.y) < l.radius + c.dropperReveal;
  });
}

/**
 * Máscara escura da área `view` (a tela), em células de `cell` px. Células vizinhas na mesma
 * linha com o mesmo escuro viram um retângulo só. Células claras ficam de fora.
 */
export function darknessRects(
  d: Darkness,
  lights: readonly Light[],
  view: Box,
  c: DarknessConfig = DARKNESS,
): DarkRect[] {
  const rects: DarkRect[] = [];
  if (d.regions.length === 0) return rects;
  const s = c.cell;
  const x0 = Math.floor(view.x / s) * s;
  const y0 = Math.floor(view.y / s) * s;
  for (let y = y0; y < view.y + view.height; y += s) {
    let run: { x: number; alpha: number } | null = null;
    const close = (end: number): void => {
      if (run && run.alpha > 0) {
        rects.push({ x: run.x, y, width: end - run.x, height: s, alpha: run.alpha });
      }
    };
    let x = x0;
    for (; x < view.x + view.width; x += s) {
      const alpha = darknessAt(d, lights, x + s / 2, y + s / 2, c);
      if (run && run.alpha === alpha) continue;
      close(x);
      run = { x, alpha };
    }
    close(x);
  }
  return rects;
}
