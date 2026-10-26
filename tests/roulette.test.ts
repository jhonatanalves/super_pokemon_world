import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import worldsJson from '../src/content/worlds.json';
import { ASSETS } from '../src/config/assets';
import { GAME_CONFIG } from '../src/config/game';
import { ROULETTE } from '../src/config/goal';
import { RULES } from '../src/config/rules';
import { canExitLevel, newGame, returnFromLevel } from '../src/logic/game';
import { NO_INPUT, stepsFor, type HeroInput } from '../src/logic/heroMotion';
import { parseLevel } from '../src/logic/level';
import { createMenu, moveMenu, selectedOption } from '../src/logic/menu';
import {
  countLines,
  createRoulette,
  isRouletteDone,
  roulettePrize,
  stepRoulette,
  symbolAt,
  type Roulette,
} from '../src/logic/roulette';
import { newSession } from '../src/logic/session';
import { exitKey, parseWorlds } from '../src/logic/worldMap';
import { createWorld, type World } from '../src/logic/world';
import { CONTENT, WorldSim } from './helpers/world';

const T = GAME_CONFIG.tileSize;
const WORLDS = parseWorlds(worldsJson, Object.keys(ASSETS.levels));
const CYCLE = stepsFor(ROULETTE.cycleTime);
const JUMP: HeroInput = { ...NO_INPUT, jump: true };

/** Blocos da roleta em 3x3, nas colunas e linhas dadas. */
const grid = (cols = [5, 8, 11], rows = [3, 6, 9]) =>
  rows.flatMap((row) =>
    cols.map((col) => ({ col, row, kind: 'roulette' as const, content: null, bumpSteps: 0 })),
  );

const stopAll = (r: Roulette, symbols: number[]): Roulette => ({
  ...r,
  cells: r.cells.map((c, i) => ({ ...c, symbol: symbols[i] })),
});

describe('roleta 3x3 (F5c)', () => {
  it('9 blocos em 3 linhas e 3 colunas, numerados em ordem de leitura', () => {
    const roulette = createRoulette(grid())!;
    expect(roulette.cells.map((c) => [c.index, c.col, c.row])).toEqual([
      [0, 5, 3],
      [1, 8, 3],
      [2, 11, 3],
      [3, 5, 6],
      [4, 8, 6],
      [5, 11, 6],
      [6, 5, 9],
      [7, 8, 9],
      [8, 11, 9],
    ]);
    expect(roulette.cells.every((c) => c.symbol === null)).toBe(true);
  });

  it('sem blocos de roleta, não há roleta; fora de 3x3, é erro', () => {
    expect(createRoulette([])).toBeNull();
    expect(() => createRoulette(grid().slice(1))).toThrow(/9 blocos/);
    expect(() => createRoulette(grid([1, 2, 3, 4], [1, 2]).slice(0, 8).concat(grid()[0]))).toThrow(
      /9 blocos/,
    );
  });

  it('cada bloco troca de item a cada cycleTime, e os vizinhos mostram itens diferentes', () => {
    const [first, second] = createRoulette(grid())!.cells;
    const n = ROULETTE.symbols.length;
    expect(symbolAt(first, 0)).toBe(0);
    expect(symbolAt(first, CYCLE)).toBe(1 % n);
    expect(symbolAt(first, n * CYCLE)).toBe(0);
    for (let s = 0; s < n * CYCLE; s++) expect(symbolAt(first, s)).not.toBe(symbolAt(second, s));
  });

  it('conta as linhas de 3 iguais: linhas, colunas e diagonais', () => {
    expect(countLines([0, 0, 0, 0, 0, 0, 0, 0, 0])).toBe(8);
    expect(countLines([1, 1, 1, 0, 2, 0, 2, 0, 2])).toBe(1);
    expect(countLines([2, 0, 1, 0, 2, 1, 0, 1, 2])).toBe(1);
    expect(countLines([0, 1, 2, 1, 2, 0, 2, 0, 1])).toBe(1);
    expect(countLines([0, 1, 0, 1, 0, 1, 1, 0, 1])).toBe(0);
    expect(countLines([0, 0, 0, null, null, null, null, null, null])).toBe(1);
  });

  it('a cabeçada para o bloco no item que ele mostra; bater de novo não muda', () => {
    let roulette = createRoulette(grid())!;
    const cell = { col: 8, row: 6 };
    const steps = 2 * CYCLE;
    const expected = symbolAt(roulette.cells[4], steps);
    roulette = stepRoulette(roulette, cell, steps).roulette;
    expect(roulette.cells[4].symbol).toBe(expected);
    const again = stepRoulette(roulette, cell, steps + CYCLE);
    expect(again.roulette).toBe(roulette);
    expect(stepRoulette(roulette, { col: 1, row: 1 }, steps).roulette).toBe(roulette);
  });

  it('parado o último bloco, conta as linhas uma vez e acaba depois de resultTime', () => {
    const symbols = [0, 0, 0, 1, 2, 1, 2, 1, 2];
    let roulette = stopAll(createRoulette(grid())!, symbols);
    roulette = {
      ...roulette,
      cells: roulette.cells.map((c, i) => (i === 8 ? { ...c, symbol: null } : c)),
    };
    const steps = (2 - symbolAt(roulette.cells[8], 0)) * CYCLE;
    const last = stepRoulette(roulette, { col: 11, row: 9 }, steps);
    expect(last.finished).toBe(true);
    expect(last.roulette.lines).toBe(1);
    roulette = last.roulette;
    for (let i = 0; i < stepsFor(ROULETTE.resultTime) - 1; i++) {
      const next = stepRoulette(roulette, null, steps);
      expect(next.finished).toBe(false);
      roulette = next.roulette;
    }
    expect(isRouletteDone(roulette)).toBe(false);
    roulette = stepRoulette(roulette, null, steps).roulette;
    expect(isRouletteDone(roulette)).toBe(true);
    expect(roulettePrize(3)).toBe(3 * ROULETTE.livesPerLine);
  });
});

