import { describe, expect, it } from 'vitest';
import worldsJson from '../src/content/worlds.json';
import { ASSETS } from '../src/config/assets';
import { newGame, type GameState } from '../src/logic/game';
import { parseSave, SAVE_VERSION, serializeGame } from '../src/logic/save';
import { newSession } from '../src/logic/session';
import { exitKey, parseWorlds } from '../src/logic/worldMap';
import { browserStorage, SAVE_KEY, SaveSystem, type StorageLike } from '../src/systems/SaveSystem';

const WORLDS = parseWorlds(worldsJson, Object.keys(ASSETS.levels));

/** Armazenamento em memória, como o localStorage. */
class MemoryStorage implements StorageLike {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

/** Armazenamento que falha em tudo (modo privado, cota cheia, acesso bloqueado). */
class BrokenStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('bloqueado');
  }
  setItem(): void {
    throw new Error('bloqueado');
  }
  removeItem(): void {
    throw new Error('bloqueado');
  }
}

/** Jogo no meio do Mundo 1, com tudo preenchido. */
const MIDWAY: GameState = {
  session: {
    ...newSession(),
    lives: 7,
    coins: 42,
    stars: 63,
    form: 'electric',
    reserve: 'flying',
    checkpoint: true,
  },
  cleared: [exitKey('1-1', 'normal'), exitKey('1-2', 'normal'), exitKey('1-3', 'secret')],
  node: '1-3',
  checkpointNode: '1-4',
};

describe('save (F5-A3)', () => {
  it('salvar e carregar devolve exatamente o mesmo estado', () => {
    expect(parseSave(serializeGame(MIDWAY), WORLDS)).toEqual(MIDWAY);
    const fresh = newGame(WORLDS);
    expect(parseSave(serializeGame(fresh), WORLDS)).toEqual(fresh);
  });

  it('pelo SaveSystem, no armazenamento, também', () => {
    const storage = new MemoryStorage();
    const saves = new SaveSystem(WORLDS, storage);
    expect(saves.load()).toBeNull();
    expect(saves.hasSave()).toBe(false);
    expect(saves.save(MIDWAY)).toBe(true);
    expect(storage.items.has(SAVE_KEY)).toBe(true);
    expect(saves.load()).toEqual(MIDWAY);
    // Outro SaveSystem (o jogo reaberto) lê o mesmo save.
    expect(new SaveSystem(WORLDS, storage).load()).toEqual(MIDWAY);
  });

  it('salvar de novo substitui o save anterior', () => {
    const saves = new SaveSystem(WORLDS, new MemoryStorage());
    saves.save(newGame(WORLDS));
    saves.save(MIDWAY);
    expect(saves.load()).toEqual(MIDWAY);
  });

  it('apagar o save (jogo novo confirmado)', () => {
    const saves = new SaveSystem(WORLDS, new MemoryStorage());
    saves.save(MIDWAY);
    expect(saves.clear()).toBe(true);
    expect(saves.load()).toBeNull();
  });
});

describe('save corrompido (F5-A4)', () => {
  it('JSON inválido no armazenamento: sem save, o jogo começa do zero sem travar', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{"version": 1, "game": {');
    const saves = new SaveSystem(WORLDS, storage);
    expect(() => saves.load()).not.toThrow();
    expect(saves.load()).toBeNull();
    expect(saves.hasSave()).toBe(false);
  });

  const good = JSON.parse(serializeGame(MIDWAY)) as {
    version: number;
    game: Record<string, unknown>;
  };
  const variant = (change: (raw: typeof good) => void): string => {
    const raw = structuredClone(good);
    change(raw);
    return JSON.stringify(raw);
  };
  const session = (raw: typeof good) => raw.game.session as Record<string, unknown>;

  it.each([
    ['outra versão', variant((r) => (r.version = SAVE_VERSION + 1))],
    ['sem sessão', variant((r) => delete r.game.session)],
    ['vidas negativas', variant((r) => (session(r).lives = -1))],
    ['moedas que não são número', variant((r) => (session(r).coins = '42'))],
    ['forma desconhecida', variant((r) => (session(r).form = 'gigante'))],
    ['item da reserva desconhecido', variant((r) => (session(r).reserve = 'cogumelo'))],
    ['nó que não existe mais no mapa', variant((r) => (r.game.node = '9-9'))],
    ['saída vencida de nó inexistente', variant((r) => (r.game.cleared = ['9-9:normal']))],
    ['saídas que não são lista', variant((r) => (r.game.cleared = 'tudo'))],
    ['checkpoint em nó inexistente', variant((r) => (r.game.checkpointNode = '9-9'))],
    ['texto qualquer', 'não é um save'],
    ['null', 'null'],
  ])('%s é ignorado', (_, text) => {
    expect(parseSave(text, WORLDS)).toBeNull();
  });
});

describe('localStorage indisponível (F5-A5)', () => {
  it('erro de acesso é capturado: carregar não acha save e salvar avisa que não deu', () => {
    const saves = new SaveSystem(WORLDS, new BrokenStorage());
    expect(() => saves.load()).not.toThrow();
    expect(saves.load()).toBeNull();
    expect(saves.save(MIDWAY)).toBe(false);
    expect(saves.clear()).toBe(false);
  });

  it('sem armazenamento nenhum, o jogo funciona sem salvar', () => {
    const saves = new SaveSystem(WORLDS, null);
    expect(saves.load()).toBeNull();
    expect(saves.save(MIDWAY)).toBe(false);
    expect(saves.clear()).toBe(false);
  });

  it('fora do navegador (testes), não há localStorage', () => {
    expect(browserStorage()).toBeNull();
  });
});
