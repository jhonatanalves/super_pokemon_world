import type { GameState } from '../logic/game';
import { parseSave, serializeGame } from '../logic/save';
import type { WorldsData } from '../logic/worldMap';

/** O que o save usa do localStorage; nos testes, um armazenamento falso. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_KEY = 'poke-platform-world:save';

/**
 * localStorage do navegador, ou null se não houver (modo privado, cookies bloqueados): até
 * pegar a referência pode lançar erro.
 */
export function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Salvar e carregar o jogo (F5c). Todo acesso ao armazenamento fica em try/catch: se falhar,
 * o jogo segue sem salvar, e um save corrompido é tratado como nenhum.
 */
export class SaveSystem {
  constructor(
    private readonly data: WorldsData,
    private readonly storage: StorageLike | null = browserStorage(),
  ) {}

  /** O jogo salvo; null se não houver, se estiver corrompido ou se a leitura falhar. */
  load(): GameState | null {
    try {
      const text = this.storage?.getItem(SAVE_KEY) ?? null;
      return text === null ? null : parseSave(text, this.data);
    } catch {
      return null;
    }
  }

  hasSave(): boolean {
    return this.load() !== null;
  }

  /** Salva; falso se não deu (sem armazenamento, cheio ou bloqueado). */
  save(state: GameState): boolean {
    try {
      if (!this.storage) return false;
      this.storage.setItem(SAVE_KEY, serializeGame(state));
      return true;
    } catch {
      return false;
    }
  }

  /** Apaga o save (jogo novo confirmado). */
  clear(): boolean {
    try {
      this.storage?.removeItem(SAVE_KEY);
      return this.storage !== null;
    } catch {
      return false;
    }
  }
}
