import Phaser from 'phaser';
import { music } from '../audio/music';
import { sfx } from '../audio/sfx';
import { PadNav } from '../input/padNav';
import { CHARACTERS } from '../characters/characters';
import { PICKER_COLUMNS, allConfirmed, cancelPick, confirmPick, createPicker, finalizeChoices, moveCursor } from '../characters/picker';
import type { PickerState } from '../characters/picker';
import type { GameSession } from './GameScene';
import { addCardArt } from '../render/CharacterView';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../render/layout';
import { addMenuBackground } from '../render/menuBackground';
import { needsTeamsScreen } from '../menu/teamsModel';
import { bindPadHint } from '../input/padHints';
import { POWER_INFO, SUPER_HOW } from '../characters/powerInfo';

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
/** Ajuste do tamanho da arte na escolha (1 = padrão): Lucas -15%, Ana e Filippe -10%. */
const CARD_ART_SCALE: Record<string, number> = { lucas: 0.727, 'ana-julia': 0.81, filippe: 0.81, vanessa: 0.95, waleska: 0.9, ceci: 0.81 };
const CARD_W = 184;
const CARD_H = 250;
const GAP = 12;
const TOP = 190;

/** Cor e teclas de cada pessoa. Jogando sozinho, o jogador 1 aceita as duas formas de teclado. */
const PLAYERS = [
  { label: 'Jogador 1', color: 0xff5c8a, hex: '#ff5c8a', left: ['A'], right: ['D'], up: ['W'], down: ['S'], confirm: ['SPACE'], cancel: ['ESC'], info: ['E'] },
  { label: 'Jogador 2', color: 0x2dc7ff, hex: '#2dc7ff', left: ['LEFT', 'NUMPAD_FOUR'], right: ['RIGHT', 'NUMPAD_SIX'], up: ['UP', 'NUMPAD_EIGHT'], down: ['DOWN', 'NUMPAD_TWO'], confirm: ['ENTER'], cancel: ['BACKSPACE'], info: ['NUMPAD_ZERO', 'SLASH'] },
  { label: 'Jogador 3', color: 0x7ed957, hex: '#7ed957', left: [], right: [], up: [], down: [], confirm: [], cancel: [], info: [] },
  { label: 'Jogador 4', color: 0xb388ff, hex: '#b388ff', left: [], right: [], up: [], down: [], confirm: [], cancel: [], info: [] },
  { label: 'Jogador 5', color: 0xffd43b, hex: '#ffd43b', left: [], right: [], up: [], down: [], confirm: [], cancel: [], info: [] },
] as const;

/** Jogadores de 3 em diante usam só o controle de videogame. */
const KEYBOARD_PLAYERS = 2;

/**
 * Escolha de personagem: cada pessoa move o cursor e confirma. Os inimigos do computador recebem
 * personagens sorteados entre os que sobraram. A lógica está em characters/picker.ts (com testes).
 */
export class SelectScene extends Phaser.Scene {
  private session!: GameSession;
  private picker!: PickerState;
  private overlay: Phaser.GameObjects.GameObject[] = [];
  /** Janela de detalhes aberta (vazia = fechada). */
  private modal: Phaser.GameObjects.GameObject[] = [];
  private humans = 1;
  private padNav!: PadNav;

  constructor() {
    super({ key: 'Select' });
  }

  init(data: GameSession): void {
    this.session = data;
  }

