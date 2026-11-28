import Phaser from 'phaser';
import { PIRATE_PLACE_TICKS, PIRATE_WARN_TICKS, TIDE_WARN_TICKS } from '../config/hazards';
import { blastOf, cellIndex, tideColumns } from '../core';
import type { BombState, GameState, PiratesState } from '../core';
import { TILE_SIZE } from './ArenaRenderer';
import { themeById, themeKey } from './theme';

// Ilha dos Piratas: maré (textura de água + faixa de espuma), piratas visitantes, barris de pólvora e baú do tesouro.
// Só desenho; as regras estão em core/pirates.ts. O barril de pólvora é uma bomba comum (flag `keg`) desenhada aqui.

const WALK = 6;
const PIRATE_SHOW_HEIGHT = 96; // altura do pirata na tela, em pixels
const PIRATE_FRAME_H = 232; // altura do desenho dentro do quadro de 240
type Face = 'down' | 'up' | 'right';

export class PiratesView {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly scene: Phaser.Scene;
  private readonly pirateImages = new Map<number, Phaser.GameObjects.Image>();
  private readonly faces = new Map<number, { face: Face; flip: boolean }>();
  private readonly kegImages = new Map<string, Phaser.GameObjects.Image>();
  private treasureImage: Phaser.GameObjects.Image | null = null;
  private waterTiles: Phaser.GameObjects.TileSprite | null = null;
  private foam: Phaser.GameObjects.Image | null = null;
  private readonly spriteOk: boolean;
  private readonly tideOk: boolean;

