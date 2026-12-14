import { GAME_CONFIG } from '../../src/config/game';
import type { HeroBody } from '../../src/logic/heroBody';
import { tileAt, type Level } from '../../src/logic/level';

const T = GAME_CONFIG.tileSize;

/**
 * Robô para fases com água (F6): anda para a direita como um jogador.
 * - Em terra, pula na beira de um buraco ou de uma piscina e diante de uma parede, segurando
 *   o botão até o alto.
 * - Nadando, dá braçadas (aperta e solta). Diante de uma rocha, nada para cima se ela acabar
 *   em algum ponto acima; se ela vier do teto, para de bater as pernas e afunda até passar
 *   por baixo.
 */
export function swimmer(level: Level): (h: HeroBody) => boolean {
  let jump = false;
  let n = 0;
  const solid = (col: number, row: number) => {
    const kind = tileAt(level, col, row).kind;
    return kind === 'solid' || kind === 'slope';
  };
  return (h: HeroBody): boolean => {
    const ahead = Math.floor((h.x + GAME_CONFIG.heroWidth + 6) / T);
    if (h.motion.state === 'swim') {
      if (h.contacts.wallRight) {
        // A rocha da frente acaba em algum ponto acima (ilha ou pilar): sobe por cima dela.
        let row = Math.floor(h.y / T);
        while (row >= 0 && solid(ahead, row)) row--;
        jump = row >= 0 && n++ % 12 < 6;
      } else {
        jump = n++ % 12 < 6;
      }
      return jump;
    }
    const feet = Math.floor((h.y + h.height) / T);
    const free = (row: number) => row >= level.rows || tileAt(level, ahead, row).kind !== 'solid';
    const gap = free(feet) && free(feet + 1);
    const wants = gap || h.contacts.wallRight;
    jump = h.contacts.ground ? !jump && wants : jump && h.motion.vy < 0;
    return jump;
  };
}
