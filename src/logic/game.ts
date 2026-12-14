import { RULES, type RulesConfig } from '../config/rules';
import type { LevelExit } from './goal';
import { continueAfterGameOver, isGameOver, newSession, type Session } from './session';
import { effectiveExit, exitKey, isCleared, openPaths, type WorldsData } from './worldMap';

/**
 * O jogo entre o mapa e as fases (F5b), sem Phaser. É o que o save da F5c vai guardar:
 * sessão (vidas, moedas, estrelas, forma, reserva), saídas vencidas e onde o herói está no
 * mapa.
 */
export interface GameState {
  readonly session: Session;
  /** Saídas vencidas, como "nó:saída" (ver exitKey). */
  readonly cleared: readonly string[];
  /** Nó em que o herói está no mapa. */
  readonly node: string;
  /** Nó da fase em que o checkpoint foi tocado; entrar em outra fase o perde. */
  readonly checkpointNode: string | null;
}

export function newGame(data: WorldsData): GameState {
  return { session: newSession(), cleared: [], node: data.start, checkpointNode: null };
}

/**
 * Jogo de teste (provisório, opção "TESTE F6B" do título): os mundos antes de `world` com
 * todas as saídas vencidas e o herói no nó `node`.
 */
export function testGameAt(data: WorldsData, world: number, node: string): GameState {
  const cleared: string[] = [];
  for (const n of data.nodes.values()) {
    if (n.world >= world) continue;
    if (n.exits.normal.length > 0) cleared.push(exitKey(n.id, 'normal'));
    if (n.exits.secret.length > 0) cleared.push(exitKey(n.id, 'secret'));
  }
  return { ...newGame(data), cleared, node };
}

/**
 * Jogo de teste no checkpoint de uma fase (provisório, opção "TESTE CHEFE 2" do título): o
 * herói em `node`, com o checkpoint dessa fase já tocado.
 */
export function testGameAtCheckpoint(data: WorldsData, world: number, node: string): GameState {
  const state = testGameAt(data, world, node);
  return { ...state, session: { ...state.session, checkpoint: true }, checkpointNode: node };
}

/** Sessão com que a fase do nó começa: o checkpoint só vale se foi tocado nesta mesma fase. */
export function enterLevel(state: GameState, nodeId: string): Session {
  const checkpoint = state.session.checkpoint && state.checkpointNode === nodeId;
  return { ...state.session, checkpoint };
}

/**
 * Como a fase terminou: vencida por uma saída, com a morte do herói, ou de volta sem vencer
 * nem morrer (`back`: saindo pela pausa, ou no fim da sala da roleta, F5c).
 */
export type LevelOutcome =
  | { readonly kind: 'clear'; readonly exit: LevelExit; readonly session: Session }
  | { readonly kind: 'death'; readonly session: Session }
  | { readonly kind: 'back'; readonly session: Session };

export interface MapReturn {
  readonly state: GameState;
  /** Caminhos que esta vitória abriu, na ordem, para a animação do mapa. */
  readonly opened: readonly string[];
  /** Acabaram as vidas: a tela de Game Over vem antes do mapa (as vidas já voltaram). */
  readonly gameOver: boolean;
  /** A fita chegou às 100 estrelas: a sala da roleta vem antes do mapa (F5c). */
  readonly bonus: boolean;
}

/** Só se sai pela pausa de uma fase já vencida, como no SMW (F5c). */
export function canExitLevel(state: GameState): boolean {
  return isCleared(state.cleared, state.node);
}

/**
 * Volta da fase para o mapa, no mesmo nó. Vencer marca a saída e abre os caminhos dela; com
 * 100 estrelas, elas são gastas na roleta. Morrer guarda o checkpoint da fase; sem vidas, o
 * jogo continua com as vidas iniciais. Voltar sem vencer só guarda a sessão.
 */
export function returnFromLevel(
  data: WorldsData,
  state: GameState,
  outcome: LevelOutcome,
  r: RulesConfig = RULES,
): MapReturn {
  if (outcome.kind === 'death') {
    const gameOver = isGameOver(outcome.session);
    const session = gameOver ? continueAfterGameOver(outcome.session) : outcome.session;
    const checkpointNode = session.checkpoint ? state.node : null;
    return { state: { ...state, session, checkpointNode }, opened: [], gameOver, bonus: false };
  }
  if (outcome.kind === 'back') {
    const session = { ...outcome.session, checkpoint: false };
    return {
      state: { ...state, session, checkpointNode: null },
      opened: [],
      gameOver: false,
      bonus: false,
    };
  }
  const node = data.nodes.get(state.node);
  if (!node) throw new Error(`nó "${state.node}" não existe no mapa`);
  const key = exitKey(node.id, effectiveExit(node, outcome.exit));
  const cleared = state.cleared.includes(key) ? state.cleared : [...state.cleared, key];
  const before = openPaths(data, state.cleared);
  const opened = [...openPaths(data, cleared)].filter((id) => !before.has(id));
  const bonus = outcome.session.stars >= r.starsForBonus;
  const session = bonus
    ? { ...outcome.session, stars: outcome.session.stars - r.starsForBonus }
    : outcome.session;
  return {
    state: { ...state, session, cleared, checkpointNode: null },
    opened,
    gameOver: false,
    bonus,
  };
}
