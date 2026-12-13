import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../src/config/assets';
import { ENEMIES } from '../src/config/enemies';
import { GAME_CONFIG } from '../src/config/game';
import { stepsFor } from '../src/logic/heroMotion';
import { NO_INPUT } from '../src/logic/heroMotion';
import { parseLevel, tileAt } from '../src/logic/level';
import { newSession } from '../src/logic/session';
import { isWaterAt } from '../src/logic/water';
import { createWorld } from '../src/logic/world';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const url = new URL('../public/assets/levels/test-f6a.json', import.meta.url);
const level = parseLevel(JSON.parse(readFileSync(url, 'utf-8')), T);
const { world, errors } = createWorld(level, CONTENT, newSession());

describe('fase de teste da F6a (água)', () => {
  it('carrega sem erros, tem 2 telas de altura e está no ASSETS', () => {
    expect(errors).toEqual([]);
    expect(level.height).toBe(2 * GAME_CONFIG.height);
    expect(ASSETS.levels[ASSETS.testLevel]).toBe('assets/levels/test-f6a.json');
  });

  it('tem correnteza nos dois sentidos, o Lapras e a fita', () => {
    const currents = new Set(
      level.terrain.flat().map((t) => (t.kind === 'water' ? t.current : 'x')),
    );
    expect(currents.has(1)).toBe(true);
    expect(currents.has(-1)).toBe(true);
    expect(world.mounts.length).toBe(1);
    expect(world.goal).not.toBeNull();
  });

  it('cada Magikarp nasce na água e o salto dele sai da água', () => {
    const fish = world.enemies.filter((e) => e.behavior === 'leaper');
    expect(fish.length).toBeGreaterThanOrEqual(3);
    const c = ENEMIES.leaper;
    const apex = (c.leapSpeedY * c.leapSpeedY) / (2 * c.gravity);
    for (const f of fish) {
      expect(isWaterAt(level, f.x + f.width / 2, f.y + f.height / 2)).toBe(true);
      expect(isWaterAt(level, f.x + f.width / 2, f.y + f.height - apex)).toBe(false);
    }
  });

  it('o herói (sem inimigos) atravessa nadando e chega à fita', () => {
    const sim = new WorldSim({ ...world, enemies: [] });
    let jump = false;
    let n = 0;
    for (let i = 0; i < stepsFor(90) && !sim.world.clear; i++) {
      const h = sim.world.hero;
      if (h.motion.state === 'swim') {
        // Braçadas: aperta e solta.
        jump = n++ % 12 < 6;
      } else {
        const ahead = Math.floor((h.x + GAME_CONFIG.heroWidth + 6) / T);
        const feet = Math.floor((h.y + h.height) / T);
        const wants = h.contacts.wallRight || tileAt(level, ahead, feet).kind === 'empty';
        jump = h.contacts.ground ? !jump && wants : jump && h.motion.vy < 0;
      }
      sim.step({ ...NO_INPUT, right: true, jump });
      expect(sim.world.hero.motion.state).not.toBe('dead');
    }
    expect(sim.eventsOf('level-complete').length).toBe(1);
  });
});
