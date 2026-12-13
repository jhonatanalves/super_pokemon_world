import { describe, expect, it } from 'vitest';
import { CAMERA } from '../src/config/camera';
import { ENEMIES } from '../src/config/enemies';
import { GAME_CONFIG } from '../src/config/game';
import { PHYSICS } from '../src/config/physics';
import { canBeStomped } from '../src/entities/enemies/Enemy';
import { createLeaper, stepLeaper, type LeaperEnemy } from '../src/entities/enemies/LeaperEnemy';
import { createCamera, stepCamera } from '../src/logic/camera';
import { heroBox } from '../src/logic/heroBody';
import { NO_CONTACTS, NO_INPUT, stepsFor, type HeroInput } from '../src/logic/heroMotion';
import { LEVEL_LAYERS, parseLevel } from '../src/logic/level';
import { currentAt } from '../src/logic/water';
import { asciiLevel, tileObject } from './helpers/asciiLevel';
import { makeWorld, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const DT = 1 / PHYSICS.stepsPerSecond;
const LEFT: HeroInput = { ...NO_INPUT, left: true };
const RIGHT: HeroInput = { ...NO_INPUT, right: true };

describe('F6a · correnteza', () => {
  // Rio de 4 tiles de fundo com correnteza para a direita.
  const RIVER = [
    'S...................',
    '>>>>>>>>>>>>>>>>>>>>',
    '>>>>>>>>>>>>>>>>>>>>',
    '>>>>>>>>>>>>>>>>>>>>',
    '>>>>>>>>>>>>>>>>>>>>',
    '####################',
  ];

  it('o tile do Tiled lê "current" left/right e recusa outro valor', () => {
    const map = (current: unknown): Record<string, unknown> => ({
      orientation: 'orthogonal',
      infinite: false,
      width: 1,
      height: 2,
      tilewidth: T,
      tileheight: T,
      layers: [
        { name: LEVEL_LAYERS.background, type: 'tilelayer', data: [0, 0] },
        { name: LEVEL_LAYERS.terrain, type: 'tilelayer', data: [0, 1] },
        {
          name: LEVEL_LAYERS.objects,
          type: 'objectgroup',
          objects: [{ type: 'spawn', x: 8, y: 16 }],
        },
      ],
      tilesets: [
        {
          firstgid: 1,
          name: 'mini',
          tiles: [
            {
              id: 0,
              properties: [
                { name: 'shape', type: 'string', value: 'water' },
                { name: 'current', type: 'string', value: current },
              ],
            },
          ],
        },
      ],
    });
    expect(parseLevel(map('left'), T).terrain[1][0]).toEqual({ kind: 'water', current: -1 });
    expect(parseLevel(map('right'), T).terrain[1][0]).toEqual({ kind: 'water', current: 1 });
    expect(() => parseLevel(map('up'), T)).toThrow(/current/);
  });

  it('só vale na água com correnteza, sob o centro do corpo', () => {
    const level = asciiLevel(['S.~>', '####']);
    const box = (col: number) => ({ x: col * T, y: 0, width: T, height: T });
    expect(currentAt(level, box(0))).toBe(0);
    expect(currentAt(level, box(2))).toBe(0);
    expect(currentAt(level, box(3))).toBe(1);
  });

  it('parado, o herói é levado na velocidade da correnteza', () => {
    const sim = new WorldSim(makeWorld(RIVER));
    sim.placeHero(2 * T, 3 * T);
    sim.step(NO_INPUT);
    const x0 = sim.world.hero.x;
    sim.hold(NO_INPUT, stepsFor(1));
    expect(sim.world.hero.x - x0).toBeCloseTo(PHYSICS.currentSpeed, 0);
    // A correnteza não entra na velocidade do herói: soltar a seta não guarda embalo.
    expect(sim.world.hero.motion.vx).toBe(0);
  });

  it('a favor vai mais rápido; contra, avança devagar, mas avança', () => {
    const run = (input: HeroInput): number => {
      const sim = new WorldSim(makeWorld(RIVER));
      sim.placeHero(10 * T, 3 * T);
      sim.hold(input, stepsFor(0.5));
      const x0 = sim.world.hero.x;
      sim.hold(input, stepsFor(1));
      return sim.world.hero.x - x0;
    };
    expect(run(RIGHT)).toBeCloseTo(PHYSICS.swimSpeed + PHYSICS.currentSpeed, 0);
    const against = run(LEFT);
    expect(against).toBeLessThan(0);
    expect(-against).toBeCloseTo(PHYSICS.swimSpeed - PHYSICS.currentSpeed, 0);
  });

  it('não empurra para dentro da parede nem quem está fora da água', () => {
    const sim = new WorldSim(makeWorld(['S....#', '>>>>>#', '>>>>>#', '######']));
    sim.placeHero(3 * T, 2 * T);
    sim.hold(NO_INPUT, stepsFor(2));
    expect(sim.world.hero.x + T).toBe(5 * T);
    const dry = new WorldSim(makeWorld(['S.....', '######']));
    dry.hold(NO_INPUT, stepsFor(1));
    expect(dry.world.hero.x).toBe(dry.world.collision.spawn.x - T / 2);
  });
});

describe('F6a · câmera vertical', () => {
  const VIEW = { width: 256, height: 224 };
  const TALL = { width: 1024, height: 448 };

  it('o herói sobe e desce dentro da zona morta sem a câmera mexer', () => {
    let cam = createCamera({ x: 128, y: 224 }, VIEW, TALL);
    const start = cam.scrollY;
    for (const dy of [-CAMERA.deadZoneHeight / 2, CAMERA.deadZoneHeight / 2, 0]) {
      cam = stepCamera(cam, { x: 128, y: 224 + dy }, VIEW, TALL);
      expect(cam.scrollY).toBe(start);
    }
  });

  it('passando da borda, a câmera segue e fica dentro da fase', () => {
    let cam = createCamera({ x: 128, y: 224 }, VIEW, TALL);
    cam = stepCamera(cam, { x: 128, y: 224 + CAMERA.deadZoneHeight / 2 + 10 }, VIEW, TALL);
    expect(cam.scrollY).toBe(createCamera({ x: 128, y: 224 }, VIEW, TALL).scrollY + 10);
    for (let y = 224; y <= 448; y += 4) cam = stepCamera(cam, { x: 128, y }, VIEW, TALL);
    expect(cam.scrollY).toBe(TALL.height - VIEW.height);
    for (let y = 448; y >= 0; y -= 4) cam = stepCamera(cam, { x: 128, y }, VIEW, TALL);
    expect(cam.scrollY).toBe(0);
  });

  it('no fundo da fase, subir um pouco não arrasta a câmera', () => {
    let cam = createCamera({ x: 128, y: 440 }, VIEW, TALL);
    expect(cam.scrollY).toBe(TALL.height - VIEW.height);
    cam = stepCamera(cam, { x: 128, y: 440 - 8 }, VIEW, TALL);
    expect(cam.scrollY).toBe(TALL.height - VIEW.height);
  });

  it('com 1 tela de altura, continua parada', () => {
    let cam = createCamera({ x: 128, y: 200 }, VIEW, { width: 1024, height: 224 });
    for (let y = 200; y >= 0; y -= 8) {
      cam = stepCamera(cam, { x: 128, y }, VIEW, { width: 1024, height: 224 });
      expect(cam.scrollY).toBe(0);
    }
  });
});

describe('F6a · Magikarp (leaper)', () => {
  const c = ENEMIES.leaper;
  const LAKE = [
    'S...................',
    '....................',
    '....................',
    '....................',
    '....................',
    '~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~',
    '####################',
  ];
  const level = asciiLevel(LAKE);
  const ctx = { level, hero: { x: 0, y: 0, width: T, height: T }, dt: DT };
  const fresh = (): LeaperEnemy => ({
    ...createLeaper(1, 'magikarp', { x: 10 * T, y: 7 * T }),
    active: true,
  });

  function run(e: LeaperEnemy, steps: number): LeaperEnemy[] {
    const out: LeaperEnemy[] = [];
    for (let i = 0; i < steps; i++) out.push((e = stepLeaper(e, ctx)));
    return out;
  }

  it('nada de um lado para o outro sem passar do alcance, na mesma altura', () => {
    const e = fresh();
    const path = run(e, stepsFor(c.swimTime) - 2);
    expect(path.every((p) => p.state === 'swim' && p.y === e.y)).toBe(true);
    // Vira no passo seguinte ao que passa do alcance: no máximo 1 passo além.
    const limit = c.range + c.swimSpeed * DT + 1e-9;
    expect(path.every((p) => Math.abs(p.x - e.homeX) <= limit)).toBe(true);
    expect(new Set(path.map((p) => p.dir)).size).toBe(2);
  });

  it('a cada swimTime salta em arco: sobe, desce e volta à altura de onde saiu', () => {
    const e = fresh();
    const path = run(e, stepsFor(c.swimTime) + stepsFor(2));
    const leap = path.filter((p) => p.state === 'leap');
    expect(path[stepsFor(c.swimTime) - 1].state).toBe('leap');
    // Arco: sai da água, passa da superfície (linha 5) e cai de volta.
    const apex = Math.min(...leap.map((p) => p.y));
    expect(apex + c.height).toBeLessThan(5 * T);
    expect(apex).toBeCloseTo(e.y - (c.leapSpeedY * c.leapSpeedY) / (2 * c.gravity), -1);
    const xs = leap.map((p) => p.x);
    expect(xs.every((x, i) => i === 0 || x !== xs[i - 1])).toBe(true);
    const back = path[path.length - 1];
    expect(back.state).toBe('swim');
    expect(back.y).toBe(e.y);
  });

  it('só pode ser pisado no salto', () => {
    const e = fresh();
    expect(canBeStomped(e)).toBe(false);
    const leaping = run(e, stepsFor(c.swimTime)).pop()!;
    expect(leaping.state).toBe('leap');
    expect(canBeStomped(leaping)).toBe(true);
  });

  it('na fase: pisão no salto derrota; na água, encostar machuca', () => {
    const fish = tileObject('magikarp', 4, 6);
    const sim = new WorldSim(makeWorld(LAKE, [fish]));
    sim.world = { ...sim.world, power: { form: 'big', starSteps: 0 } };
    // Herói nadando em cima do peixe: toma dano.
    sim.placeHero(4 * T, 6 * T - 4);
    expect(sim.until(NO_INPUT, (w) => w.power.form !== 'big', stepsFor(1))).toBe(true);
    expect(sim.world.enemies[0].state).toBe('swim');
  });

  it('na fase: o pisão no salto derrota o peixe', () => {
    const sim = new WorldSim(makeWorld(LAKE, [tileObject('magikarp', 10, 6)]));
    const fish = (): LeaperEnemy => sim.world.enemies[0] as LeaperEnemy;
    // Espera o topo do salto e põe o herói caindo logo acima dele.
    sim.until(NO_INPUT, () => fish().state === 'leap' && fish().vy >= 0, stepsFor(c.swimTime + 1));
    const f = fish();
    sim.placeHero(f.x, f.y - T - 2);
    sim.world = {
      ...sim.world,
      hero: {
        ...sim.world.hero,
        contacts: NO_CONTACTS,
        motion: { ...sim.world.hero.motion, state: 'fall', vy: 200 },
      },
    };
    sim.until(NO_INPUT, (w) => w.enemies.length === 0 || w.enemies[0].state === 'dead', 4);
    expect(sim.world.enemies.length === 0 || sim.world.enemies[0].state === 'dead').toBe(true);
    expect(sim.world.hero.motion.vy).toBeLessThan(0);
  });

  it('o peixe não sai do mapa nem fica preso: depois de muitos saltos continua no lago', () => {
    let e = fresh();
    for (let i = 0; i < stepsFor(30); i++) e = stepLeaper(e, ctx);
    expect(e.x).toBeGreaterThanOrEqual(0);
    expect(e.x + e.width).toBeLessThanOrEqual(level.width);
    expect(e.y).toBeLessThan(level.height);
  });
});

describe('F6a · natação (testes do Mundo 2)', () => {
  it('o herói nada sem afundar além do limite', () => {
    const sim = new WorldSim(makeWorld(['S...', '~~~~', '~~~~', '~~~~', '~~~~', '~~~~', '####']));
    sim.hold(NO_INPUT, stepsFor(0.5));
    const vys = sim.hold(NO_INPUT, stepsFor(2)).map((w) => w.hero.motion.vy);
    expect(Math.max(...vys)).toBeLessThanOrEqual(PHYSICS.swimMaxFall);
    expect(heroBox(sim.world.hero).y + T).toBeLessThanOrEqual(6 * T);
  });
});
