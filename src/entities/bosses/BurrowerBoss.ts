import { BOSSES, type BossesConfig } from '../../config/bosses';
import { stepsFor } from '../../logic/heroMotion';
import type { LevelObject } from '../../logic/level';
import { overlaps, type Box } from '../../logic/tileCollision';
import { centerX } from '../enemies/EnemyBase';
import type { BossPhase } from './HeavyBoss';

/**
 * Chefe que cava (F6f), sem Phaser. O retângulo do objeto no Tiled é a área dele: a base é o
 * chão, o topo é o teto. Só o pisão nas costas, quando ele está parado, conta. Cada acerto
 * passa para a fase de ataque seguinte:
 * 1 · anda pelo chão, sem atravessar o herói (vira ao encostar nele), e para de cabeça baixa;
 * 2 · anda, afunda, um aviso de poeira aparece embaixo do herói e ele irrompe ali, soltando
 *     duas pedras em arco; depois fica parado;
 * 3 · investida de parede a parede; ao bater, caem pedras do teto e ele fica tonto.
 */

/**
 * `walk`: andando. `rest`: parado de cabeça baixa (fases 1 e 2), a hora do pisão. `burrow`:
 * afundando. `under`: debaixo da terra. `warn`: poeira no ponto de saída. `erupt`: subindo.
 * `charge`: investida. `dizzy`: tonto, a hora do pisão. `hurt`: acabou de levar um acerto.
 * `defeated`: vencido, afundando devagar.
 */
export type BurrowerMode =
  | 'walk'
  | 'rest'
  | 'burrow'
  | 'under'
  | 'warn'
  | 'erupt'
  | 'charge'
  | 'dizzy'
  | 'hurt'
  | 'defeated';

/** Pedra: `wait` > 0 é uma pedra do teto ainda presa (só a sombra de aviso aparece). */
export interface Rock extends Box {
  readonly vx: number;
  readonly vy: number;
  readonly wait: number;
}

export interface BurrowerBoss extends Box {
  readonly behavior: 'burrower';
  readonly creature: string;
  readonly active: boolean;
  readonly mode: BurrowerMode;
  readonly modeSteps: number;
  readonly hits: number;
  readonly dir: 1 | -1;
  /** A área: x e largura em px, o y do chão e o do teto. */
  readonly area: {
    readonly x: number;
    readonly width: number;
    readonly floor: number;
    readonly ceiling: number;
  };
  readonly rocks: readonly Rock[];
}

export function createBurrowerBoss(
  creature: string,
  o: LevelObject,
  c: BossesConfig = BOSSES,
): BurrowerBoss {
  const { width, height } = c.burrower;
  if (o.width < 3 * width || o.height < 3 * height) {
    throw new Error(`Mapa inválido: a área do chefe "${creature}" é pequena demais`);
  }
  const floor = o.y + o.height;
  return {
    behavior: 'burrower',
    creature,
    x: o.x + o.width - width,
    y: floor - height,
    width,
    height,
    active: false,
    mode: 'walk',
    modeSteps: 0,
    hits: 0,
    dir: -1,
    area: { x: o.x, width: o.width, floor, ceiling: o.y },
    rocks: [],
  };
}

export function burrowerPhase(boss: BurrowerBoss, c: BossesConfig = BOSSES): BossPhase {
  return Math.min(boss.hits + 1, c.hits) as BossPhase;
}

export function canStompBurrower(boss: BurrowerBoss): boolean {
  return boss.active && (boss.mode === 'rest' || boss.mode === 'dizzy');
}

/** Debaixo da terra (ou já vencido) não há corpo: não machuca nem bloqueia faíscas. */
export function burrowerBody(boss: BurrowerBoss): Box | null {
  const hidden = ['under', 'warn', 'defeated'].includes(boss.mode);
  return boss.active && !hidden ? boss : null;
}

export function burrowerHarms(boss: BurrowerBoss): boolean {
  return burrowerBody(boss) !== null && boss.mode !== 'hurt';
}

/** Pedras que machucam: as que já estão caindo (as do teto ainda presas, não). */
export function fallingRocks(boss: BurrowerBoss): Rock[] {
  return boss.rocks.filter((r) => r.wait <= 0);
}

export function hitBurrower(boss: BurrowerBoss, c: BossesConfig = BOSSES): BurrowerBoss {
  const hits = boss.hits + 1;
  return { ...boss, hits, mode: hits >= c.hits ? 'defeated' : 'hurt', modeSteps: 0, rocks: [] };
}

export function isBurrowerCleared(
  boss: BurrowerBoss,
  dt: number,
  c: BossesConfig = BOSSES,
): boolean {
  return boss.mode === 'defeated' && boss.modeSteps >= stepsFor(c.defeatTime, dt);
}

function enter(
  boss: BurrowerBoss,
  mode: BurrowerMode,
  changes: Partial<BurrowerBoss> = {},
): BurrowerBoss {
  return { ...boss, ...changes, mode, modeSteps: 0 };
}

function stepRocks(boss: BurrowerBoss, dt: number, c: BossesConfig): Rock[] {
  const { area } = boss;
  return boss.rocks
    .map((r) => {
      if (r.wait > 0) return { ...r, wait: r.wait - 1 };
      const vy = r.vy + c.rock.gravity * dt;
      return { ...r, x: r.x + r.vx * dt, y: r.y + vy * dt, vy };
    })
    .filter((r) => r.y + r.height < area.floor && r.x + r.width > area.x)
    .filter((r) => r.x < area.x + area.width);
}