const BONUS = parseLevel(
  JSON.parse(readFileSync(new URL('../public/assets/levels/bonus.json', import.meta.url), 'utf-8')),
  T,
);

/** Sala da roleta com o herói em pé com os pés em `feetY`, centrado na coluna `col`. */
function standingAt(world: World, col: number, feetY: number): WorldSim {
  const sim = new WorldSim(world);
  sim.placeHero(col * T, feetY - world.hero.height);
  sim.until(NO_INPUT, (w) => w.hero.contacts.ground, stepsFor(1));
  return sim;
}

describe('sala da roleta (bonus.json)', () => {
  const built = createWorld(BONUS, CONTENT, newSession());

  it('carrega sem erros, com 1 tela e a roleta 3x3', () => {
    expect(built.errors).toEqual([]);
    expect(BONUS.width).toBe(GAME_CONFIG.width);
    expect(built.world.roulette?.cells).toHaveLength(9);
    expect(built.world.goal).toBeNull();
  });

  it('cada bloco é parado por uma cabeçada de quem está em pé logo abaixo dele', () => {
    for (const cell of built.world.roulette!.cells) {
      // Embaixo de cada bloco: o chão (linha de baixo) ou o bloco da linha de baixo.
      const below = cell.row === 9 ? 12 * T : (cell.row + 3) * T;
      const sim = standingAt(built.world, cell.col, below);
      sim.step(NO_INPUT);
      sim.until(JUMP, (w) => w.roulette!.cells[cell.index].symbol !== null, stepsFor(1));
      expect(sim.world.roulette!.cells[cell.index].symbol, `bloco ${cell.index}`).not.toBeNull();
    }
  });

  it('parar o último bloco soma as vidas das linhas e avisa o HUD', () => {
    const start = built.world;
    const roulette = stopAll(start.roulette!, [0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const lastOpen = {
      ...roulette,
      cells: roulette.cells.map((c, i) => (i === 7 ? { ...c, symbol: null } : c)),
    };
    // Espera o bloco do meio de baixo mostrar o mesmo item dos outros e bate nele.
    const steps =
      ((ROULETTE.symbols.length - (7 % ROULETTE.symbols.length)) % ROULETTE.symbols.length) * CYCLE;
    const sim = standingAt({ ...start, roulette: lastOpen, steps }, 8, 12 * T);
    sim.world = { ...sim.world, steps };
    sim.step(JUMP);
    sim.until(JUMP, (w) => w.roulette!.doneSteps !== null, stepsFor(1));
    const [event] = sim.eventsOf('roulette-finished');
    // Todos iguais: as 8 linhas.
    expect(event.lines).toBe(8);
    expect(sim.world.roulette!.lines).toBe(8);
    expect(event.lives).toBe(RULES.startLives + roulettePrize(event.lines));
    expect(sim.world.session.lives).toBe(event.lives);
  });
});

describe('roleta no fluxo do jogo (F5c)', () => {
  const at = { ...newGame(WORLDS), node: '1-1' };

  it('a fita que chega a 100 estrelas leva à roleta e gasta as 100', () => {
    const session = { ...newSession(), stars: RULES.starsForBonus + 20 };
    const back = returnFromLevel(WORLDS, at, { kind: 'clear', exit: 'normal', session });
    expect(back.bonus).toBe(true);
    expect(back.state.session.stars).toBe(20);
    expect(back.opened).toEqual(['1-1>1-2']);
  });

  it('com menos de 100, não', () => {
    const session = { ...newSession(), stars: RULES.starsForBonus - 1 };
    const back = returnFromLevel(WORLDS, at, { kind: 'clear', exit: 'normal', session });
    expect(back.bonus).toBe(false);
    expect(back.state.session.stars).toBe(RULES.starsForBonus - 1);
  });

  it('voltar sem vencer (fim da roleta, sair pela pausa) guarda a sessão e não abre nada', () => {
    const session = { ...newSession(), lives: 9, form: 'big', checkpoint: true } as const;
    const back = returnFromLevel(WORLDS, at, { kind: 'back', session });
    expect(back.state.session).toEqual({ ...session, checkpoint: false });
    expect(back).toMatchObject({ opened: [], gameOver: false, bonus: false });
    expect(back.state.cleared).toEqual([]);
  });

  it('só se sai pela pausa de uma fase já vencida', () => {
    expect(canExitLevel(at)).toBe(false);
    expect(canExitLevel({ ...at, cleared: [exitKey('1-1', 'secret')] })).toBe(true);
  });
});

describe('menu', () => {
  it('as setas andam entre as opções, dando a volta nas pontas', () => {
    let menu = createMenu(['continue', 'save', 'exit'] as const);
    expect(selectedOption(menu)).toBe('continue');
    menu = moveMenu(menu, -1);
    expect(selectedOption(menu)).toBe('exit');
    menu = moveMenu(moveMenu(menu, 1), 1);
    expect(selectedOption(menu)).toBe('save');
    expect(() => createMenu([])).toThrow();
  });
});
