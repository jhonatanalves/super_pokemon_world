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

type TitleOption =
  | 'continue'
  | 'new'
  | 'tests'
  | 'test'
  | 'testWorld2'
  | 'testBoss2'
  | 'testCave'
  | 'testWorld3'
  | 'testBoss3'
  | 'back'
  | 'no'
  | 'yes';

const LABELS = {
  continue: 'CONTINUAR',
  new: 'NOVO JOGO',
  tests: 'TESTES',
  test: 'FASE DA ÁGUA (F6A)',
  testWorld2: 'MUNDO 2 NO MAPA (F6B)',
  testBoss2: 'CHEFE DO MUNDO 2 (F6C)',
  testCave: 'CAVERNA (F6D)',
  testWorld3: 'MUNDO 3 NO MAPA (F6E)',
  testBoss3: 'CHEFE DO MUNDO 3 (F6F)',
  back: 'VOLTAR',
  no: 'NÃO',
  yes: 'SIM, APAGAR',
} as const;

/** Itens do menu de testes, na ordem; cada mundo novo acrescenta os seus aqui. */
const TEST_OPTIONS: readonly TitleOption[] = [
  'test',
  'testWorld2',
  'testBoss2',
  'testCave',
  'testWorld3',
  'testBoss3',
  'back',
];

/**
 * Título (F5c): "Continuar" carrega o jogo salvo (só aparece se houver um); "Novo jogo"
 * começa do zero, pedindo confirmação antes de apagar o save. "Testes" (F6, aprovado: fica
 * até o fim do projeto) abre um menu com atalhos para testar cada parte; nenhum deles toca
 * no jogo salvo.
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
    const choice = this.menu.update();
    switch (choice) {
      case 'continue':
        if (this.saved) this.startMap({ game: this.saved });
        break;
      case 'new':
        if (this.saved) this.menu.open(['no', 'yes'], 'APAGAR O JOGO SALVO?');
        else this.startMap({});
        break;
      case 'tests':
        this.menu.open(TEST_OPTIONS, 'TESTES');
        break;
      case 'back':
        this.openMain();
        break;
      case 'test':
      case 'testCave': {
        // F6a e F6d: a fase de teste da água ou da caverna com um jogo novo, sem tocar no save.
        const level: LevelData = {
          game: newGame(loadWorlds()),
          level: choice === 'test' ? ASSETS.testLevel : ASSETS.caveTestLevel,
          test: true,
        };
        this.scene.start('LevelScene', level);
        break;
      }
      case 'testWorld2':
        // F6b: o mapa no início do Mundo 2, com o Mundo 1 vencido, sem "Salvar".
        this.startMap({ game: testGameAt(loadWorlds(), 2, 'w2-start'), sandbox: true });
        break;
      case 'testWorld3':
        // F6e: o mapa no início do Mundo 3, com os Mundos 1 e 2 vencidos, sem "Salvar".
        this.startMap({ game: testGameAt(loadWorlds(), 3, 'w3-start'), sandbox: true });
        break;
      case 'testBoss2':
      case 'testBoss3': {
        // F6c e F6f: o castelo a partir do checkpoint, logo antes da arena. Como a
        // fase de teste da F6a: sem mapa e sem "Salvar"; vencer ou sair volta ao título.
        const two = choice === 'testBoss2';
        const level: LevelData = {
          game: testGameAtCheckpoint(loadWorlds(), two ? 2 : 3, two ? 'w2-castle' : 'w3-castle'),
          level: two ? 'level-castle-2' : 'level-castle-3',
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
    this.menu.open(this.saved ? ['continue', 'new', 'tests'] : ['new', 'tests'], '');
  }

  /** Sem `game`, o mapa começa um jogo novo. */
  private startMap(data: MapData): void {
    this.scene.start('WorldMapScene', data);
  }
}
