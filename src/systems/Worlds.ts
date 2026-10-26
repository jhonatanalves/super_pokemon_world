import worldsJson from '../content/worlds.json';
import { ASSETS } from '../config/assets';
import { parseWorlds, type WorldsData } from '../logic/worldMap';

let cached: WorldsData | null = null;

/** O worlds.json lido e validado contra as fases de ASSETS, uma vez só (F5c). */
export function loadWorlds(): WorldsData {
  cached ??= parseWorlds(worldsJson, Object.keys(ASSETS.levels));
  return cached;
}
