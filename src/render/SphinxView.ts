import Phaser from 'phaser';
import { SPHINX_RED_TICKS } from '../config/hazards';
import type { GameState } from '../core';
import { TILE_SIZE, sphinxBustBox } from './ArenaRenderer';

// Fúria da esfinge (Egito): a esfinge fica vermelha e pisca, as 3 fileiras avisam em vermelho e as flechas mortais varrem a arena.
// Só desenho; as regras estão em core/sphinx.ts.

export class SphinxView {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly rage: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(9.4);
    this.rage = scene.add.graphics().setDepth(11.5);
  }

  update(state: GameState): void {
    const sp = state.hazards?.sphinxRage;
    const g = this.g;
    g.clear();
    this.rage.clear();
    if (!sp) return;
    const t = state.tick;
    const image = this.scene.data.get('sphinxImage') as Phaser.GameObjects.Image | undefined;
    if (image?.active) {
      if (sp.redTicks > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 0.45);
        const g8 = Math.round(0x50 - pulse * 0x30);
        image.setTint(Phaser.Display.Color.GetColor(255, g8, g8));
      } else image.clearTint();
    }
    if (sp.redTicks > 0) {
      // Olhos em chamas e um clarão vermelho que some aos poucos.
      const box = sphinxBustBox(state.arena.cols);
      const top = box.bottom - box.width * 0.975;
      const y = top + box.width * 0.285;
      const k = sp.redTicks / SPHINX_RED_TICKS;
      for (const dx of [-0.09, 0.09]) {
        const x = box.cx + dx * box.width;
        this.rage.fillStyle(0xff2200, 0.3 * k + 0.1).fillCircle(x, y, 16);
        this.rage.fillStyle(0xff6a3d, 0.7).fillCircle(x, y, 7);
        this.rage.fillStyle(0xffffff, 0.9).fillCircle(x, y, 2.6);
      }
      this.rage.fillStyle(0xff0000, 0.1 * k).fillRect(0, 0, state.arena.cols * TILE_SIZE, state.arena.rows * TILE_SIZE);
    }
    const width = state.arena.cols * TILE_SIZE;
    if (sp.phase === 'warn') {
      const left = sp.timer / 60;
      const on = Math.floor(left * 8) % 2 === 0;
      for (const row of sp.rows) {
        g.fillStyle(0xff1a1a, on ? 0.4 : 0.15).fillRect(TILE_SIZE, row * TILE_SIZE + 3, width - 2 * TILE_SIZE, TILE_SIZE - 6);
        if (on) {
          g.lineStyle(3, 0xffd0d0, 0.9).strokeRect(TILE_SIZE + 2, row * TILE_SIZE + 5, width - 2 * TILE_SIZE - 4, TILE_SIZE - 10);
        }
      }
    }
    if (sp.phase === 'fly') {
      sp.rows.forEach((row, i) => {
        const d = sp.dirs[i]!;
        const px = (d === 1 ? sp.x - 0.5 : state.arena.cols - sp.x + 0.5) * TILE_SIZE;
        const y = (row + 0.5) * TILE_SIZE;
        // Rastro vermelho e uma flecha grande de ponta escura (mortal).
        g.fillStyle(0xff3030, 0.22).fillRect(Math.min(px, px - d * 150), y - 5, 150, 10);
        for (const dy of [-16, 0, 16]) {
          const yy = y + dy;
          g.lineStyle(5, 0x3b2408, 1).lineBetween(px - d * 40, yy, px + d * 12, yy);
          g.fillStyle(0x23232b, 1).fillTriangle(px + d * 12, yy - 10, px + d * 12, yy + 10, px + d * 34, yy);
          g.fillStyle(0xd62828, 1).fillTriangle(px - d * 40, yy, px - d * 54, yy - 9, px - d * 46, yy);
          g.fillStyle(0xd62828, 1).fillTriangle(px - d * 40, yy, px - d * 54, yy + 9, px - d * 46, yy);
        }
      });
    }
  }
}
