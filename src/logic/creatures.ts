import { FORMS, isPower, type Form, type Power } from './powerups';

/**
 * Leitura de src/content/creatures.json: inimigos (por tipo de objeto do Tiled: nome,
 * comportamento e cor provisória), formas do herói (F4), itens de power-up (F4) e
 * montarias (F4c) e chefes (F5e). Nomes de Pokémon e de itens só existem lá.
 */

export const BEHAVIORS = ['walker', 'shell', 'flyer', 'piper', 'dropper', 'leaper'] as const;
export type Behavior = (typeof BEHAVIORS)[number];

export interface Creature {
  readonly name: string;
  readonly behavior: Behavior;
  /** Cor do retângulo provisório (até os sprites da F7). */
  readonly color: number;
}

/** Criaturas por tipo de objeto do Tiled. */
export type Creatures = ReadonlyMap<string, Creature>;

/** Nome e cor provisória de cada forma do herói. */
export interface FormInfo {
  readonly name: string;
  readonly color: number;
}

export type FormCatalog = { readonly [F in Form]: FormInfo };

/** Item de power-up: o tipo do Tiled (e do `content` dos blocos) diz o efeito. */
export interface ItemInfo {
  readonly name: string;
  readonly power: Power;
  readonly color: number;
}

/** Itens por tipo de objeto do Tiled. */
export type ItemCatalog = ReadonlyMap<string, ItemInfo>;

/** Tipo de montaria (F4c): `water` nada sem afundar; `land` corre e pula mais. */
export const MOUNT_KINDS = ['water', 'land'] as const;
export type MountKind = (typeof MOUNT_KINDS)[number];

export interface MountInfo {
  readonly name: string;
  readonly kind: MountKind;
  readonly color: number;
}

/** Montarias por tipo de objeto do Tiled. */
export type MountCatalog = ReadonlyMap<string, MountInfo>;

/**
 * Comportamento de chefe: heavy (F5e) passeia, rola e dá pulos grandes; serpent (F6c) sobe
 * de uma piscina, cospe jatos e salta de uma borda à outra; burrower (F6f) anda, cava,
 * irrompe embaixo do herói e faz investidas.
 */
export const BOSS_BEHAVIORS = ['heavy', 'serpent', 'burrower'] as const;
export type BossBehavior = (typeof BOSS_BEHAVIORS)[number];

export interface BossInfo {
  readonly name: string;
  readonly behavior: BossBehavior;
  readonly color: number;
}

/** Chefes por tipo de objeto do Tiled. */
export type BossCatalog = ReadonlyMap<string, BossInfo>;

export interface GameContent {
  readonly creatures: Creatures;
  readonly bosses: BossCatalog;
  readonly forms: FormCatalog;
  readonly items: ItemCatalog;
  readonly mounts: MountCatalog;
}

type Json = Record<string, unknown>;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function fail(message: string): never {
  throw new Error(`creatures.json inválido: ${message}`);
}

function section(raw: Json, key: string): Json {
  const value = raw[key];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`"${key}" não é um objeto`);
  }
  return value as Json;
}

/** Campos comuns: nome não vazio e cor #rrggbb. */
function entry(where: string, value: unknown): { fields: Json; name: string; color: number } {
  if (typeof value !== 'object' || value === null) fail(`${where} não é um objeto`);
  const fields = value as Json;
  const { name, color } = fields;
  if (typeof name !== 'string' || name === '') fail(`${where} sem "name"`);
  if (typeof color !== 'string' || !HEX_COLOR.test(color)) {
    fail(`${where}: "color" precisa ser #rrggbb`);
  }
  return { fields, name, color: parseInt(color.slice(1), 16) };
}

function isBehavior(value: unknown): value is Behavior {
  return BEHAVIORS.some((b) => b === value);
}

function parseEnemies(raw: Json): Creatures {
  const result = new Map<string, Creature>();
  for (const [type, value] of Object.entries(raw)) {
    const { fields, name, color } = entry(`"${type}"`, value);
    if (!isBehavior(fields.behavior)) {
      fail(`"${type}": "behavior" precisa ser um de ${BEHAVIORS.join(', ')}`);
    }
    result.set(type, { name, behavior: fields.behavior, color });
  }
  return result;
}

function parseBosses(raw: Json): BossCatalog {
  const result = new Map<string, BossInfo>();
  for (const [type, value] of Object.entries(raw)) {
    const { fields, name, color } = entry(`chefe "${type}"`, value);
    const behavior = BOSS_BEHAVIORS.find((b) => b === fields.behavior);
    if (!behavior) {
      fail(`chefe "${type}": "behavior" precisa ser um de ${BOSS_BEHAVIORS.join(', ')}`);
    }
    result.set(type, { name, behavior, color });
  }
  return result;
}

function parseForms(raw: Json): FormCatalog {
  const unknown = Object.keys(raw).filter((k) => !FORMS.some((f) => f === k));
  if (unknown.length > 0) fail(`forma desconhecida em "heroForms": ${unknown.join(', ')}`);
  const read = (form: Form): FormInfo => {
    const { name, color } = entry(`forma "${form}"`, raw[form]);
    return { name, color };
  };
  return {
    small: read('small'),
    big: read('big'),
    electric: read('electric'),
    surf: read('surf'),
    flying: read('flying'),
  };
}

function parseItems(raw: Json): ItemCatalog {
  const result = new Map<string, ItemInfo>();
  for (const [type, value] of Object.entries(raw)) {
    const { fields, name, color } = entry(`item "${type}"`, value);
    if (!isPower(fields.power)) fail(`item "${type}": "power" desconhecido`);
    result.set(type, { name, power: fields.power, color });
  }
  return result;
}

function parseMounts(raw: Json): MountCatalog {
  const result = new Map<string, MountInfo>();
  for (const [type, value] of Object.entries(raw)) {
    const { fields, name, color } = entry(`montaria "${type}"`, value);
    const kind = MOUNT_KINDS.find((k) => k === fields.mount);
    if (!kind) fail(`montaria "${type}": "mount" precisa ser um de ${MOUNT_KINDS.join(', ')}`);
    result.set(type, { name, kind, color });
  }
  return result;
}

export function parseContent(raw: unknown): GameContent {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) fail('não é um objeto');
  const json = raw as Json;
  return {
    creatures: parseEnemies(section(json, 'enemies')),
    bosses: parseBosses(section(json, 'bosses')),
    forms: parseForms(section(json, 'heroForms')),
    items: parseItems(section(json, 'items')),
    mounts: parseMounts(section(json, 'mounts')),
  };
}

/** Cor de cada efeito, do primeiro item que o dá; para desenhar o item solto por um bloco. */
export function powerColor(items: ItemCatalog, power: Power): number | null {
  for (const item of items.values()) if (item.power === power) return item.color;
  return null;
}