function arcRocks(boss: BurrowerBoss, c: BossesConfig): Rock[] {
  const { size, arcSpeedX, arcSpeedY } = c.rock;
  const y = boss.y - size;
  return [
    { x: boss.x, y, width: size, height: size, vx: -arcSpeedX, vy: -arcSpeedY, wait: 0 },
    {
      x: boss.x + boss.width - size,
      y,
      width: size,
      height: size,
      vx: arcSpeedX,
      vy: -arcSpeedY,
      wait: 0,
    },
  ];
}

/** Pedras do teto em volta do herói, cada uma com a sombra de aviso antes de cair. */
export function ceilingRocks(
  boss: BurrowerBoss,
  heroX: number,
  dt: number,
  c: BossesConfig = BOSSES,
): Rock[] {
  const { size, ceilingCount, ceilingGap, ceilingWarn } = c.rock;
  const { area } = boss;
  const wait = stepsFor(ceilingWarn, dt);
  return Array.from({ length: ceilingCount }, (_, i) => {
    const center = heroX + (i - (ceilingCount - 1) / 2) * ceilingGap;
    const x = Math.min(Math.max(center - size / 2, area.x), area.x + area.width - size);
    return { x, y: area.ceiling, width: size, height: size, vx: 0, vy: 0, wait };
  });
}

/**
 * Anda na direção `dir`. Ao chegar na borda da área, para nela (`wall`). Se o próximo passo
 * entraria no herói ao lado (não em cima), não anda e vira (`blocked`).
 */
function move(
  boss: BurrowerBoss,
  speed: number,
  hero: Box,
  dt: number,
): { x: number; wall: boolean; blocked: boolean } {
  const { area } = boss;
  const min = area.x;
  const max = area.x + area.width - boss.width;
  const x = Math.min(Math.max(boss.x + boss.dir * speed * dt, min), max);
  const onTop = hero.y + hero.height <= boss.y + 1;
  const ahead = boss.dir > 0 ? centerX(hero) > centerX(boss) : centerX(hero) < centerX(boss);
  if (!onTop && ahead && overlaps({ ...boss, x }, hero)) {
    return { x: boss.x, wall: false, blocked: true };
  }
  return { x, wall: x === min || x === max, blocked: false };
}

/** Um passo fixo do chefe que cava. `hero` é a caixa do herói. */
export function stepBurrowerBoss(
  boss: BurrowerBoss,
  hero: Box,
  dt: number,
  c: BossesConfig = BOSSES,
): BurrowerBoss {
  if (!boss.active) return boss;
  const b = c.burrower;
  const phase = burrowerPhase(boss, c);
  const elapsed = (time: number) => boss.modeSteps + 1 >= stepsFor(time, dt);
  const heroX = centerX(hero);
  const toward: 1 | -1 = heroX < centerX(boss) ? -1 : 1;
  const next: BurrowerBoss = {
    ...boss,
    modeSteps: boss.modeSteps + 1,
    rocks: stepRocks(boss, dt, c),
  };
  const top = boss.area.floor - boss.height;

  switch (boss.mode) {
    case 'walk': {
      const m = move(boss, b.walkSpeed, hero, dt);
      let dir = boss.dir;
      if (m.blocked) dir = boss.dir > 0 ? -1 : 1;
      else if (m.wall) dir = m.x === boss.area.x ? 1 : -1;
      const walked = { ...next, x: m.x, dir };
      if (!elapsed(phase === 2 ? b.walkTimeDig : b.walkTime)) return walked;
      return phase === 2 ? enter(walked, 'burrow') : enter(walked, 'rest');
    }
    case 'rest':
      return elapsed(b.restTime) ? enter(next, 'walk', { dir: toward }) : next;
    case 'burrow': {
      const y = boss.y + b.digSpeed * dt;
      if (y >= boss.area.floor) return enter(next, 'under', { y: boss.area.floor });
      return { ...next, y };
    }
    case 'under': {
      if (!elapsed(b.underTime)) return next;
      // Marca o ponto de saída embaixo do herói; daqui em diante ele não muda mais.
      const max = boss.area.x + boss.area.width - boss.width;
      const x = Math.min(Math.max(heroX - boss.width / 2, boss.area.x), max);
      return enter(next, 'warn', { x, dir: toward });
    }
    case 'warn':
      return elapsed(b.warnTime) ? enter(next, 'erupt') : next;
    case 'erupt': {
      const y = boss.y - b.eruptSpeed * dt;
      if (y > top) return { ...next, y };
      const up = { ...next, y: top };
      return enter(up, 'rest', { rocks: [...up.rocks, ...arcRocks(up, c)] });
    }
    case 'charge': {
      const m = move(boss, b.chargeSpeed, hero, dt);
      if (m.wall) {
        const hit = {
          ...next,
          x: m.x,
          rocks: [...next.rocks, ...ceilingRocks(boss, heroX, dt, c)],
        };
        return enter(hit, 'dizzy');
      }
      if (m.blocked) return { ...next, dir: boss.dir > 0 ? -1 : 1 };
      return { ...next, x: m.x };
    }
    case 'dizzy': {
      if (!elapsed(b.dizzyTime)) return next;
      const middle = boss.area.x + boss.area.width / 2;
      return enter(next, 'charge', { dir: centerX(boss) < middle ? 1 : -1 });
    }
    case 'hurt': {
      if (!elapsed(c.hurtTime)) return next;
      // Se levou o acerto no meio da investida, a próxima vai para longe da parede mais perto.
      const middle = boss.area.x + boss.area.width / 2;
      const away: 1 | -1 = centerX(boss) < middle ? 1 : -1;
      return phase === 3
        ? enter(next, 'charge', { dir: away })
        : enter(next, 'walk', { dir: toward });
    }
    case 'defeated':
      return {
        ...next,
        rocks: [],
        y: Math.min(boss.y + b.sinkSpeed * dt, boss.area.floor),
      };
  }
}
