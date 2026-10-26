import { ROULETTE, type RouletteConfig } from '../config/goal';
import { FIXED_DT } from '../config/physics';
import type { Block } from './blocks';
import { stepsFor } from './heroMotion';
import type { Cell } from './tileCollision';

/**
 * Roleta 3x3 das 100 estrelas (F5c, como no SMW), sem Phaser. Os 9 blocos da sala trocam de
 * item sozinhos; a cabeçada para o bloco no item que ele mostra. Parados os 9, cada linha de
 * 3 iguais (linhas, colunas e diagonais) dá vidas.
 */

/** Bloco da roleta: `index` de 0 a 8, em ordem de leitura; `symbol` null enquanto gira. */
export interface RouletteCell extends Cell {
  readonly index: number;
  readonly symbol: number | null;
}

export interface Roulette {
  readonly cells: readonly RouletteCell[];
  /** Passos desde que o último bloco parou; null enquanto algum gira. */
  readonly doneSteps: number | null;
  /** Linhas de 3 iguais, contadas quando o último bloco para. */
  readonly lines: number;
}

const SIDE = 3;

/** As 8 linhas da grade: 3 linhas, 3 colunas e 2 diagonais (pelos índices). */
export const ROULETTE_LINES: readonly (readonly number[])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** A roleta da sala, a partir dos blocos `roulette`; null se a fase não tem roleta. */
export function createRoulette(blocks: readonly Block[]): Roulette | null {
  const found = blocks.filter((b) => b.kind === 'roulette');
  if (found.length === 0) return null;
  const sorted = (values: number[]): number[] => [...new Set(values)].sort((a, b) => a - b);
  const cols = sorted(found.map((b) => b.col));
  const rows = sorted(found.map((b) => b.row));
  const cells = found
    .map((b) => ({
      col: b.col,
      row: b.row,
      index: rows.indexOf(b.row) * SIDE + cols.indexOf(b.col),
      symbol: null,
    }))
    .sort((a, b) => a.index - b.index);
  const complete = cells.length === SIDE * SIDE && cells.every((c, i) => c.index === i);
  if (!complete || cols.length !== SIDE || rows.length !== SIDE) {
    throw new Error('Mapa inválido: a roleta precisa de 9 blocos em 3 linhas e 3 colunas');
  }
  return { cells, doneSteps: null, lines: 0 };
}

/** Item que o bloco mostra `steps` passos depois do começo; blocos vizinhos mostram itens diferentes. */
export function symbolAt(
  cell: RouletteCell,
  steps: number,
  dt = FIXED_DT,
  c: RouletteConfig = ROULETTE,
): number {
  if (cell.symbol !== null) return cell.symbol;
  // Em passos inteiros, como as outras janelas de tempo: sem erro de arredondamento na troca.
  const cycle = Math.max(stepsFor(c.cycleTime, dt), 1);
  return (Math.floor(steps / cycle) + cell.index) % c.symbols.length;
}

/** Linhas de 3 iguais entre os 9 itens (em ordem de leitura). */
export function countLines(symbols: readonly (number | null)[]): number {
  return ROULETTE_LINES.filter(([a, b, c]) => {
    const s = symbols[a];
    return s !== null && s === symbols[b] && s === symbols[c];
  }).length;
}

/**
 * Um passo: a cabeçada (`bumped`) para o bloco que ainda gira no item da vez. Quando o
 * último para, conta as linhas e avisa com `finished` (só neste passo).
 */
export function stepRoulette(
  roulette: Roulette,
  bumped: Cell | null,
  steps: number,
  dt = FIXED_DT,
  c: RouletteConfig = ROULETTE,
): { roulette: Roulette; finished: boolean } {
  if (roulette.doneSteps !== null) {
    return { roulette: { ...roulette, doneSteps: roulette.doneSteps + 1 }, finished: false };
  }
  const hit = bumped
    ? roulette.cells.find((cell) => cell.col === bumped.col && cell.row === bumped.row)
    : undefined;
  if (!hit || hit.symbol !== null) return { roulette, finished: false };
  const symbol = symbolAt(hit, steps, dt, c);
  const cells = roulette.cells.map((cell) => (cell === hit ? { ...cell, symbol } : cell));
  if (cells.some((cell) => cell.symbol === null)) {
    return { roulette: { ...roulette, cells }, finished: false };
  }
  const lines = countLines(cells.map((cell) => cell.symbol));
  return { roulette: { cells, doneSteps: 0, lines }, finished: true };
}

/** Vidas que as linhas dão. */
export function roulettePrize(lines: number, c: RouletteConfig = ROULETTE): number {
  return lines * c.livesPerLine;
}

/** Já passou o tempo do resultado: a sala acaba e o jogo volta ao mapa. */
export function isRouletteDone(
  roulette: Roulette,
  dt = FIXED_DT,
  c: RouletteConfig = ROULETTE,
): boolean {
  return roulette.doneSteps !== null && roulette.doneSteps >= stepsFor(c.resultTime, dt);
}
