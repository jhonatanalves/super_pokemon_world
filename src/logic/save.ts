import type { GameState } from './game';
import { FORMS, isPower, type Form } from './powerups';
import type { Session } from './session';
import { exitKey, type WorldsData } from './worldMap';

/**
 * Save do jogo (F5c), sem Phaser nem localStorage: o GameState vira texto e volta. Qualquer
 * coisa fora do formato (JSON inválido, campo faltando, nó que não existe mais no mapa) faz
 * o save ser ignorado, e o jogo começa do zero sem travar.
 */

/** Muda quando o formato mudar; um save de outra versão é ignorado. */
export const SAVE_VERSION = 1;

export function serializeGame(state: GameState): string {
  return JSON.stringify({ version: SAVE_VERSION, game: state });
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isForm(value: unknown): value is Form {
  return FORMS.some((f) => f === value);
}

function parseSession(raw: unknown): Session | null {
  if (!isObject(raw)) return null;
  const { lives, coins, checkpoint, reserve, stars, form } = raw;
  if (!isCount(lives) || !isCount(coins) || !isCount(stars)) return null;
  if (typeof checkpoint !== 'boolean' || !isForm(form)) return null;
  if (reserve !== null && !isPower(reserve)) return null;
  return { lives, coins, checkpoint, reserve, stars, form };
}

/** Lê o save; null se ele não estiver no formato ou não combinar com o mapa atual. */
export function parseSave(text: string, data: WorldsData): GameState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.version !== SAVE_VERSION || !isObject(raw.game)) return null;
  const { session, cleared, node, checkpointNode } = raw.game;
  const parsed = parseSession(session);
  if (!parsed || typeof node !== 'string' || !data.nodes.has(node)) return null;
  const knownNode = (id: unknown): id is string => typeof id === 'string' && data.nodes.has(id);
  if (checkpointNode !== null && !knownNode(checkpointNode)) return null;
  const exits = new Set(
    [...data.nodes.keys()].flatMap((id) => [exitKey(id, 'normal'), exitKey(id, 'secret')]),
  );
  if (!Array.isArray(cleared) || cleared.some((c) => typeof c !== 'string' || !exits.has(c))) {
    return null;
  }
  return { session: parsed, cleared: cleared as string[], node, checkpointNode };
}
