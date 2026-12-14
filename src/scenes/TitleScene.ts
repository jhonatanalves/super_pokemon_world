import Phaser from 'phaser';
import { GAME_CONFIG } from '../config/game';
import { ASSETS } from '../config/assets';
import { newGame, testGameAt, testGameAtCheckpoint, type GameState } from '../logic/game';
import { InputSystem } from '../systems/InputSystem';
import { MenuView } from '../systems/MenuView';
import { SaveSystem } from '../systems/SaveSystem';
import { loadWorlds } from '../systems/Worlds';
import type { LevelData } from './LevelScene';
import type { MapData } from './WorldMapScene';

type TitleOption = 'continue' | 'new' | 'test' | 'testWorld2' | 'testBoss2' | 'no' | 'yes';

const LABELS = {
  continue: 'CONTINUAR',
  new: 'NOVO JOGO',
  test: 'TESTE F6A',
  testWorld2: 'TESTE F6B',
  testBoss2: 'TESTE CHEFE 2',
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
      case 'testWorld2':
        // Provisório (F6b): o mapa no início do Mundo 2, com o Mundo 1 vencido, sem "Salvar".
        this.startMap({ game: testGameAt(loadWorlds(), 2, 'w2-start'), sandbox: true });
        break;
      case 'testBoss2': {
        // Provisório (F6c): o castelo 2 a partir do checkpoint, logo antes da arena. Como a
        // fase de teste da F6a: sem mapa e sem "Salvar"; vencer ou sair volta ao título.
        const level: LevelData = {
          game: testGameAtCheckpoint(loadWorlds(), 2, 'w2-castle'),
          level: 'level-castle-2',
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
    const tests: TitleOption[] = ['test', 'testWorld2', 'testBoss2'];
    this.menu.open(this.saved ? ['continue', 'new', ...tests] : ['new', ...tests], '');
  }

  /** Sem `game`, o mapa começa um jogo novo. */
  private startMap(data: MapData): void {
    this.scene.start('WorldMapScene', data);
  }
}
