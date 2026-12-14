import Phaser from 'phaser';
import { canExitLevel, type GameState } from '../logic/game';
import { InputSystem } from '../systems/InputSystem';
import { MenuView } from '../systems/MenuView';
import { SaveSystem } from '../systems/SaveSystem';
import { loadWorlds } from '../systems/Worlds';

/** Dados da pausa: o jogo como estava ao sair do mapa (é o que "Salvar" grava). */
export interface PauseData {
  readonly game: GameState;
  /** Fase de teste do título (F6a): sem "Salvar", e "Sair da fase" volta ao título. */
  readonly test?: boolean;
  /** Jogo de teste do título ("TESTE F6B"): sem "Salvar"; "Sair da fase" segue a regra normal. */
  readonly noSave?: boolean;
}

/** Pedido da pausa para a fase, ao voltar a ela (evento `resume` do Phaser). */
export interface ResumeData {
  /** Sair da fase para o mapa. */
  readonly exit: boolean;
}

type PauseOption = 'continue' | 'save' | 'exit';

const LABELS = { continue: 'CONTINUAR', save: 'SALVAR', exit: 'SAIR DA FASE' } as const;

/**
 * Pausa (Enter, F5c), por cima da fase parada: enquanto ela está aberta, a fase não roda e
 * nenhum tempo conta. "Salvar" grava o progresso de quando o herói saiu do mapa (a fase em
 * andamento não é salva). "Sair da fase" só aparece em fase já vencida, como no SMW.
 */
export class PauseScene extends Phaser.Scene {
  private menu!: MenuView<PauseOption>;
  private gameState!: GameState;
  private saves!: SaveSystem;

  constructor() {
    super('PauseScene');
  }

  create(data: PauseData): void {
    this.gameState = data.game;
    this.saves = new SaveSystem(loadWorlds());
    this.menu = new MenuView(this, LABELS, new InputSystem(this));
    const options: PauseOption[] = data.test
      ? ['continue', 'exit']
      : data.noSave
        ? ['continue']
        : ['continue', 'save'];
    if (!data.test && canExitLevel(data.game)) options.push('exit');
    this.menu.open(options, 'PAUSA');
  }

  update(): void {
    switch (this.menu.update()) {
      case 'continue':
        this.close({ exit: false });
        break;
      case 'exit':
        this.close({ exit: true });
        break;
      case 'save':
        this.menu.say(this.saves.save(this.gameState) ? 'JOGO SALVO' : 'NÃO FOI POSSÍVEL SALVAR');
        break;
      case null:
        break;
    }
  }

  private close(resume: ResumeData): void {
    this.scene.resume('LevelScene', resume);
    this.scene.stop();
  }
}
