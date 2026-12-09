import Phaser from 'phaser';
import type { GameState } from '../core';
import { CANOPY_GUST_PERIOD, CANOPY_GUST_TICKS, CANOPY_RADIUS, canopyAlpha, canopyCells } from '../config/canopy';
import { TILE_SIZE } from './ArenaRenderer';

// Selva: copas de árvores (sobre os pilares de pedra) que ficam POR CIMA dos jogadores e do cenário e escondem quem passa por baixo.
// Bombas e chamas continuam aparecendo (brilho por cima da copa), para a copa esconder gente e não o perigo.
// De tempos em tempos uma rajada de vento balança a copa e ela fica quase transparente por 2 s. Só desenho; nada disso muda as regras.

export const CANOPY_VARIANTS = 3;
const TEX_W = 240;
const TEX_H = 220;

function makeTexture(scene: Phaser.Scene, key: string, variant: number): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, TEX_W, TEX_H);
  if (!tex) return;
  const ctx = tex.getContext();
  let s = 7919 * (variant + 3);
  const rnd = (): number => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const cx = TEX_W / 2;
  const cy = TEX_H / 2;
  const palettes = [['#1f5d1a', '#2f7d22', '#46a02c', '#7cc84a'], ['#1a5a2a', '#2a7a35', '#3d9a45', '#74c86a'], ['#25601a', '#3a8024', '#55a52d', '#94d04f']];
  const pal = palettes[variant % palettes.length]!;
  // sombra suave sob a copa
  const sh = ctx.createRadialGradient(cx, cy + 6, 10, cx, cy + 6, 112);
  sh.addColorStop(0, 'rgba(10,40,10,0.55)');
  sh.addColorStop(1, 'rgba(10,40,10,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  // miolo escuro cheio (a copa não pode ter buracos)
  ctx.fillStyle = pal[0]!;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 78, 68, 0, 0, Math.PI * 2);
  ctx.fill();
  // folhas grandes em camadas (escuras no fundo, claras na frente), em formato de elipse pontuda
  for (let layer = 0; layer < pal.length; layer++) {
    const count = 26 - layer * 3;
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2 + layer;
      const dist = (1 - layer * 0.14) * (22 + rnd() * 66);
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist * 0.85;
      const len = 46 + rnd() * 26 - layer * 3;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + (rnd() - 0.5) * 0.9);
      ctx.fillStyle = pal[layer]!;
      ctx.strokeStyle = 'rgba(8,36,8,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.quadraticCurveTo(0, -len * 0.42, len / 2, 0);
      ctx.quadraticCurveTo(0, len * 0.42, -len / 2, 0);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(190,240,140,0.45)'; // nervura
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-len / 2 + 4, 0);
      ctx.lineTo(len / 2 - 6, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  // luzinhas: pontos claros espalhados
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * 80;
    ctx.fillStyle = 'rgba(214,255,150,0.28)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85 - 8, 3 + rnd() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.refresh();
}

export class CanopyView {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly cells: Array<{ col: number; row: number }>;
  private readonly glow: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, state: GameState) {
    for (let v = 0; v < CANOPY_VARIANTS; v++) makeTexture(scene, `canopy${v}`, v);
    this.cells = canopyCells(state.arena);
    this.cells.forEach((c, i) => {
      const image = scene.add.image((c.col + 0.5) * TILE_SIZE, (c.row + 0.5) * TILE_SIZE - 8, `canopy${i % CANOPY_VARIANTS}`).setDepth(11);
      image.setDisplaySize(TILE_SIZE * 3.1, TILE_SIZE * 2.85);
      this.images.push(image);
    });
    this.glow = scene.add.graphics().setDepth(11.5);
  }

  /** A célula (em coordenadas de tela) está sob uma copa que está fechada? */
  private covered(x: number, y: number, tick: number): boolean {
    return this.cells.some((c, i) => canopyAlpha(tick, i) > 0.6 && Math.hypot(x - (c.col + 0.5) * TILE_SIZE, (y - (c.row + 0.5) * TILE_SIZE) * 1.1) < CANOPY_RADIUS * TILE_SIZE);
  }

  update(state: GameState): void {
    const t = state.tick;
    this.images.forEach((image, i) => {
      const c = this.cells[i]!;
      const phase = (t + i * 197) % CANOPY_GUST_PERIOD;
      const gust = phase < CANOPY_GUST_TICKS ? 1 : 0;
      const sway = Math.sin(t * 0.03 + i) * 1.6 + gust * Math.sin(t * 0.5) * 3.5;
      image.setAngle(sway);
      image.setPosition((c.col + 0.5) * TILE_SIZE + Math.sin(t * 0.021 + i * 2) * 3 + gust * Math.sin(t * 0.6) * 3, (c.row + 0.5) * TILE_SIZE - 8);
      image.setAlpha(canopyAlpha(t, i));
    });
    // Perigo continua à vista: brilho vermelho nas bombas e laranja nas chamas que estão debaixo de uma copa fechada.
    const g = this.glow;
    g.clear();
    for (const bomb of state.bombs) {
      const x = (bomb.col + 0.5) * TILE_SIZE;
      const y = (bomb.row + 0.5) * TILE_SIZE;
      if (!this.covered(x, y, t)) continue;
      const pulse = 0.55 + 0.45 * Math.sin(t * (bomb.ticksLeft < 60 ? 0.5 : 0.2));
      g.fillStyle(0xff3b30, 0.35 * pulse).fillCircle(x, y, 26);
      g.fillStyle(0x15151f, 0.95).fillCircle(x, y, 13);
      g.fillStyle(0xffd43b, 0.9 * pulse).fillCircle(x + 6, y - 11, 4);
    }
    for (const flame of state.flames) {
      const x = (flame.col + 0.5) * TILE_SIZE;
      const y = (flame.row + 0.5) * TILE_SIZE;
      if (!this.covered(x, y, t)) continue;
      g.fillStyle(0xff7a1a, 0.55).fillRect(x - 28, y - 28, 56, 56);
      g.fillStyle(0xffe066, 0.55).fillCircle(x, y, 18);
    }
  }
}