  create(): void {
    music.playMenu();
    this.humans = this.session.config.players;
    this.picker = createPicker(this.humans);
    this.overlay = [];
    this.modal = [];
    addMenuBackground(this);
    this.add
      .text(SCREEN_WIDTH / 2, 70, 'ESCOLHA SEU PERSONAGEM', { fontFamily: FONT, fontSize: '56px', fontStyle: 'bold', color: '#ffe66d', stroke: '#1b1f3b', strokeThickness: 8 })
      .setOrigin(0.5);

    const steps = needsTeamsScreen(this.session.config.players, this.session.config.enemies) ? 5 : 4;
    this.add.text(SCREEN_WIDTH / 2, 124, `Passo 3 de ${steps}`, { fontFamily: FONT, fontSize: '24px', color: '#ffffff', stroke: '#1b1f3b', strokeThickness: 4 }).setOrigin(0.5);

    // Grade de cartões (fixa)
    CHARACTERS.forEach((character, index) => {
      const { x, y } = this.cardCenter(index);
      const hex = `#${character.color.toString(16).padStart(6, '0')}`;
      this.add.rectangle(x, y, CARD_W, CARD_H, 0x1b1f3b, 0.8).setStrokeStyle(3, 0x8d99ff);
      addCardArt(this, character, x, y - 22, 54, 185 * (CARD_ART_SCALE[character.id] ?? 1));
      this.add.text(x, y + 82, character.name, { fontFamily: FONT, fontSize: '28px', fontStyle: 'bold', color: hex, stroke: '#0b0c1a', strokeThickness: 4 }).setOrigin(0.5);
    });

    bindPadHint(this, this.add
      .text(SCREEN_WIDTH / 2, SCREEN_HEIGHT - 60, '', { fontFamily: FONT, fontSize: '24px', color: '#ffffff' })
      .setOrigin(0.5), (this.humans === 1 ? 'Setas ou W A S D mover     Espaço ou Enter confirmar     Esc voltar' : this.humans === 2 ? 'Jogador 1: W A S D + Espaço     Jogador 2: setas ou 2 4 8 6 + Enter     Esc/Backspace ou B: desfazer ou voltar' : 'Jogadores 1 e 2: teclado ou controles 1 e 2     Jogadores 3 em diante: controle de mesmo número     A confirma, B volta'), 'Direcional ou alavanca mover     A confirmar     B voltar');

    bindPadHint(this, this.add
      .text(SCREEN_WIDTH / 2, SCREEN_HEIGHT - 100, '', { fontFamily: FONT, fontSize: '22px', color: '#ffe66d', stroke: '#1b1f3b', strokeThickness: 4 })
      .setOrigin(0.5), this.humans === 2 ? 'Detalhes do personagem: E (jogador 1) ou 0 / barra (jogador 2); ou aperte de novo a confirmação' : 'Detalhes do personagem: E, ou aperte de novo a confirmação', 'Detalhes do personagem: Y, ou aperte A de novo');

    this.bindKeys();
    this.padNav = new PadNav(this);
    this.render();
  }

  private cardCenter(index: number): { x: number; y: number } {
    const col = index % PICKER_COLUMNS;
    const row = Math.floor(index / PICKER_COLUMNS);
    const rowCount = Math.min(PICKER_COLUMNS, CHARACTERS.length - row * PICKER_COLUMNS);
    const rowWidth = rowCount * CARD_W + (rowCount - 1) * GAP;
    return { x: SCREEN_WIDTH / 2 - rowWidth / 2 + CARD_W / 2 + col * (CARD_W + GAP), y: TOP + CARD_H / 2 + row * (CARD_H + GAP) };
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const bind = (names: readonly string[], action: () => void): void => {
      for (const name of names) keyboard.addKey(name).on('down', action);
    };
    for (let who = 0; who < Math.min(this.humans, KEYBOARD_PLAYERS); who++) {
      const keys = PLAYERS[who]!;
      // Sozinho, o jogador 1 também aceita as setas e o Enter (como no menu).
      const solo = this.humans === 1;
      bind(solo ? [...keys.left, 'LEFT'] : keys.left, () => this.move(who, -1, 0));
      bind(solo ? [...keys.right, 'RIGHT'] : keys.right, () => this.move(who, 1, 0));
      bind(solo ? [...keys.up, 'UP'] : keys.up, () => this.move(who, 0, -1));
      bind(solo ? [...keys.down, 'DOWN'] : keys.down, () => this.move(who, 0, 1));
      bind(solo ? [...keys.confirm, 'ENTER'] : keys.confirm, () => this.confirm(who));
      bind(keys.cancel, () => this.cancel(who));
      bind(solo ? [...keys.info, 'I'] : keys.info, () => this.info(who));
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard.removeAllKeys(true));
  }

  /** Controle de videogame: o controle N escolhe pelo jogador N (sozinho, qualquer controle vale para o jogador 1). */
  update(time: number): void {
    if (!this.padNav) return;
    for (const { pad, action } of this.padNav.poll(time)) {
      const who = Math.min(pad, this.humans - 1);
      if (action === 'left') this.move(who, -1, 0);
      else if (action === 'right') this.move(who, 1, 0);
      else if (action === 'up') this.move(who, 0, -1);
      else if (action === 'down') this.move(who, 0, 1);
      else if (action === 'confirm') this.confirm(who);
      else if (action === 'back') this.cancel(who);
      else if (action === 'info') this.info(who);
    }
  }

  private move(who: number, dx: -1 | 0 | 1, dy: -1 | 0 | 1): void {
    if (this.modal.length) return;
    const before = this.picker.cursor[who];
    moveCursor(this.picker, who, dx, dy);
    if (before !== this.picker.cursor[who]) sfx.play('tick');
    this.render();
  }

