import Phaser from 'phaser';
import { ROULETTE } from '../config/goal';
import { phaseOf } from '../entities/bosses/Boss';
import type { BurrowerBoss } from '../entities/bosses/BurrowerBoss';
import type { SerpentBoss } from '../entities/bosses/SerpentBoss';
import { arenaWallCol } from '../logic/bossFight';
import {
  BOSS_ART,
  DARK_ART,
  EFFECTS,
  GOAL_ART,
  MENU_STYLE,
  MOUNT_ART,
  OBJECT_COLORS,
  POWER_COLORS,
} from '../config/placeholder';
import { isDefeated, type Enemy } from '../entities/enemies/Enemy';
import { piperVisibleBox } from '../entities/enemies/PiperEnemy';
import type { PowerItem } from '../entities/items/PowerItem';
import type { Mount } from '../entities/mounts/Mount';
import { stepsFor } from '../logic/heroMotion';
import type { Block } from '../logic/blocks';
import { carriedBox } from '../logic/carry';
import { powerColor, type GameContent } from '../logic/creatures';
import { tapeBox } from '../logic/goal';
import { symbolAt } from '../logic/roulette';
import type { Box } from '../logic/tileCollision';
import type { Popup, World } from '../logic/world';
import { darknessRects, dropperRevealed, lightsFor } from '../logic/darkness';
import { heroBox } from '../logic/heroBody';

/** Acima da fase e do herói, abaixo do painel de debug (1000) e dos menus. */
const DARK_DEPTH = 500;

/**
 * Desenha blocos, itens, checkpoint, inimigos, itens de power-up e faíscas como retângulos
 * provisórios (até os sprites da F7). Redesenha tudo a cada quadro a partir do World; não
 * guarda estado do jogo.
 */
export class WorldView {
  private g: Phaser.GameObjects.Graphics;
  private readonly world: Phaser.GameObjects.Graphics;
  /** Máscara da escuridão (F6d), por cima da fase e do herói. */
  private readonly dark: Phaser.GameObjects.Graphics;
  /** O que aparece por cima da escuridão: o inimigo que cai do teto, perto da luz. */
  private readonly over: Phaser.GameObjects.Graphics;
  private showHidden = false;

  constructor(
    scene: Phaser.Scene,
    private readonly content: GameContent,
  ) {
    this.world = scene.add.graphics();
    this.g = this.world;
    this.dark = scene.add.graphics().setDepth(DARK_DEPTH);
    this.over = scene.add.graphics().setDepth(DARK_DEPTH + 1);
  }

  /**
   * Escuridão (F6d) da área `view` (a tela): preto fora da luz, com a borda em degradê. O
   * inimigo que cai do teto, perto da luz, é desenhado de novo por cima, para a queda não pegar de surpresa.
   */
  renderDarkness(world: World, view: Box): void {
    this.dark.clear();
    this.over.clear();
    const d = world.darkness;
    if (d.regions.length === 0) return;
    const lights = lightsFor(d, heroBox(world.hero), world.power.form, world.sparks);
    for (const r of darknessRects(d, lights, view)) {
      this.dark.fillStyle(DARK_ART.color, r.alpha).fillRect(r.x, r.y, r.width, r.height);
    }
    this.g = this.over;
    for (const e of world.enemies) {
      if (e.behavior === 'dropper' && dropperRevealed(d, lights, e)) this.drawEnemy(e);
    }
    this.g = this.world;
  }

  /** Mostra os blocos invisíveis (painel de debug). */
  setShowHidden(show: boolean): void {
    this.showHidden = show;
  }

  render(world: World): void {
    const g = this.g;
    const s = world.level.tileSize;
    g.clear();

    if (world.checkpoint) {
      const color = world.session.checkpoint
        ? OBJECT_COLORS.checkpointReached
        : OBJECT_COLORS.checkpoint;
      const { box } = world.checkpoint;
      // Faixa do meio da fase: dois postes e a fita entre eles.
      g.fillStyle(color);
      g.fillRect(box.x, box.y, 2, box.height);
      g.fillRect(box.x + box.width - 2, box.y, 2, box.height);
      if (!world.session.checkpoint) g.fillRect(box.x, box.y + box.height / 2, box.width, 2);
    }

    for (const item of world.items) {
      const { x, y, width, height } = item.box;
      if (item.kind === 'coin') {
        g.fillStyle(OBJECT_COLORS.coin).fillRect(x + width / 4, y + 2, width / 2, height - 4);
      } else {
        g.fillStyle(OBJECT_COLORS.pokeballTop).fillRect(x + 2, y + 2, width - 4, height / 2 - 2);
        g.fillStyle(OBJECT_COLORS.pokeballBottom).fillRect(
          x + 2,
          y + height / 2,
          width - 4,
          height / 2 - 2,
        );
      }
    }

    this.drawExits(world);
    // Lâmpadas (F6d): um quadradinho aceso no centro do objeto.
    for (const p of world.darkness.lamps) {
      g.fillStyle(DARK_ART.lamp).fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4);
    }
    for (const pop of world.popups) this.drawPopup(pop, s);

