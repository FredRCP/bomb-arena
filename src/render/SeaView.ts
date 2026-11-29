import Phaser from 'phaser';
import { OCTOPUS_REACH, OCTOPUS_SWING_TICKS, OCTOPUS_WARN_TICKS } from '../config/hazards';
import type { GameState, SeaState } from '../core';
import { TILE_SIZE } from './ArenaRenderer';
import { themeById, themeKey } from './theme';

// Fundo do Mar: faixas de correnteza (setas animadas), tubarão (sombra de aviso + nado) e polvo (tentacolada que prende).
// Só desenho; as regras estão em core/sea.ts.

const SHARK_SHOW_SCALE = 0.78; // sobre o quadro de 300 x 170 (o tubarão tem ~197 px de largura nele)
const OCTO_SHOW_SCALE = 0.6; // sobre o quadro de 200 x 250 (pés em y = 246)
const OCTO_FEET = 246;

export function seaKey(name: string): string {
  return themeKey(themeById('sea'), name);
}

export class SeaView {
  private readonly scene: Phaser.Scene;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly top: Phaser.GameObjects.Graphics;
  private readonly currentImages: Phaser.GameObjects.Image[] = [];
  private sharkImage: Phaser.GameObjects.Image | null = null;
  private octopusImage: Phaser.GameObjects.Image | null = null;
  private readonly sharkOk: boolean;
  private readonly octopusOk: boolean;
  private readonly currentOk: boolean;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.g = scene.add.graphics().setDepth(9.1);
    this.top = scene.add.graphics().setDepth(12.5);
    const has = (n: string): boolean => scene.textures.exists(seaKey(n));
    this.sharkOk = [1, 2, 3, 4, 5, 6].every((i) => has(`shark${i}`));
    this.octopusOk = [1, 2, 3, 4, 5].every((i) => has(`octopus${i}`));
    this.currentOk = [1, 2, 3, 4].every((i) => has(`current${i}`));
  }

  update(state: GameState): void {
    this.g.clear();
    this.top.clear();
    this.drawCurrents(state);
    const sea = state.hazards?.sea;
    if (!sea) return;
    this.drawShark(state, sea.shark);
    this.drawOctopus(sea.octopus, state.tick);
  }

  /** Setas da correnteza: o quadro troca a cada 8 passos; o desenho é virado para o sentido da faixa. */
  private drawCurrents(state: GameState): void {
    const lanes = state.hazards?.currents ?? [];
    if (!this.currentOk) return;
    const frame = Math.floor(state.tick / 8) % 4 + 1;
    let used = 0;
    for (const lane of lanes) {
      if (lane.cells.length === 0) continue;
      const cols = lane.cells.map((i) => i % state.arena.cols);
      const row = Math.floor(lane.cells[0]! / state.arena.cols);
      const c0 = Math.min(...cols);
      const len = Math.max(...cols) - c0 + 1;
      const n = Math.max(1, Math.round(len / 2));
      const w = (len * TILE_SIZE) / n;
      for (let k = 0; k < n; k++) {
        let image = this.currentImages[used];
        if (!image) {
          image = this.scene.add.image(0, 0, seaKey('current1')).setOrigin(0, 0).setDepth(0.87);
          this.currentImages.push(image);
        }
        used += 1;
        image.setTexture(seaKey(`current${frame}`)).setVisible(true).setAlpha(0.85).setFlipX(lane.dx < 0);
        image.setPosition(c0 * TILE_SIZE + k * w, row * TILE_SIZE).setDisplaySize(w, TILE_SIZE);
      }
    }
    for (let i = used; i < this.currentImages.length; i++) this.currentImages[i]!.setVisible(false);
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
      g.fillStyle(0x02121f, 0.45).fillEllipse(sx, cy + 10, 150 * grow, 34 * grow);
    }
    if (shark.phase === 'swim') {
      const x = shark.x * TILE_SIZE;
      g.fillStyle(0x02121f, 0.3).fillEllipse(x, cy + 26, 140, 26);
      if (this.sharkOk) {
        const frame = Math.floor(t / 5) % 6 + 1;
        if (!this.sharkImage) this.sharkImage = this.scene.add.image(0, 0, seaKey('shark1')).setDepth(12.4);
        this.sharkImage.setTexture(seaKey(`shark${frame}`)).setVisible(true);
        this.sharkImage.setScale(SHARK_SHOW_SCALE * shark.dir, SHARK_SHOW_SCALE).setPosition(x, cy - 4 + Math.sin(t / 4) * 2);
      } else {
        this.top.fillStyle(0x6d8ea8, 1).fillEllipse(x, cy, 130, 46);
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