  private confirm(who: number): void {
    if (this.modal.length) {
      this.closeModal();
      return;
    }
    // Já confirmado e apertou a ação de novo: abre os detalhes do personagem.
    if (this.picker.confirmed[who]) {
      this.info(who);
      return;
    }
    if (!confirmPick(this.picker, who)) {
      sfx.play('hit'); // outra pessoa já escolheu este
      return;
    }
    sfx.play('confirm');
    this.render();
    if (allConfirmed(this.picker)) {
      // Sortear aqui é permitido: só o core não pode usar Math.random.
      const characters = finalizeChoices(this.picker, this.session.config.enemies, Math.random);
      const session = { ...this.session, characters };
      // Com 3 ou mais jogadores vem a tela de times; senão, direto para a fase.
      if (needsTeamsScreen(this.session.config.players, this.session.config.enemies)) this.scene.start('Teams', session);
      else this.scene.start('Setup', { screen: 'stage', session });
    }
  }

  /** Esc: desfaz a confirmação de quem já confirmou; sem nada a desfazer, volta às regras. */
  private cancel(who: number): void {
    if (this.modal.length) {
      this.closeModal();
      return;
    }
    if (cancelPick(this.picker, who)) {
      this.render();
      return;
    }
    if (this.picker.confirmed.every((done) => !done)) this.scene.start('Setup', { screen: 'rules' });
  }

  /** Abre (ou fecha) a janela com os detalhes do personagem sob o cursor de quem apertou. */
  private info(who: number): void {
    if (this.modal.length) {
      this.closeModal();
      return;
    }
    const character = CHARACTERS[this.picker.cursor[who]!];
    if (!character) return;
    sfx.play('tick');
    const hex = `#${character.color.toString(16).padStart(6, '0')}`;
    const power = POWER_INFO[character.id];
    const cx = SCREEN_WIDTH / 2;
    const cy = SCREEN_HEIGHT / 2;
    const push = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      this.modal.push(object);
      return object;
    };
    const dim = push(this.add.rectangle(cx, cy, SCREEN_WIDTH, SCREEN_HEIGHT, 0x05060f, 0.78).setDepth(20).setInteractive());
    dim.on('pointerdown', () => this.closeModal());
    push(this.add.rectangle(cx, cy, 1160, 560, 0x1b1f3b, 0.97).setStrokeStyle(6, character.color).setDepth(21));
    const art = addCardArt(this, character, cx - 380, cy + 10, 120, 440 * (CARD_ART_SCALE[character.id] ?? 1)).setDepth(22);
    push(art);
    const text = (x: number, y: number, value: string, size: number, color: string, wrap = 0): Phaser.GameObjects.Text =>
      push(this.add
        .text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#0b0c1a', strokeThickness: size >= 30 ? 6 : 0, wordWrap: wrap ? { width: wrap } : undefined, lineSpacing: 6 })
        .setDepth(22));
    text(cx - 150, cy - 240, character.name, 64, hex).setStyle({ fontStyle: 'bold' });
    if (power) {
      text(cx - 150, cy - 150, 'SUPERPODER', 20, '#9aa3d8');
      text(cx - 150, cy - 124, power.name, 44, '#ffe66d').setStyle({ fontStyle: 'bold' });
      text(cx - 150, cy - 56, power.what, 28, '#ffffff', 600);
      text(cx - 150, cy + 50, 'HISTÓRIA', 20, '#9aa3d8');
      text(cx - 150, cy + 76, power.story, 26, '#e3e7ff', 600);
      text(cx - 150, cy + 190, SUPER_HOW, 20, '#9aa3d8', 600);
    }
    text(cx, cy + 300, 'Qualquer botão fecha', 22, '#ffe66d').setOrigin(0.5, 0);
  }

  private closeModal(): void {
    for (const object of this.modal) object.destroy();
    this.modal = [];
    sfx.play('tick');
  }

  /** Cursores (molduras coloridas) e marcas de "pronto". */
  private render(): void {
    for (const object of this.overlay) object.destroy();
    this.overlay = [];
    this.picker.cursor.forEach((index, who) => {
      const { x, y } = this.cardCenter(index);
      const keys = PLAYERS[who]!;
      const offset = [-8, 8, -8, 8, 0][who] ?? 0;
      const offsetY = [-8, -8, 8, 8, 0][who] ?? 0;
      const done = this.picker.confirmed[who]!;
      const frame = this.add.rectangle(x + offset, y + offsetY, CARD_W + 8, CARD_H + 8).setStrokeStyle(done ? 8 : 5, keys.color).setDepth(5);
      const tag = this.add
        .text(x + offset * 5, y - CARD_H / 2 + 6 + Math.floor(who / 2) * 26, done ? `${keys.label} ✔` : keys.label, { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#0b0c1a', backgroundColor: keys.hex, padding: { x: 8, y: 2 } })
        .setOrigin(0.5, 0)
        .setDepth(6);
      this.overlay.push(frame, tag);
    });
  }
}
