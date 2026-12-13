import Phaser from 'phaser';
import { GAME_CONFIG } from '../config/game';
import { ASSETS } from '../config/assets';
import { newGame, type GameState } from '../logic/game';
import { InputSystem } from '../systems/InputSystem';
import { MenuView } from '../systems/MenuView';
import { SaveSystem } from '../systems/SaveSystem';
import { loadWorlds } from '../systems/Worlds';
import type { LevelData } from './LevelScene';
import type { MapData } from './WorldMapScene';

type TitleOption = 'continue' | 'new' | 'test' | 'no' | 'yes';

const LABELS = {
  continue: 'CONTINUAR',
  new: 'NOVO JOGO',
  test: 'TESTE F6A',
  no: 'NÃO',
  yes: 'SIM, APAGAR',
} as const;

/**
 * Título (F5c): "Continuar" carrega o jogo salvo (só aparece se houver um); "Novo jogo"
 * começa do zero, pedindo confirmação antes de apagar o save.
 */
export class TitleScene extends Phaser.Scene {
  private menu!: MenuView<TitleOption>;
  private saves!: SaveSystem;
  private saved: GameState | null = null;

  constructor() {
    super('TitleScene');
  }

  create(): void {
    this.add
      .text(GAME_CONFIG.width / 2, GAME_CONFIG.height * 0.3, 'Poké Platform World', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.saves = new SaveSystem(loadWorlds());
    this.saved = this.saves.load();
    this.menu = new MenuView(this, LABELS, new InputSystem(this), false);
    this.openMain();
  }

  update(): void {
    switch (this.menu.update()) {
      case 'continue':
        if (this.saved) this.startMap({ game: this.saved });
        break;
      case 'new':
        if (this.saved) this.menu.open(['no', 'yes'], 'APAGAR O JOGO SALVO?');
        else this.startMap({});
        break;
      case 'test': {
        // Provisório (F6a): a fase de teste da água com um jogo novo, sem tocar no save.
        const level: LevelData = {
          game: newGame(loadWorlds()),
          level: ASSETS.testLevel,
          test: true,
        };
        this.scene.start('LevelScene', level);
        break;
      }
      case 'yes':
        this.saves.clear();
        this.startMap({});
        break;
      case 'no':
        this.openMain();
        break;
      case null:
        break;
    }
  }

  private openMain(): void {
    this.menu.open(this.saved ? ['continue', 'new', 'test'] : ['new', 'test'], '');
  }

  /** Sem `game`, o mapa começa um jogo novo. */
  private startMap(data: MapData): void {
    this.scene.start('WorldMapScene', data);
  }
}
