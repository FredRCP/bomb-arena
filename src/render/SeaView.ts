import Phaser from 'phaser';
import { flightOffset, slideOffset } from '../core';
import { OCTOPUS_REACH, OCTOPUS_SWING_TICKS, OCTOPUS_WARN_TICKS } from '../config/hazards';
import type { GameState, SeaState } from '../core';
import { TILE_SIZE, type BlocksView } from './ArenaRenderer';
import { themeById, themeKey } from './theme';

// Fundo do Mar: faixas de correnteza (setas animadas), tubarão (sombra de aviso + nado) e polvo (tentacolada que prende).
// Só desenho; as regras estão em core/sea.ts.

const SHARK_SHOW_SCALE = 0.66; // sobre o quadro de 300 x 170 (o tubarão tem ~197 px de largura nele)
const OCTO_SHOW_SCALE = 0.6; // sobre o quadro de 200 x 250 (pés em y = 246)
const OCTO_FEET = 246;
const MINE_SHOW_WIDTH = 88; // o quadro da mina tem 128 px; a esfera com chifres ocupa uns 3/4 dele

export function seaKey(name: string): string {
  return themeKey(themeById('sea'), name);
}

export class SeaView {
  private readonly scene: Phaser.Scene;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly top: Phaser.GameObjects.Graphics;
  private readonly flow: Phaser.GameObjects.Graphics;
  private sharkImage: Phaser.GameObjects.Image | null = null;
  private octopusImage: Phaser.GameObjects.Image | null = null;
  private readonly mineImages = new Map<string, Phaser.GameObjects.Image>();
  private readonly mineOk: boolean;
  private readonly sharkOk: boolean;
  private readonly octopusOk: boolean;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.flow = scene.add.graphics().setDepth(0.87);
    this.g = scene.add.graphics().setDepth(9.1);
    this.top = scene.add.graphics().setDepth(12.5);
    const has = (n: string): boolean => scene.textures.exists(seaKey(n));
    this.mineOk = has('mine');
    this.sharkOk = [1, 2, 3, 4, 5, 6].every((i) => has(`shark${i}`));
    this.octopusOk = [1, 2, 3, 4, 5].every((i) => has(`octopus${i}`));
  }

  update(state: GameState): void {
    this.g.clear();
    this.top.clear();
    this.drawCurrents(state);
    this.drawMines(state);
    const sea = state.hazards?.sea;
    if (!sea) return;
    this.drawShark(state, sea.shark);
    this.drawOctopus(sea.octopus, state.tick);
  }

  /**
   * Correnteza: nada de faixa chapada. A água fica só um pouco mais clara no meio da fileira (esmaece nas bordas),
   * com fios de água ondulados e bolhinhas correndo no sentido da corrente.
   */
  private drawCurrents(state: GameState): void {
    const lanes = state.hazards?.currents ?? [];
    const g = this.flow;
    g.clear();
    const t = state.tick;
    for (const lane of lanes) {
      if (lane.cells.length === 0) continue;
      const cols = lane.cells.map((i) => i % state.arena.cols);
      const row = Math.floor(lane.cells[0]! / state.arena.cols);
      const c0 = Math.min(...cols);
      const x0 = c0 * TILE_SIZE;
      const len = (Math.max(...cols) - c0 + 1) * TILE_SIZE;
      const y0 = row * TILE_SIZE;
      const half = TILE_SIZE / 2;
      g.fillGradientStyle(0x9be7ff, 0x9be7ff, 0x9be7ff, 0x9be7ff, 0, 0, 0.2, 0.2).fillRect(x0, y0, len, half);
      g.fillGradientStyle(0x9be7ff, 0x9be7ff, 0x9be7ff, 0x9be7ff, 0.2, 0.2, 0, 0).fillRect(x0, y0 + half, len, half);
      // Fios de água: pedacinhos ondulados que andam; a ponta da frente é mais forte.
      const ramp = [0.05, 0.2, 0.36, 0.5, 0.58];
      for (let k = 0; k < 5; k++) {
        const speed = 1.5 + (k % 3) * 0.45;
        const span = 70 + (k % 2) * 26;
        const gap = 190 + k * 23;
        const y = y0 + 9 + k * 11.5;
        for (let n = 0; n * gap < len + gap; n++) {
          const head = (((n * gap + k * 53 + t * speed * lane.dx) % (len + gap)) + len + gap) % (len + gap) - span;
          for (let seg = 0; seg < ramp.length; seg++) {
            const u0 = (seg / ramp.length) * span;
            const u1 = ((seg + 1) / ramp.length) * span;
            const p0 = lane.dx > 0 ? head + u0 : head + span - u0;
            const p1 = lane.dx > 0 ? head + u1 : head + span - u1;
            if (p0 < 0 || p1 < 0 || p0 > len || p1 > len) continue;
            g.lineStyle(2.2, 0xe8fbff, ramp[seg]!);
            g.lineBetween(x0 + p0, y + Math.sin((p0 + t * 1.3) / 15) * 2.4, x0 + p1, y + Math.sin((p1 + t * 1.3) / 15) * 2.4);
          }
        }
      }
      // Bolhinhas levadas pela corrente.
      const count = Math.round(len / 46);
      for (let i = 0; i < count; i++) {
        const sp = 1.1 + (i % 4) * 0.35;
        const x = (((i * 97 + t * sp * lane.dx) % len) + len) % len;
        const y = y0 + 8 + ((i * 37) % 48) + Math.sin((t + i * 13) / 17) * 3;
        g.lineStyle(1.5, 0xffffff, 0.5).strokeCircle(x0 + x, y, 1.6 + (i % 3) * 0.9);
      }
    }
  }

  /**
   * As bombas do Fundo do Mar são minas marinhas (esfera de metal com chifres e corrente). A imagem pulsa, avisa com a
   * luz vermelha no topo (mais rápido perto de explodir) e fica azulada se estiver congelada.
   */
  private drawMines(state: GameState): void {
    const g = this.g;
    const live = new Set<string>();
    for (const bomb of state.bombs) {
      if (bomb.keg) continue;
      const slide = slideOffset(state, bomb);
      const fly = flightOffset(bomb);
      const cx = (bomb.col + 0.5 + slide.x + fly.x) * TILE_SIZE;
      const groundY = (bomb.row + 0.5 + slide.y + fly.y) * TILE_SIZE;
      const cy = groundY - fly.lift * TILE_SIZE;
      const frozen = (bomb.frozenTicks ?? 0) > 0;
      const urgency = bomb.ticksLeft < 60 ? 3 : 1;
      const pulse = frozen ? 1 : 1 + 0.05 * Math.sin((state.tick / 7) * urgency);
      g.fillStyle(0x02121f, 0.28 * (1 - Math.min(0.6, fly.lift / 2))).fillEllipse(cx, groundY + 24, 40, 11);
      if (this.mineOk) {
        const id = `${bomb.col},${bomb.row},${bomb.owner}`;
        live.add(id);
        let image = this.mineImages.get(id);
        if (!image) {
          image = this.scene.add.image(0, 0, seaKey('mine')).setOrigin(0.5, 0.5).setDepth(9);
          this.mineImages.set(id, image);
        }
        // O quadro tem 128 px: a esfera (sem a corrente) fica um pouco acima do meio.
        image.setScale((MINE_SHOW_WIDTH / 128) * pulse).setPosition(cx, cy + 8);
        frozen ? image.setTint(0x9fdcff) : image.clearTint();
      } else {
        g.fillStyle(0x3b4468, 1).fillCircle(cx, cy + 3, 20);
      }
      // Luz de aviso no topo: pisca; vermelha, ou branca-azulada se congelada.
      const on = frozen || state.tick % (urgency === 3 ? 10 : 24) < (urgency === 3 ? 5 : 12);
      g.fillStyle(frozen ? 0xdff6ff : on ? 0xff3b3b : 0x7a1414, 1).fillCircle(cx, cy - 27 * pulse, 4);
      g.lineStyle(2, 0x08121a, 0.9).strokeCircle(cx, cy - 27 * pulse, 4);
    }
    for (const [id, image] of this.mineImages) {
      if (!live.has(id)) {
        image.destroy();
        this.mineImages.delete(id);
      }
    }
  }

  private drawShark(state: GameState, shark: SeaState['shark']): void {
    const g = this.g;
    const arena = state.arena;
    const t = state.tick;
    const cy = (shark.row + 0.5) * TILE_SIZE;
    const W = arena.cols * TILE_SIZE;
    if (shark.phase === 'warn') {
      // Faixa escura na fileira, com setas correndo no sentido em que o tubarão vai nadar.
      const pulse = 0.14 + 0.1 * Math.sin(t / 5);
      g.fillStyle(0x06233a, pulse + 0.1).fillRect(TILE_SIZE, shark.row * TILE_SIZE + 6, W - 2 * TILE_SIZE, TILE_SIZE - 12);
      g.lineStyle(4, 0xffd54a, 0.75);
      for (let i = 0; i < arena.cols; i++) {
        const x = ((i * TILE_SIZE + (t * 2.2 * shark.dir)) % W + W) % W;
        if (x < TILE_SIZE || x > W - TILE_SIZE) continue;
        const s = 9 * shark.dir;
        g.lineBetween(x - s, cy - 9, x + s, cy).lineBetween(x + s, cy, x - s, cy + 9);
      }
      // Sombra do tubarão crescendo na entrada.
      const grow = 1 - shark.timer / 120;
      const sx = shark.dir > 0 ? TILE_SIZE * 1.2 : W - TILE_SIZE * 1.2;
      g.fillStyle(0x02121f, 0.45).fillEllipse(sx, cy + 10, 128 * grow, 29 * grow);
    }
    if (shark.phase === 'swim') {
      const x = shark.x * TILE_SIZE;
      g.fillStyle(0x02121f, 0.3).fillEllipse(x, cy + 24, 120, 22);
      if (this.sharkOk) {
        const frame = Math.floor(t / 5) % 6 + 1;
        if (!this.sharkImage) this.sharkImage = this.scene.add.image(0, 0, seaKey('shark1')).setDepth(12.4);
        this.sharkImage.setTexture(seaKey(`shark${frame}`)).setVisible(true);
        this.sharkImage.setScale(SHARK_SHOW_SCALE * shark.dir, SHARK_SHOW_SCALE).setPosition(x, cy - 4 + Math.sin(t / 4) * 2);
      } else {
        this.top.fillStyle(0x6d8ea8, 1).fillEllipse(x, cy, 110, 39);
      }
    } else this.sharkImage?.setVisible(false);
  }

  private drawOctopus(oc: SeaState['octopus'], t: number): void {
    const g = this.g;
    const cx = (oc.col + 0.5) * TILE_SIZE;
    const cy = (oc.row + 0.5) * TILE_SIZE;
    if (oc.phase === 'idle') {
      this.octopusImage?.setVisible(false);
      return;
    }
    if (oc.phase === 'warn') {
      // Bolhas subindo do chão e o polvo "emergindo" (cresce).
      const p = 1 - oc.ticks / OCTOPUS_WARN_TICKS;
      g.lineStyle(3, 0xe8fbff, 0.8);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + t / 12;
        g.strokeCircle(cx + Math.cos(a) * 20, cy + 14 - ((t * 0.7 + i * 11) % 40), 3 + (i % 2) * 2);
      }
      g.lineStyle(3, 0xff9ad5, 0.55 + 0.3 * Math.sin(t / 3)).strokeCircle(cx, cy + 6, 14 + 16 * p);
      this.octopusImage?.setVisible(false);
      return;
    }
    const e = oc.swing > 0 ? OCTOPUS_SWING_TICKS - oc.swing : -1;
    if (e >= 0 && e < 22) {
      // Antes da pancada, o alcance pisca em vermelho.
      const r = OCTOPUS_REACH * TILE_SIZE;
      this.g.fillStyle(0xff3b6b, 0.14 + 0.12 * Math.sin(t / 2)).fillRoundedRect(cx - r, cy - r, r * 2, r * 2, 14);
      this.g.lineStyle(3, 0xff3b6b, 0.8).strokeRoundedRect(cx - r, cy - r, r * 2, r * 2, 14);
    }
    g.fillStyle(0x02121f, 0.3).fillEllipse(cx, cy + 26, 84, 20);
    if (!this.octopusOk) {
      this.top.fillStyle(0x9c5fc7, 1).fillCircle(cx, cy, 24);
      return;
    }
    const frame = e < 0 ? 5 : e < 10 ? 2 : e < 26 ? 3 : e < 40 ? 4 : 5;
    if (!this.octopusImage) this.octopusImage = this.scene.add.image(0, 0, seaKey('octopus1')).setOrigin(0.5, 1).setDepth(12.3);
    const bob = e < 0 ? Math.sin(t / 9) * 1.5 : 0;
    this.octopusImage.setTexture(seaKey(`octopus${frame}`)).setVisible(true);
    this.octopusImage.setScale(OCTO_SHOW_SCALE).setPosition(cx, cy + 30 + bob);
    void OCTO_FEET;
  }
}

/**
 * Plantas e conchas balançam com a correnteza: cada bloco oscila em torno do "pé" (com defasagem por casa) e, nas
 * fileiras coladas a uma correnteza, balança mais e fica inclinado no sentido em que a água corre.
 */
export function swayBlocks(view: BlocksView, state: GameState): void {
  const t = state.tick;
  const lanes = state.hazards?.currents ?? [];
  const lean = new Map<number, number>();
  for (const lane of lanes) {
    if (lane.cells.length === 0) continue;
    const row = Math.floor(lane.cells[0]! / state.arena.cols);
    lean.set(row - 1, lane.dx);
    lean.set(row + 1, lane.dx);
  }
  const cols = state.arena.cols;
  for (const [index, image] of view.images) {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const dx = lean.get(row) ?? 0;
    const amp = dx !== 0 ? 4.2 : 2.4;
    const deg = Math.sin(t / 34 + col * 0.9 + row * 0.55) * amp + dx * 3.2;
    image.setAngle(deg);
  }
}