    // Itens de power-up desenhados antes dos blocos ficam escondidos atrás deles ao sair.
    for (const item of world.powerItems) this.drawPowerItem(item);
    for (const block of world.blocks) this.drawBlock(block, s, world);

    for (const enemy of world.enemies) this.drawEnemy(enemy);
    this.drawBossFight(world);
    for (const mount of world.mounts) this.drawMount(mount);
    // Chave solta e o que o herói carrega (F5a).
    if (world.key) this.drawKey(world.key);
    if (world.carry?.kind === 'shell') this.drawEnemy(world.carry.shell);
    else if (world.carry) this.drawKey(carriedBox(world.carry));

    for (const shot of world.shots) {
      g.fillStyle(OBJECT_COLORS.enemyOutline).fillRect(
        Math.round(shot.x),
        Math.round(shot.y),
        shot.width,
        shot.height,
      );
      g.fillStyle(POWER_COLORS.shot).fillRect(
        Math.round(shot.x) + 1,
        Math.round(shot.y) + 1,
        shot.width - 2,
        shot.height - 2,
      );
    }

    for (const spark of world.sparks) {
      const x = Math.round(spark.x);
      const y = Math.round(spark.y);
      g.fillStyle(POWER_COLORS.spark).fillRect(x, y, spark.width, spark.height);
      g.fillStyle(POWER_COLORS.sparkCore).fillRect(x + 2, y + 2, spark.width - 4, spark.height - 4);
    }
  }

  /** Fita do fim (dois postes e a fita entre eles) e a fechadura da saída secreta (F5a). */
  private drawExits(world: World): void {
    const g = this.g;
    if (world.goal) {
      const { x, y, width, height } = world.goal;
      const post = GOAL_ART.post;
      g.fillStyle(OBJECT_COLORS.goalPost);
      g.fillRect(x, y, post, height);
      g.fillRect(x + width - post, y, post, height);
      if (!world.clear || world.clear.exit !== 'normal') {
        const tape = tapeBox(world.goal, world.steps);
        g.fillStyle(OBJECT_COLORS.tape).fillRect(
          x + post,
          Math.round(tape.y),
          width - 2 * post,
          tape.height,
        );
      }
    }
    if (world.keyhole) {
      const { x, y, width, height } = world.keyhole;
      const { keyholeHead: head, keyholeSlot: slot } = GOAL_ART;
      g.fillStyle(OBJECT_COLORS.keyholeFrame).fillRect(x, y, width, height);
      g.fillStyle(OBJECT_COLORS.keyhole);
      g.fillRect(x + (width - head) / 2, y + height / 4, head, head);
      g.fillRect(x + (width - slot) / 2, y + height / 4 + head, slot, height / 2 - head / 2);
    }
  }

  /**
   * Chefe (F5e): corpo na cor dele, barriga com a faixa da fase de ataque e olhos (fechados
   * quando tonto ou descansando). Rolando fica mais baixo; depois de um acerto pisca; vencido
   * fica apagado. Também as ondas de choque e a parede que fecha a arena.
   */
  private drawBossFight(world: World): void {
    const g = this.g;
    const boss = world.boss;
    if (!boss) return;
    const s = world.level.tileSize;
    if (boss.active && world.arena) {
      const x = arenaWallCol(world.arena, s) * s;
      g.fillStyle(BOSS_ART.wall).fillRect(x, 0, s, world.level.height);
      g.fillStyle(OBJECT_COLORS.enemyOutline).fillRect(x + s - 1, 0, 1, world.level.height);
    }
    for (const w of world.waves) {
      g.fillStyle(BOSS_ART.wave).fillRect(Math.round(w.x), Math.round(w.y), w.width, w.height);
    }
    const info = this.content.bosses.get(boss.creature);
    if (!info) return;
    if (boss.mode === 'hurt' && Math.floor(boss.modeSteps / BOSS_ART.blinkSteps) % 2 === 1) return;
    if (boss.behavior === 'serpent') {
      this.drawSerpent(boss, info.color);
      return;
    }
    if (boss.behavior === 'burrower') {
      this.drawBurrower(boss, info.color);
      return;
    }
    let box: Box = boss;
    if (boss.mode === 'roll') box = bottomPart(box, BOSS_ART.rollHeight);
    const x = Math.round(box.x);
    const y = Math.round(box.y);
    const alpha = boss.mode === 'defeated' ? EFFECTS.defeatedAlpha : 1;
    g.fillStyle(OBJECT_COLORS.enemyOutline, alpha).fillRect(x, y, box.width, box.height);
    g.fillStyle(info.color, alpha).fillRect(x + 1, y + 1, box.width - 2, box.height - 2);
    const bellyTop = y + Math.round(box.height / 2);
    g.fillStyle(BOSS_ART.belly, alpha).fillRect(
      x + 6,
      bellyTop,
      box.width - 12,
      box.height / 2 - 2,
    );
    const stripe = BOSS_ART.phaseColors[phaseOf(boss) - 1];
    g.fillStyle(stripe, alpha).fillRect(x + 6, bellyTop, box.width - 12, 3);
    if (boss.mode === 'roll') return;
    const closed = boss.mode === 'dizzy' || boss.mode === 'rest' || boss.mode === 'defeated';
    const eyeY = y + 8;
    const eyeH = closed ? 1 : 3;
    const front = boss.dir > 0 ? x + box.width - 12 : x + 6;
    g.fillStyle(BOSS_ART.eye, alpha);
    g.fillRect(front, eyeY, 3, eyeH);
    g.fillRect(front + 5, eyeY, 3, eyeH);
  }

  /**
   * Chefe serpente (F6c), provisório: corpo na cor do chefe, a faixa da fase de ataque logo
   * abaixo da cabeça e os olhos na frente. Submerso, só uma sombra escura na água; vencido,
   * apagado. O que fica abaixo da superfície é desenhado mais escuro.
   */
  private drawSerpent(boss: SerpentBoss, color: number): void {
    const g = this.g;
    const x = Math.round(boss.x);
    const y = Math.round(boss.y);
    const surface = boss.pool.surface;
    if (boss.mode === 'under') {
      g.fillStyle(BOSS_ART.shadow, BOSS_ART.shadowAlpha).fillRect(x, surface + 2, boss.width, 4);
      return;
    }
    const alpha = boss.mode === 'defeated' ? EFFECTS.defeatedAlpha : 1;
    g.fillStyle(OBJECT_COLORS.enemyOutline, alpha).fillRect(x, y, boss.width, boss.height);
    g.fillStyle(color, alpha).fillRect(x + 1, y + 1, boss.width - 2, boss.height - 2);
    const stripe = BOSS_ART.phaseColors[phaseOf(boss) - 1];
    g.fillStyle(stripe, alpha).fillRect(x + 1, y + 10, boss.width - 2, 3);
    const front = boss.dir > 0 ? x + boss.width - 9 : x + 3;
    const closed = boss.mode === 'defeated' || boss.mode === 'hurt';
    g.fillStyle(BOSS_ART.eye, alpha).fillRect(front, y + 4, 6, closed ? 1 : 3);
    // Parte submersa mais escura.
    const below = y + boss.height - surface;
    if (below > 0) {
      g.fillStyle(BOSS_ART.shadow, BOSS_ART.shadowAlpha).fillRect(x, surface, boss.width, below);
    }
  }

  /**
   * Chefe que cava (F6f), provisório: corpo em segmentos na cor do chefe, a faixa da fase de
   * ataque e os olhos na cabeça (fechados quando parado, tonto ou vencido). O que está abaixo
   * do chão não aparece; no aviso, poeira tremendo no ponto de saída. As pedras do teto
   * mostram uma sombra no chão antes de cair.
   */
  private drawBurrower(boss: BurrowerBoss, color: number): void {
    const g = this.g;
    const floor = boss.area.floor;
    for (const r of boss.rocks) {
      if (r.wait > 0) {
        g.fillStyle(BOSS_ART.shadow, BOSS_ART.shadowAlpha).fillRect(
          Math.round(r.x),
          floor - 2,
          r.width,
          2,
        );
        continue;
      }
      g.fillStyle(OBJECT_COLORS.enemyOutline).fillRect(
        Math.round(r.x),
        Math.round(r.y),
        r.width,
        r.height,
      );
      g.fillStyle(BOSS_ART.rock).fillRect(
        Math.round(r.x) + 1,
        Math.round(r.y) + 1,
        r.width - 2,
        r.height - 2,
      );
    }
    const x = Math.round(boss.x);
    if (boss.mode === 'warn') {
      const shake = Math.floor(boss.modeSteps / BOSS_ART.dustShakeSteps) % 2;
      g.fillStyle(BOSS_ART.dust).fillRect(x + shake, floor - 4, boss.width, 4);
      return;
    }
    const y = Math.round(boss.y);
    const visible = Math.min(boss.height, floor - y);
    if (visible <= 0) return;
    const alpha = boss.mode === 'defeated' ? EFFECTS.defeatedAlpha : 1;
    const n = BOSS_ART.segments;
    const seg = boss.width / n;
    for (let i = 0; i < n; i++) {
      const sx = Math.round(boss.x + i * seg);
      g.fillStyle(OBJECT_COLORS.enemyOutline, alpha).fillRect(sx, y, Math.ceil(seg), visible);
      g.fillStyle(color, alpha).fillRect(sx + 1, y + 1, Math.ceil(seg) - 2, visible - 2);
    }
    const stripe = BOSS_ART.phaseColors[phaseOf(boss) - 1];
    g.fillStyle(stripe, alpha).fillRect(
      x + 1,
      y + visible - 4,
      boss.width - 2,
      Math.min(3, visible),
    );
    const closed = ['rest', 'dizzy', 'defeated', 'hurt'].includes(boss.mode);
    const front = boss.dir > 0 ? x + boss.width - 9 : x + 3;
    g.fillStyle(BOSS_ART.eye, alpha).fillRect(front, y + 4, 6, closed ? 1 : 3);
  }

  /** Chave: cabeça quadrada com furo e a haste com um dente. */
  private drawKey(key: Box): void {
    const g = this.g;
    const x = Math.round(key.x);
    const y = Math.round(key.y);
    const half = key.height / 2;
    g.fillStyle(OBJECT_COLORS.enemyOutline).fillRect(x + 1, y + 1, half, half);
    g.fillStyle(OBJECT_COLORS.key).fillRect(x + 2, y + 2, half - 2, half - 2);
    g.fillRect(x + half, y + half / 2, key.width - half - 1, 2);
    g.fillRect(x + key.width - 4, y + half / 2, 2, half / 2 + 2);
  }

  private drawPopup(pop: Popup, s: number): void {
    const g = this.g;
    if (pop.kind === 'coin') {
      const rise = EFFECTS.coinPopHeight * (1 - pop.steps / stepsFor(EFFECTS.coinPopTime));
      g.fillStyle(OBJECT_COLORS.coin).fillRect(
        pop.x + s / 4,
        Math.round(pop.y - s - rise),
        s / 2,
        s - 4,
      );
      return;
    }
    // Quatro pedaços que se abrem para os lados e caem.
    const t = 1 - pop.steps / stepsFor(EFFECTS.debrisTime);
    const spread = EFFECTS.debrisSpread * t;
    const fall = EFFECTS.debrisFall * t * t;
    const piece = s / 4;
    g.fillStyle(OBJECT_COLORS.brick);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      const x = pop.x + s / 2 - piece / 2 + dx * (piece + spread);
      const y = pop.y + dy * (s / 2) + fall - (1 - dy) * spread;
      g.fillRect(Math.round(x), Math.round(y), piece, piece);
    }
  }

  /** Montaria: corpo com contorno e a cabeça do lado para onde olha; a que foge fica apagada. */
  private drawMount(m: Mount): void {
    const info = this.content.mounts.get(m.creature);
    if (!info) return;
    const g = this.g;
    const x = Math.round(m.x);
    const y = Math.round(m.y);
    const alpha = m.state === 'flee' ? EFFECTS.defeatedAlpha : 1;
    g.fillStyle(OBJECT_COLORS.enemyOutline, alpha).fillRect(x, y, m.width, m.height);
    g.fillStyle(info.color, alpha).fillRect(x + 1, y + 1, m.width - 2, m.height - 2);
    const head = MOUNT_ART.head;
    const headX = m.dir > 0 ? x + m.width - head / 2 : x - head / 2;
    g.fillStyle(OBJECT_COLORS.enemyOutline, alpha).fillRect(headX, y - head / 2, head, head);
    g.fillStyle(info.color, alpha).fillRect(headX + 1, y - head / 2 + 1, head - 2, head - 2);
    // Inimigo na boca (aquática, pronto para cuspir) ou pulo extra guardado (de terra).
    if (m.stomach || m.bonusJumps > 0) {
      g.fillStyle(POWER_COLORS.shot).fillRect(x + m.width / 2 - 2, y + 4, 4, 4);
    }
  }

  private drawPowerItem(item: PowerItem): void {
    const color = powerColor(this.content.items, item.power);
    if (color === null) return;
    const x = Math.round(item.x);
    const y = Math.round(item.y);
    this.g
      .fillStyle(POWER_COLORS.itemOutline)
      .fillRect(x + 1, y + 1, item.width - 2, item.height - 2);
    this.g.fillStyle(color).fillRect(x + 2, y + 2, item.width - 4, item.height - 4);
  }

  private drawBlock(block: Block, s: number, world: World): void {
    const g = this.g;
    const lift = block.bumpSteps > 0 ? EFFECTS.blockBumpHeight : 0;
    const x = block.col * s;
    const y = block.row * s - lift;
    switch (block.kind) {
      case 'question':
        g.fillStyle(OBJECT_COLORS.question).fillRect(x, y, s, s);
        g.fillStyle(OBJECT_COLORS.questionMark).fillRect(x + s / 2 - 2, y + 3, 4, 6);
        g.fillRect(x + s / 2 - 2, y + s - 5, 4, 2);
        break;
      case 'brick':
        g.fillStyle(OBJECT_COLORS.brick).fillRect(x, y, s, s);
        g.fillStyle(OBJECT_COLORS.brickLine);
        g.fillRect(x, y + s / 2, s, 1);
        g.fillRect(x + s / 2, y, 1, s / 2);
        break;
      case 'note':
        g.fillStyle(OBJECT_COLORS.note).fillRect(x, y, s, s);
        g.fillStyle(OBJECT_COLORS.noteMark).fillRect(x + s / 2 - 3, y + s / 2, 4, 4);
        g.fillRect(x + s / 2, y + 3, 1, s / 2);
        break;
      case 'used':
        g.fillStyle(OBJECT_COLORS.used).fillRect(x, y, s, s);
        break;
      case 'hidden':
        if (this.showHidden)
          g.lineStyle(1, OBJECT_COLORS.hidden).strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
        break;
      case 'roulette': {
        // Bloco da roleta (F5c): o item da vez, na cor dele; o já parado tem moldura apagada.
        const cell = world.roulette?.cells.find((c) => c.col === block.col && c.row === block.row);
        if (!cell) break;
        const power = ROULETTE.symbols[symbolAt(cell, world.steps)];
        const stopped = cell.symbol !== null;
        g.fillStyle(stopped ? MENU_STYLE.rouletteStopped : MENU_STYLE.rouletteFrame);
        g.fillRect(x, y, s, s);
        g.fillStyle(OBJECT_COLORS.enemyOutline).fillRect(x + 2, y + 2, s - 4, s - 4);
        g.fillStyle(powerColor(this.content.items, power) ?? OBJECT_COLORS.used);
        g.fillRect(x + 4, y + 4, s - 8, s - 8);
        break;
      }
    }
  }

  private drawEnemy(e: Enemy): void {
    const creature = this.content.creatures.get(e.creature);
    const full = { x: e.x, y: e.y, width: e.width, height: e.height };
    let box = e.behavior === 'piper' ? piperVisibleBox(e) : full;
    if (!creature || !box) return;
    // Pisado fica achatado; a concha fica mais baixa que o inimigo andando.
    const shrink =
      e.state === 'squashed'
        ? EFFECTS.squashedHeight
        : e.behavior === 'shell' && (e.state === 'shell' || e.state === 'slide')
          ? EFFECTS.shellHeight
          : 1;
    if (shrink < 1) box = bottomPart(box, shrink);
    const x = Math.round(box.x);
    const y = Math.round(box.y);
    this.g.fillStyle(OBJECT_COLORS.enemyOutline).fillRect(x, y, box.width, box.height);
    this.g
      .fillStyle(creature.color, isDefeated(e) ? EFFECTS.defeatedAlpha : 1)
      .fillRect(x + 1, y + 1, box.width - 2, box.height - 2);
  }
}

/** Parte de baixo da caixa, com `fraction` da altura. */
function bottomPart(box: Box, fraction: number): Box {
  const height = Math.round(box.height * fraction);
  return { ...box, y: box.y + box.height - height, height };
}
