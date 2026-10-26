import type { Power } from '../logic/powerups';

/**
 * Fim de fase (F5a): fita, estrelas e saída secreta. Unidades: px, segundos e px/s. Pontos de
 * partida, para afinar jogando.
 */
export const GOAL = {
  /** A fita sobe e desce entre o topo e a base da área do objeto `goal` do Tiled. */
  tapeSpeed: 64,
  /** Espessura da fita: é a área que o herói precisa tocar. */
  tapeHeight: 4,
  /** Estrelas com a fita no topo; na base, 0. Entre os dois, proporcional à altura. */
  maxStars: 50,
  /** Depois de tocar a fita ou cruzar a linha, o herói anda sozinho até a fase acabar. */
  clearTime: 3,
  /** Depois de abrir a fechadura com a chave, a fase congela por este tempo e acaba. */
  secretClearTime: 2,
} as const;

export type GoalConfig = { readonly [K in keyof typeof GOAL]: number };

/**
 * Roleta 3x3 das 100 estrelas (F5c): uma sala com 9 blocos que trocam de item sozinhos; a
 * cabeçada para o bloco no item da vez. Cada linha de 3 iguais dá vidas.
 */
export const ROULETTE = {
  /** Tempo de cada item no bloco antes de trocar para o próximo. */
  cycleTime: 0.15,
  /** Itens da roleta, pelo efeito (as cores vêm dos itens de creatures.json). */
  symbols: ['grow', 'electric', 'star'],
  /** Vidas por linha de 3 iguais (linhas, colunas e diagonais). */
  livesPerLine: 1,
  /** Depois de parar o último bloco, o resultado fica na tela por este tempo. */
  resultTime: 3,
} as const satisfies RouletteConfig;

export interface RouletteConfig {
  readonly cycleTime: number;
  readonly symbols: readonly Power[];
  readonly livesPerLine: number;
  readonly resultTime: number;
}

/** Carregar a chave e as conchas (F5a), segurando o botão de correr, como no SMW. */
export const CARRY = {
  /** Quanto o objeto carregado entra na frente da caixa do herói (px). */
  overlap: 4,
  /** Chave da saída secreta (px). */
  key: { width: 16, height: 16 },
} as const;

export type CarryConfig = typeof CARRY;