  private key(name: string): string {
    return themeKey(themeById('pirates'), name);
  }

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.g = scene.add.graphics().setDepth(9.1);
    const names = ['keg', 'treasure', ...[1, 2, 3, 4].map((i) => `pirate_place${i}`), ...(['down', 'up', 'right'] as const).flatMap((d) => [`pirate_idle_${d}`, ...Array.from({ length: WALK }, (_, i) => `pirate_${d}${i + 1}`)])];
    this.spriteOk = names.every((n) => scene.textures.exists(this.key(n)));
    this.tideOk = scene.textures.exists(this.key('tide_water')) && scene.textures.exists(this.key('tide_foam'));
  }

  update(state: GameState): void {
    const g = this.g;
    g.clear();
    const pirates = state.hazards?.pirates;
    if (!pirates) return;
    const t = state.tick;
    this.drawTide(state, pirates.tide, t);
    this.drawKegs(state, t);
    this.drawPirates(pirates.crew, t);
    this.drawTreasure(pirates.treasure, t);
  }

  private drawTide(state: GameState, tide: PiratesState['tide'], t: number): void {
    const rows = state.arena.rows;
    const on = tide.phase !== 'idle';
    this.waterTiles?.setVisible(on);
    this.foam?.setVisible(on);
    if (!on) return;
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
    const edge = tide.side < 0 ? fx + wd : fx;
    if (this.tideOk) {
      this.waterTiles ??= this.scene.add.tileSprite(0, 0, 10, 10, this.key('tide_water')).setOrigin(0, 0).setDepth(0.9).setTileScale(0.5, 0.5);
      this.foam ??= this.scene.add.image(0, 0, this.key('tide_foam')).setDepth(0.95);
      this.waterTiles.setPosition(fx, y0).setSize(wd, h).setAlpha(tide.phase === 'warn' ? 0.35 + 0.35 * warnP : 0.8).setVisible(true);
      this.waterTiles.tilePositionX = t * 0.35 * tide.side;
      this.waterTiles.tilePositionY = Math.sin(t / 40) * 14;
      // A espuma fica na ponta da água; a parte lisa (a água) fica para o lado do mar, a espuma volta-se para a ilha.
      const blink = tide.phase === 'warn' && Math.floor(t / 8) % 2 === 0;
      this.foam.setDisplaySize(h, 78).setAngle(tide.side < 0 ? 90 : -90).setPosition(edge, y0 + h / 2).setAlpha(0.95).setVisible(true);
      blink ? this.foam.setTint(0xffe9a0) : this.foam.clearTint();
      return;
    }
    const water = this.g;
    water.fillStyle(0x2a8fc7, 0.5).fillRect(fx, y0, wd, h);
    water.fillStyle(blinkColor(t, tide.phase), 0.8).fillRect(edge - 6, y0, 12, h);
  }

  private drawKegs(state: GameState, t: number): void {
    const g = this.g;
    const live = new Set<string>();
    const byCell = new Map<number, BombState>();
    for (const b of state.bombs) byCell.set(cellIndex(state.arena, b.col, b.row), b);
    for (const keg of state.bombs.filter((b) => b.keg)) {
      const cx = (keg.col + 0.5) * TILE_SIZE;
      const cy = (keg.row + 0.5) * TILE_SIZE;
      const hot = keg.ticksLeft < 50 && Math.floor(t / 4) % 2 === 0;
      if (keg.ticksLeft < 50) {
        // Contorno do alcance real (a mesma conta da explosão): cruz de 2 casas.
        g.lineStyle(3, hot ? 0xffe066 : 0xff7a1a, 0.9);
        for (const index of blastOf(state.arena, keg, byCell).cells) {
          const col = index % state.arena.cols;
          const row = Math.floor(index / state.arena.cols);
          g.strokeRoundedRect(col * TILE_SIZE + 6, row * TILE_SIZE + 6, TILE_SIZE - 12, TILE_SIZE - 12, 8);
        }
      }
      if (!this.spriteOk) {
        g.fillStyle(0x222228, 1).fillCircle(cx, cy, 18);
        continue;
      }
      const id = `${keg.col},${keg.row}`;
      live.add(id);
      let image = this.kegImages.get(id);
      if (!image) {
        image = this.scene.add.image(cx, cy + 24, this.key('keg')).setOrigin(0.5, 1).setDepth(9);
        this.kegImages.set(id, image);
      }
      const size = 54 * (hot ? 1.07 : 1);
      image.setDisplaySize(size, size);
      hot ? image.setTint(0xff9a80) : image.clearTint();
    }
    for (const [id, image] of this.kegImages) {
      if (live.has(id)) continue;
      image.destroy();
      this.kegImages.delete(id);
    }
  }

  private drawPirates(crew: PiratesState['crew'], t: number): void {
    const g = this.g;
    if (crew.warning) {
      const w = crew.warning;
      const p = 1 - w.ticks / PIRATE_WARN_TICKS;
      g.lineStyle(4, 0xffe066, 0.4 + 0.5 * p).strokeCircle((w.col + 0.5) * TILE_SIZE, (w.row + 0.5) * TILE_SIZE, 14 + 22 * p);
    }
    const live = new Set<number>();
    for (const p of crew.list) {
      const cx = p.x * TILE_SIZE;
      const cy = p.y * TILE_SIZE;
      if (!this.spriteOk) {
        g.fillStyle(0x2f4a8a, 1).fillCircle(cx, cy, 18);
        continue;
      }
      live.add(p.id);
      const known = this.faces.get(p.id) ?? { face: 'down' as Face, flip: false };
      if (p.dx !== 0) Object.assign(known, { face: 'right', flip: p.dx < 0 });
      else if (p.dy !== 0) Object.assign(known, { face: p.dy < 0 ? 'up' : 'down', flip: false });
      this.faces.set(p.id, known);
      const moving = p.dx !== 0 || p.dy !== 0;
      const placing = (p.placing ?? 0) > 0;
      const placeFrame = Math.min(3, Math.floor((PIRATE_PLACE_TICKS - (p.placing ?? 0)) / 10));
      const frame = placing ? `pirate_place${placeFrame + 1}` : moving ? `pirate_${known.face}${((Math.floor(t / 6) + p.id) % WALK) + 1}` : `pirate_idle_${known.face}`;
      const flip = placing ? known.face === 'right' && known.flip : known.flip;
      let image = this.pirateImages.get(p.id);
      if (!image) {
        image = this.scene.add.image(cx, cy, this.key(frame)).setOrigin(0.5, 1).setDepth(9.1);
        this.pirateImages.set(p.id, image);
      }
      image.setTexture(this.key(frame));
      const k = PIRATE_SHOW_HEIGHT / PIRATE_FRAME_H;
      image.setScale(k * (flip ? -1 : 1), k).setPosition(cx, cy + 30);
      g.fillStyle(0x000000, 0.22).fillEllipse(cx, cy + 28, 40, 12);
    }
    for (const [id, image] of this.pirateImages) {
      if (live.has(id)) continue;
      image.destroy();
      this.pirateImages.delete(id);
      this.faces.delete(id);
    }
  }

  private drawTreasure(tr: PiratesState['treasure'], t: number): void {
    const g = this.g;
    if (!tr.cell) {
      this.treasureImage?.setVisible(false);
      return;
    }
    const cx = (tr.cell.col + 0.5) * TILE_SIZE;
    const cy = (tr.cell.row + 0.5) * TILE_SIZE;
    const pulse = 0.6 + 0.4 * Math.sin(t / 8);
    g.fillStyle(0xffe066, 0.2 * pulse).fillCircle(cx, cy, 46 + 6 * pulse);
    const fading = tr.ticks < 180 && Math.floor(t / 6) % 2 === 0;
    if (this.spriteOk) {
      this.treasureImage ??= this.scene.add.image(cx, cy + 26, this.key('treasure')).setOrigin(0.5, 1).setDepth(9);
      this.treasureImage.setPosition(cx, cy + 26).setDisplaySize(72, 72).setAlpha(fading ? 0.55 : 1).setVisible(true);
    } else {
      g.fillStyle(0xe8c04a, 1).fillRoundedRect(cx - 22, cy - 14, 44, 30, 6);
    }
    for (let k = 0; k < 3; k++) {
      const a = t / 14 + k * 2.1;
      g.fillStyle(0xffffff, 0.9).fillCircle(cx + Math.cos(a) * 32, cy - 8 + Math.sin(a) * 20, 2 + pulse);
    }
  }
}

function blinkColor(t: number, phase: string): number {
  return phase === 'warn' && Math.floor(t / 8) % 2 === 0 ? 0xffe066 : 0xffffff;
}
