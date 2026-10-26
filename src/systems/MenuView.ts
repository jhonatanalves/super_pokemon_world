import Phaser from 'phaser';
import { GAME_CONFIG } from '../config/game';
import { MENU_STYLE } from '../config/placeholder';
import { createMenu, moveMenu, selectedOption, type Menu } from '../logic/menu';
import type { InputSystem } from './InputSystem';

const DEPTH = 2000;

/**
 * Menu provisório (F5c) no meio da tela, com um véu escuro por trás: título, opções com o
 * cursor e uma mensagem opcional. A cena chama `update` uma vez por quadro; ele devolve a
 * opção confirmada (Z ou Enter), ou null.
 */
export class MenuView<T extends string> {
  private readonly veil: Phaser.GameObjects.Rectangle;
  private readonly text: Phaser.GameObjects.Text;
  private menu: Menu<T> | null = null;
  private title = '';
  private message = '';

  constructor(
    scene: Phaser.Scene,
    private readonly labels: { readonly [K in T]: string },
    private readonly controls: InputSystem,
    veil = true,
  ) {
    const { width, height } = GAME_CONFIG;
    this.veil = scene.add
      .rectangle(0, 0, width, height, MENU_STYLE.overlay, veil ? MENU_STYLE.overlayAlpha : 0)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH);
    this.text = scene.add
      .text(width / 2, height / 2, '', {
        fontFamily: 'monospace',
        fontSize: '8px',
        color: MENU_STYLE.text,
        backgroundColor: MENU_STYLE.background,
        padding: { x: 6, y: 4 },
        align: 'left',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH);
    this.hide();
  }

  get isOpen(): boolean {
    return this.menu !== null;
  }

  open(options: readonly T[], title: string): void {
    this.menu = createMenu(options);
    this.title = title;
    this.message = '';
    this.redraw();
  }

  hide(): void {
    this.menu = null;
    this.veil.setVisible(false);
    this.text.setVisible(false);
  }

  /** Mensagem embaixo das opções (ex.: "JOGO SALVO"). */
  say(message: string): void {
    this.message = message;
    this.redraw();
  }

  /**
   * Lê as setas e a confirmação; devolve a opção escolhida neste quadro. Chamar em todo
   * quadro, mesmo com o menu fechado, para o aperto que o abre não confirmar a primeira opção.
   */
  update(): T | null {
    const up = this.controls.justPressed('up');
    const down = this.controls.justPressed('down');
    const confirm = this.controls.justPressed('start');
    if (!this.menu) return null;
    if (up || down) {
      this.menu = moveMenu(this.menu, up ? -1 : 1);
      this.message = '';
      this.redraw();
    }
    return confirm ? selectedOption(this.menu) : null;
  }

  private redraw(): void {
    const menu = this.menu;
    if (!menu) return;
    const blank = ' '.repeat(MENU_STYLE.cursor.length);
    const lines = menu.options.map(
      (o, i) => (i === menu.index ? MENU_STYLE.cursor : blank) + this.labels[o],
    );
    const head = this.title ? [this.title, ''] : [];
    const text = [...head, ...lines, ...(this.message ? ['', this.message] : [])];
    this.veil.setVisible(true);
    this.text.setText(text.join('\n')).setVisible(true);
  }
}
