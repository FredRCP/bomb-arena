import Phaser from 'phaser';
import { PIRATE_KEG_EVERY_TICKS, PIRATE_KEG_FUSE_TICKS, PIRATE_WARN_TICKS, TIDE_WARN_TICKS } from '../config/hazards';
import { tideColumns } from '../core';
import type { GameState } from '../core';
import { TILE_SIZE } from './ArenaRenderer';
import { themeById, themeKey } from './theme';

// Ilha dos Piratas: maré (água azul com espuma), piratas visitantes, barris de pólvora e baú do tesouro. Só desenho; as regras estão em core/pirates.ts.
// Usa as imagens pirate_*, keg e treasure; sem elas, desenha em código.

const WALK = 6;
const PIRATE_SHOW_HEIGHT = 108; // altura do pirata na tela, em pixels
const PIRATE_FRAME_H = 222; // altura do desenho dentro do quadro de 240

export class PiratesView {
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly scene: Phaser.Scene;
  private readonly ready: boolean;
  private readonly pirateImages = new Map<number, Phaser.GameObjects.Image>();
  private readonly faces = new Map<number, 1 | -1>();
  private readonly kegImages = new Map<string, Phaser.GameObjects.Image>();
  private treasureImage: Phaser.GameObjects.Image | null = null;
  private key(name: string): string {
    return themeKey(themeById('pirates'), name);
  }

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const names = ['pirate_idle', 'pirate_place', 'keg', 'treasure', ...Array.from({ length: WALK }, (_, i) => `pirate_walk${i + 1}`)];
    this.ready = names.every((n) => scene.textures.exists(themeKey(themeById('pirates'), n)));
    this.water = scene.add.graphics().setDepth(0.9);
    this.g = scene.add.graphics().setDepth(9.1);
  }

  update(state: GameState): void {
    const { water, g } = this;
    water.clear();
    g.clear();
    const pirates = state.hazards?.pirates;
    if (!pirates) return;
    const t = state.tick;
    const rows = state.arena.rows;
    const tide = pirates.tide;

    if (tide.phase !== 'idle') {
      const cols = tideColumns(state.arena.cols, tide.side);
      const x0 = Math.min(...cols) * TILE_SIZE;
      const w = cols.length * TILE_SIZE;
      const y0 = TILE_SIZE;
      const h = (rows - 2) * TILE_SIZE;
      const warnP = tide.phase === 'warn' ? 1 - tide.timer / TIDE_WARN_TICKS : 1;
      // A água cresce da parede para dentro: começa fina e enche a faixa toda.
      const depth = tide.phase === 'warn' ? 0.25 + 0.75 * warnP : 1;
      const wd = w * depth;
      const fx = tide.side < 0 ? x0 : x0 + w - wd;
      water.fillStyle(0x2a8fc7, tide.phase === 'warn' ? 0.28 + 0.2 * warnP : 0.55).fillRect(fx, y0, wd, h);
      water.fillStyle(0x7fd0f0, 0.25).fillRect(fx, y0, wd, h);
      for (let row = 1; row < rows - 1; row++) {
        const y = (row + 0.5) * TILE_SIZE;
        for (let k = 0; k < 4; k++) {
          const wx = fx + ((k * 61 + t * 0.9 + row * 23) % Math.max(10, wd));
          water.lineStyle(3, 0xffffff, 0.45).lineBetween(wx, y + Math.sin((t + k * 9) / 10) * 5, wx + 22, y + Math.sin((t + k * 9) / 10 + 1) * 5);
        }
      }
      // Espuma na ponta da água (a que está mais para dentro da ilha).
      const edge = tide.side < 0 ? fx + wd : fx;
      const blink = tide.phase === 'warn' && Math.floor(t / 8) % 2 === 0;
      for (let row = 0; row < (rows - 2) * 2; row++) {
        const y = y0 + (row + 0.5) * (TILE_SIZE / 2);
        water.fillStyle(blink ? 0xffe066 : 0xffffff, 0.8).fillCircle(edge + Math.sin(t / 9 + row) * 5, y, 9);
      }
    }

    const liveKegs = new Set<string>();
    for (const keg of pirates.crew.kegs) {
      const cx = (keg.col + 0.5) * TILE_SIZE;
      const cy = (keg.row + 0.5) * TILE_SIZE;
      const left = keg.ticks / PIRATE_KEG_FUSE_TICKS;
      const hot = keg.ticks < 50 && Math.floor(t / 4) % 2 === 0;
      if (this.ready) {
        const id = `${keg.col},${keg.row}`;
        liveKegs.add(id);
        let image = this.kegImages.get(id);
        if (!image) {
          image = this.scene.add.image(cx, cy + 24, this.key('keg')).setOrigin(0.5, 1).setDepth(9);
          this.kegImages.set(id, image);
        }
        const size = 54 * (1 + (hot ? 0.06 : 0));
        image.setDisplaySize(size, size);
        hot ? image.setTint(0xff9a80) : image.clearTint();
        if (keg.ticks < 50) {
          g.lineStyle(3, hot ? 0xffe066 : 0xff7a1a, 0.9);
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.strokeRoundedRect(cx + dc * TILE_SIZE - 26, cy + dr * TILE_SIZE - 26, 52, 52, 8);
        }
        continue;
      }
      g.fillStyle(0x000000, 0.25).fillEllipse(cx, cy + 22, 44, 14);
      g.fillStyle(hot ? 0xb83a2a : 0x6b4423, 1).fillRoundedRect(cx - 20, cy - 22, 40, 44, 10);
      g.fillStyle(0x8a5a2a, 1).fillRoundedRect(cx - 16, cy - 18, 32, 36, 8);
      g.lineStyle(3, 0x2b2b33, 1).lineBetween(cx - 20, cy - 8, cx + 20, cy - 8).lineBetween(cx - 20, cy + 8, cx + 20, cy + 8);
      g.fillStyle(0x15151c, 1).fillCircle(cx, cy, 8); // caveira simples: olho + sinal
      g.fillStyle(0xffffff, 1).fillCircle(cx - 3, cy - 2, 2).fillCircle(cx + 3, cy - 2, 2);
      g.lineStyle(3, 0x3d2412, 1).lineBetween(cx, cy - 22, cx + 6, cy - 32 + (1 - left) * 8);
      g.fillStyle(0xffd34a, 1).fillCircle(cx + 6 + Math.sin(t / 2) * 2, cy - 33 + (1 - left) * 8, 4 + Math.sin(t) * 1.5);
      if (keg.ticks < 50) {
        g.lineStyle(3, hot ? 0xffe066 : 0xff7a1a, 0.9);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.strokeRoundedRect(cx + dc * TILE_SIZE - 26, cy + dr * TILE_SIZE - 26, 52, 52, 8);
      }
    }

    for (const [id, image] of this.kegImages) {
      if (liveKegs.has(id)) continue;
      image.destroy();
      this.kegImages.delete(id);
    }

    if (pirates.crew.warning) {
      const w = pirates.crew.warning;
      const p = 1 - w.ticks / PIRATE_WARN_TICKS;
      g.lineStyle(4, 0xffe066, 0.4 + 0.5 * p).strokeCircle((w.col + 0.5) * TILE_SIZE, (w.row + 0.5) * TILE_SIZE, 14 + 22 * p);
    }

    const livePirates = new Set<number>();
    for (const p of pirates.crew.list) {
      const cx = p.x * TILE_SIZE;
      const cy = p.y * TILE_SIZE;
      if (this.ready) {
        livePirates.add(p.id);
        if (p.dx !== 0) this.faces.set(p.id, p.dx < 0 ? -1 : 1);
        const moving = p.dx !== 0 || p.dy !== 0;
        const placing = p.kegIn > PIRATE_KEG_EVERY_TICKS - 40;
        const frame = placing ? 'pirate_place' : moving ? `pirate_walk${(Math.floor(t / 6) + p.id) % WALK + 1}` : 'pirate_idle';
        let image = this.pirateImages.get(p.id);
        if (!image) {
          image = this.scene.add.image(cx, cy, this.key(frame)).setOrigin(0.5, 1).setDepth(9.1);
          this.pirateImages.set(p.id, image);
        }
        image.setTexture(this.key(frame));
        const k = PIRATE_SHOW_HEIGHT / PIRATE_FRAME_H;
        image.setScale(k * (this.faces.get(p.id) ?? 1), k).setPosition(cx, cy + 28);
        g.fillStyle(0x000000, 0.22).fillEllipse(cx, cy + 26, 40, 12);
        continue;
      }
      const bob = Math.sin(t / 4 + p.id) * 2;
      const face = p.dx < 0 ? -1 : 1;
      g.fillStyle(0x000000, 0.28).fillEllipse(cx, cy + 26, 40, 12);
      g.fillStyle(0x2f4a8a, 1).fillRoundedRect(cx - 15, cy - 8 + bob, 30, 30, 8); // casaco
      g.fillStyle(0xffffff, 1).fillRect(cx - 15, cy + 2 + bob, 30, 5).fillRect(cx - 15, cy + 12 + bob, 30, 5); // listras
      g.fillStyle(0xf1c27d, 1).fillCircle(cx, cy - 16 + bob, 13); // rosto
      g.fillStyle(0x15151c, 1).fillCircle(cx + face * 4, cy - 17 + bob, 5); // tapa-olho
      g.fillStyle(0x15151c, 1).fillRoundedRect(cx - 18, cy - 34 + bob, 36, 10, 4); // chapéu
      g.fillStyle(0x15151c, 1).fillTriangle(cx - 14, cy - 33 + bob, cx + 14, cy - 33 + bob, cx, cy - 46 + bob);
      g.fillStyle(0xffffff, 1).fillCircle(cx, cy - 36 + bob, 3);
      g.lineStyle(4, 0x3d2412, 1).lineBetween(cx + face * 15, cy + 2 + bob, cx + face * 26, cy + 12 + bob); // barril debaixo do braço (simples)
    }

    for (const [id, image] of this.pirateImages) {
      if (livePirates.has(id)) continue;
      image.destroy();
      this.pirateImages.delete(id);
      this.faces.delete(id);
    }

    const tr = pirates.treasure;
    if (this.ready && tr.cell) {
      const cx = (tr.cell.col + 0.5) * TILE_SIZE;
      const cy = (tr.cell.row + 0.5) * TILE_SIZE;
      const pulse = 0.6 + 0.4 * Math.sin(t / 8);
      g.fillStyle(0xffe066, 0.2 * pulse).fillCircle(cx, cy, 46 + 6 * pulse);
      this.treasureImage ??= this.scene.add.image(cx, cy + 26, this.key('treasure')).setOrigin(0.5, 1).setDepth(9);
      const fading = tr.ticks < 180 && Math.floor(t / 6) % 2 === 0;
      this.treasureImage.setPosition(cx, cy + 26).setDisplaySize(72, 72).setAlpha(fading ? 0.55 : 1).setVisible(true);
      for (let k = 0; k < 3; k++) {
        const a = t / 14 + k * 2.1;
        g.fillStyle(0xffffff, 0.9).fillCircle(cx + Math.cos(a) * 32, cy - 8 + Math.sin(a) * 20, 2 + pulse);
      }
    } else {
      this.treasureImage?.setVisible(false);
    }
    if (this.ready) return;
    if (tr.cell) {
      const cx = (tr.cell.col + 0.5) * TILE_SIZE;
      const cy = (tr.cell.row + 0.5) * TILE_SIZE;
      const pulse = 0.6 + 0.4 * Math.sin(t / 8);
      const fading = tr.ticks < 180 && Math.floor(t / 6) % 2 === 0;
      g.fillStyle(0xffe066, 0.18 * pulse).fillCircle(cx, cy, 44 + 6 * pulse);
      g.fillStyle(0x000000, 0.25).fillEllipse(cx, cy + 22, 52, 14);
      g.fillStyle(fading ? 0xc9a24a : 0x7a4a1f, 1).fillRoundedRect(cx - 24, cy - 6, 48, 28, 6);
      g.fillStyle(fading ? 0xe8c04a : 0x9a6428, 1).fillRoundedRect(cx - 24, cy - 20, 48, 18, 10);
      g.fillStyle(0xe8c04a, 1).fillRect(cx - 24, cy - 8, 48, 5).fillRect(cx - 4, cy - 20, 8, 38);
      g.fillStyle(0xfff3a8, 1).fillCircle(cx, cy - 2, 4);
      for (let k = 0; k < 3; k++) {
        const a = t / 14 + k * 2.1;
        g.fillStyle(0xffffff, 0.9).fillCircle(cx + Math.cos(a) * 30, cy - 8 + Math.sin(a) * 18, 2 + pulse);
      }
    }
  }
}
