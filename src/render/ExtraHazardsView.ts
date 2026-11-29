import Phaser from 'phaser';
import type { GameEvent, GameState } from '../core';
import { lavaRows } from '../core';
import { FOG_POWER_TICKS } from '../config/powers';
import { SPROUT_TICKS, BRIDGE_WARN_TICKS, CANNON_FALL_TICKS, LAVA_WARN_TICKS, VOLCANO_FALL_TICKS } from '../config/hazards';
import { TILE_SIZE } from './ArenaRenderer';
import { has, themeById, themeKey } from './theme';

// Desenho dos perigos do Fundo do Mar (correnteza), do Vulcão (rio de lava, sombras e bolas de lava), da Ilha dos Piratas
// (canhões), do Templo (queda das pontes) e dos poderes que mexem no chão (gosma do Musgo, neblina do Nimbo). Só desenho.

const FOG_TOTAL = FOG_POWER_TICKS;
/** Descargas elétricas na neblina: uma a cada FOG_BOLT_EVERY passos, visíveis por FOG_BOLT_LIFE passos. */
const FOG_BOLT_EVERY = 85;
const FOG_BOLT_LIFE = 16;

/** Largura do canhão em imagem, em pixels da arena. */
const CANNON_SHOW_WIDTH = 160;

export class ExtraHazardsView {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly top: Phaser.GameObjects.Graphics;
  private readonly bridgeG: Phaser.GameObjects.Graphics;
  /** Cipós que crescem numa casa antes de o bloco fechar (Templo Perdido). */
  private readonly sproutG: Phaser.GameObjects.Graphics;
  /** Imagem da ponte caída (bridge_broken.png): uma só, movida para a fileira que caiu. */
  private brokenBridge?: Phaser.GameObjects.Image;
  /** Solta uma baforada de fumaça pela cratera do vulcão (nada acontece nas outras fases). */
  private spawnSmoke: (count?: number) => void = () => undefined;

  /** Canhões da Ilha dos Piratas em imagem (um por posição; trocam entre parado e disparando). */
  private readonly cannonImages: Phaser.GameObjects.Image[] = [];

  /** Imagens das poças de gosma (chave "col,row"). */
  private readonly slimeImages = new Map<string, Phaser.GameObjects.Image>();

  constructor(private readonly scene: Phaser.Scene, state: GameState, themeId: string) {
    this.g = scene.add.graphics().setDepth(0.85);
    this.top = scene.add.graphics().setDepth(12);
    this.bridgeG = scene.add.graphics().setDepth(0.95);
    this.sproutG = scene.add.graphics().setDepth(5);
    const theme = themeById(themeId);
    if (has(scene, theme, 'volcano') && state.hazards?.volcano) {
      const c = Math.floor(state.arena.cols / 2);
      const m = Math.floor(state.arena.rows / 2);
      // O vulcão ocupa exatamente o 3 x 3 do centro (192 x 192): a fumaça sobe dentro da faixa de cima do quadrado.
      const cx = (c + 0.5) * TILE_SIZE;
      const cy = (m + 0.5) * TILE_SIZE;
      // Chão queimado em volta (cinza escuro que vai esmaecendo) e rachaduras de lava saindo do vulcão: a base se funde ao piso.
      const ground = scene.add.graphics().setDepth(0.6);
      for (let i = 0; i < 7; i++) {
        const k = 1 - i / 7;
        ground.fillStyle(0x140805, 0.09 + 0.05 * (1 - k)).fillEllipse(cx, cy + 0.35 * TILE_SIZE, (2.9 + 2.3 * k) * TILE_SIZE, (2.3 + 1.6 * k) * TILE_SIZE);
      }
      const cracks: Array<[number, number, number]> = [[-0.9, 0.2, 2.5], [0.3, 0.55, 2.7], [1.9, 0.35, 2.4], [2.6, 0.5, 2.6], [3.6, 0.3, 2.5], [4.6, 0.55, 2.8], [5.4, 0.3, 2.4]];
      for (const [ang, wob, len] of cracks) {
        let px = cx + Math.cos(ang) * 1.2 * TILE_SIZE;
        let py = cy + 0.35 * TILE_SIZE + Math.sin(ang) * 0.9 * TILE_SIZE;
        const pts: Array<[number, number]> = [[px, py]];
        for (let j = 1; j <= 4; j++) {
          const a2 = ang + Math.sin(j * 1.7 + wob * 5) * wob;
          px += Math.cos(a2) * (len / 4) * 0.5 * TILE_SIZE;
          py += Math.sin(a2) * (len / 4) * 0.4 * TILE_SIZE;
          pts.push([px, py]);
        }
        ground.lineStyle(7, 0x2a0d05, 0.5).beginPath().moveTo(pts[0]![0], pts[0]![1]);
        for (const q of pts.slice(1)) ground.lineTo(q[0], q[1]);
        ground.strokePath();
        ground.lineStyle(3, 0xff7a1a, 0.55).beginPath().moveTo(pts[0]![0], pts[0]![1]);
        for (const q of pts.slice(1)) ground.lineTo(q[0], q[1]);
        ground.strokePath();
      }
      scene.add.image(cx, cy, themeKey(theme, 'volcano')).setDisplaySize(3 * TILE_SIZE, 3 * TILE_SIZE).setDepth(6.5);
      this.startSmoke(cx - 6, cy - 30);
    }
  }

  /** Fumaça animada saindo da cratera: baforadas cinza que sobem, crescem, derivam para a esquerda e somem. */
  private startSmoke(x: number, y: number): void {
    const scene = this.scene;
    const key = 'smoke-puff';
    if (!scene.textures.exists(key)) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      const blobs: Array<[number, number, number]> = [[34, 44, 22], [58, 40, 24], [80, 46, 20], [46, 28, 20], [70, 26, 18]];
      for (const [bx, by, r] of blobs) g.fillStyle(0x1c1a20, 1).fillCircle(bx, by, r + 4);
      for (const [bx, by, r] of blobs) g.fillStyle(0x4d4953, 1).fillCircle(bx, by, r);
      g.fillStyle(0x7a7581, 1).fillCircle(44, 32, 9).fillCircle(66, 30, 7).fillCircle(58, 46, 6);
      g.generateTexture(key, 108, 80);
      g.destroy();
    }
    this.spawnSmoke = (count = 1): void => {
      for (let i = 0; i < count; i++) {
        const x0 = x + (Math.random() - 0.5) * 16;
        const rise = 70 + Math.random() * 45;
        const drift = -10 - Math.random() * 40;
        const grow = 0.65 + Math.random() * 0.4;
        const spin = (Math.random() - 0.5) * 40;
        const puff = scene.add.image(x0, y, key).setDepth(6.7).setAlpha(0).setScale(0.18);
        scene.tweens.addCounter({
          from: 0,
          to: 1,
          duration: 2300 + Math.random() * 900,
          delay: i * 140,
          onUpdate: (tween) => {
            const v = tween.getValue() ?? 0;
            puff.setPosition(x0 + drift * v, y - rise * v).setScale(0.18 + grow * v).setAngle(spin * v);
            puff.setAlpha((v < 0.15 ? v / 0.15 : (1 - v) / 0.85) * 0.92);
          },
          onComplete: () => puff.destroy(),
        });
      }
    };
    scene.time.addEvent({ delay: 330, loop: true, callback: () => this.spawnSmoke(1) });
    this.spawnSmoke(3);
  }

  /** Redesenha o que se mexe (correnteza, lava e bolas), uma vez por quadro. */
  update(state: GameState): void {
    const g = this.g;
    const top = this.top;
    g.clear();
    top.clear();
    const arena = state.arena;
    const hz = state.hazards;
    if (!hz) return;
    const t = state.tick;

    const seaArt = this.scene.textures.exists(themeKey(themeById('sea'), 'current1')); // as setas desenhadas ficam por conta da SeaView
    for (const lane of seaArt ? [] : hz.currents ?? []) {
      const set = new Set(lane.cells);
      for (const index of lane.cells) {
        const col = index % arena.cols;
        const row = Math.floor(index / arena.cols);
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        g.fillStyle(0x9be7ff, 0.14).fillRect(x, y, TILE_SIZE, TILE_SIZE);
        g.lineStyle(3, 0xe8fbff, 0.55);
        for (let k = 0; k < 2; k++) {
          const phase = ((t * 1.2 * lane.dx + k * 32) % 64 + 64) % 64;
          const cx = x + phase;
          const cy = y + 22 + k * 20;
          const s = 7 * lane.dx;
          g.lineBetween(cx - s, cy - 7, cx + s, cy).lineBetween(cx + s, cy, cx - s, cy + 7);
        }
      }
      void set;
    }

    this.drawRiver(g, state, state.hazards?.lava);
    this.drawRiver(g, state, state.hazards?.lava2);
    this.drawBridges(state);
    this.drawSprouts(state);
    this.drawSlime(g, state);

    // Bolas de lava: sombra crescendo desde o lançamento; a bola sobe (vinda do vulcão) e despenca sobre a sombra.
    const volcano = hz.volcano;
    if (hz.cannon) this.drawCannon(g, top, state, hz.cannon);
    if (volcano) {
      const vx = (Math.floor(arena.cols / 2) + 0.5) * TILE_SIZE;
      const vy = (Math.floor(arena.rows / 2) + 0.5) * TILE_SIZE;
      for (const shot of volcano.shots) {
        const progress = 1 - shot.ticks / VOLCANO_FALL_TICKS;
        const tx = (shot.col + 0.5) * TILE_SIZE;
        const ty = (shot.row + 0.5) * TILE_SIZE;
        const blink = shot.ticks < 40 && Math.floor(t / 4) % 2 === 0;
        g.fillStyle(0x1b0a05, 0.15 + 0.4 * progress).fillCircle(tx, ty + 4, 10 + 26 * progress);
        g.lineStyle(3, blink ? 0xffe066 : 0xff3b1a, 0.5 + 0.4 * progress).strokeCircle(tx, ty + 4, 12 + 26 * progress);
        const age = VOLCANO_FALL_TICKS - shot.ticks;
        let bx: number;
        let by: number;
        if (age < 30) {
          const u = age / 30;
          bx = vx + (tx - vx) * 0.0;
          by = vy - u * (vy + 160);
        } else if (shot.ticks <= 36) {
          const u = 1 - shot.ticks / 36;
          bx = tx;
          by = -140 + (ty - -140) * u * u;
        } else continue;
        top.fillStyle(0xff7a1a, 0.35).fillCircle(bx, by, 30);
        top.fillStyle(0xff4a0a, 1).fillCircle(bx, by, 17);
        top.fillStyle(0xffc23a, 1).fillCircle(bx, by, 11);
        top.fillStyle(0xfff3a0, 1).fillCircle(bx - 2, by - 2, 5);
        for (let k = 1; k <= 4; k++) top.fillStyle(0xff6a14, 0.4 - k * 0.07).fillCircle(bx + Math.sin(t + k) * 3, by - (age < 30 ? -k * 12 : k * 14), 14 - k * 2);
      }
    }
    this.drawFog(top, state);
  }

  /** Rio de lava: a coluna pisca no aviso e depois a lava desce por ela. */
  private drawRiver(g: Phaser.GameObjects.Graphics, state: GameState, lava: NonNullable<GameState['hazards']>['lava']): void {
    if (!lava || lava.phase === 'idle') return;
    const arena = state.arena;
    const t = state.tick;
    const x = lava.col * TILE_SIZE;
    const top = TILE_SIZE;
    const height = (arena.rows - 2) * TILE_SIZE;
    if (lava.phase === 'warn') {
      const on = Math.floor(t / (lava.timer < 60 ? 5 : 10)) % 2 === 0;
      g.fillStyle(0xff3b1a, on ? 0.3 : 0.1).fillRect(x, top, TILE_SIZE, height);
      // Setas indicando por onde a lava entra.
      const entryY = lava.dir === 1 ? top + 6 : top + height - 6;
      g.fillStyle(0xffe066, on ? 0.95 : 0.4);
      for (let k = 0; k < 3; k++) {
        const ay = entryY + lava.dir * (k * 18 + ((t >> 2) % 18));
        g.fillTriangle(x + 14, ay, x + TILE_SIZE - 14, ay, x + TILE_SIZE / 2, ay + lava.dir * 14);
      }
      void LAVA_WARN_TICKS;
      return;
    }
    const [lo, hi] = lavaRows(lava);
    const y0 = Math.max(1, lo) * TILE_SIZE;
    const y1 = Math.min(arena.rows - 1, hi) * TILE_SIZE;
    if (y1 <= y0) return;
    g.fillStyle(0xb81e0a, 1).fillRect(x, y0, TILE_SIZE, y1 - y0);
    g.fillStyle(0xff5a14, 1).fillRect(x + 4, y0, TILE_SIZE - 8, y1 - y0);
    for (let k = 0; k < 9; k++) {
      const by = y0 + ((k * 41 + t * 1.6) % Math.max(10, y1 - y0));
      const bx = x + 14 + ((k * 23 + Math.sin(t / 20 + k) * 12 + 64) % 36);
      g.fillStyle(k % 2 === 0 ? 0xffb02e : 0xffd75a, 0.85).fillCircle(bx, by, 6 + (k % 3) * 2);
    }
    // A frente do rio (cabeça) mais clara.
    const headY = lava.dir === 1 ? y1 : y0;
    g.fillStyle(0xffe066, 0.9).fillEllipse(x + TILE_SIZE / 2, headY, TILE_SIZE - 8, 22);
  }

  /** Cipós crescendo numa casa: seis pontas saem das bordas e se fecham para o centro, onde o bloco vai nascer. */
  private drawSprouts(state: GameState): void {
    const g = this.sproutG;
    g.clear();
    const sprouts = state.hazards?.sprouts;
    if (!sprouts || sprouts.length === 0) return;
    const t = state.tick;
    for (const sprout of sprouts) {
      const p = Math.min(1, Math.max(0.05, 1 - sprout.ticks / SPROUT_TICKS));
      const cx = ((sprout.index % state.arena.cols) + 0.5) * TILE_SIZE;
      const cy = (Math.floor(sprout.index / state.arena.cols) + 0.5) * TILE_SIZE;
      g.fillStyle(0x6fcf3f, 0.12 + 0.18 * p).fillCircle(cx, cy, 26 + 6 * Math.sin(t * 0.2));
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + (sprout.index % 7) * 0.4;
        const sx = cx + Math.cos(a0) * 34;
        const sy = cy + Math.sin(a0) * 34;
        const steps = 9;
        const reach = Math.max(1, Math.round(steps * p));
        let px = sx;
        let py = sy;
        for (let k = 1; k <= reach; k++) {
          const u = k / steps;
          const wob = Math.sin(u * 7 + i * 1.7 + t * 0.08) * 6;
          const nx = sx + (cx - sx) * u * 0.9 + Math.cos(a0 + Math.PI / 2) * wob;
          const ny = sy + (cy - sy) * u * 0.9 + Math.sin(a0 + Math.PI / 2) * wob;
          g.lineStyle(6, 0x2c5e1c, 1).lineBetween(px, py, nx, ny);
          g.lineStyle(3, 0x86cf45, 1).lineBetween(px, py, nx, ny);
          if (k % 2 === 0) g.fillStyle(0x9be05a, 1).fillEllipse(nx + Math.cos(a0 + 1.2) * 5, ny + Math.sin(a0 + 1.2) * 5, 9, 5);
          px = nx;
          py = ny;
        }
      }
    }
  }

  /** Ponte do templo que cai: pisca e balança no aviso; some no abismo enquanto está caída. */
  private drawBridges(state: GameState): void {
    const g = this.bridgeG;
    g.clear();
    this.brokenBridge?.setVisible(false);
    const fall = state.hazards?.bridgeFall;
    const bridges = state.hazards?.bridges;
    if (!fall || !bridges || fall.phase === 'idle') return;
    const arena = state.arena;
    const t = state.tick;
    for (const index of bridges) {
      const row = Math.floor(index / arena.cols);
      if (row !== fall.row) continue;
      const col = index % arena.cols;
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;
      if (fall.phase === 'warn') {
        const left = fall.timer;
        const on = Math.floor(t / (left < 60 ? 4 : 8)) % 2 === 0;
        g.fillStyle(0xff3b1a, on ? 0.45 : 0.12).fillRect(x, y + 4, TILE_SIZE, TILE_SIZE - 8);
        const shake = Math.sin(t * 1.7) * 2;
        g.lineStyle(3, 0xffe066, on ? 0.9 : 0.3).lineBetween(x, y + TILE_SIZE / 2 + shake, x + TILE_SIZE, y + TILE_SIZE / 2 - shake);
      }
    }
    // Ponte caída: sobram os postes, as cordas soltas e as tábuas quebradas das pontas (o meio é só abismo).
    const brokenKey = themeKey(themeById('temple'), 'bridge_broken');
    if (fall.phase !== 'warn' && this.scene.textures.exists(brokenKey)) {
      const cols = bridges.filter((index) => Math.floor(index / arena.cols) === fall.row).map((index) => index % arena.cols);
      if (cols.length > 0) {
        const first = Math.min(...cols);
        const last = Math.max(...cols);
        const width = (last - first + 1) * TILE_SIZE + 26;
        this.brokenBridge ??= this.scene.add.image(0, 0, brokenKey).setDepth(0.96);
        this.brokenBridge.setVisible(true).setPosition(((first + last + 1) / 2) * TILE_SIZE, fall.row * TILE_SIZE + TILE_SIZE / 2).setDisplaySize(width, width / 3.04);
      }
    }
    void BRIDGE_WARN_TICKS;
  }

  /** Gosma do Musgo: poças verdes brilhantes que somem aos poucos. */
  private drawSlime(g: Phaser.GameObjects.Graphics, state: GameState): void {
    // Com a arte (slime1..3): uma imagem por poça, trocando de quadro (bolhas estourando) e sumindo no fim; senão, o desenho em código.
    if (this.scene.textures.exists('slime1') && this.scene.textures.exists('slime3')) {
      const live = new Set<string>();
      for (const cell of state.slime ?? []) {
        const id = `${cell.col},${cell.row}`;
        live.add(id);
        let image = this.slimeImages.get(id);
        if (!image) {
          image = this.scene.add.image((cell.col + 0.5) * TILE_SIZE, (cell.row + 0.5) * TILE_SIZE, 'slime1').setDisplaySize(TILE_SIZE - 4, TILE_SIZE - 4).setDepth(0.9);
          this.slimeImages.set(id, image);
        }
        image.setTexture(`slime${1 + (Math.floor(state.tick / 14) + cell.col + cell.row) % 3}`).setAlpha(0.95 * Math.min(1, cell.ticks / 90));
      }
      for (const [id, image] of [...this.slimeImages]) {
        if (live.has(id)) continue;
        image.destroy();
        this.slimeImages.delete(id);
      }
      return;
    }
    for (const cell of state.slime ?? []) {
      const fade = Math.min(1, cell.ticks / 90);
      const x = (cell.col + 0.5) * TILE_SIZE;
      const y = (cell.row + 0.5) * TILE_SIZE;
      g.fillStyle(0x4fae2a, 0.55 * fade).fillEllipse(x, y + 4, TILE_SIZE - 8, TILE_SIZE - 16);
      g.fillStyle(0x8ee05a, 0.6 * fade).fillEllipse(x - 4, y, TILE_SIZE - 26, TILE_SIZE - 30);
      const wob = Math.sin(state.tick / 14 + cell.col * 2 + cell.row) * 3;
      g.fillStyle(0xd6ffb0, 0.7 * fade).fillCircle(x - 12 + wob, y - 6, 4).fillCircle(x + 10, y + 8 - wob, 3);
    }
  }

  /** Posição (base) e sentido de cada um dos 3 canhões, nas margens laterais da arena. */
  private cannonSpots(state: GameState): { x: number; y: number; dir: 1 | -1 }[] {
    const w = state.arena.cols * TILE_SIZE;
    const h = state.arena.rows * TILE_SIZE;
    return [
      { x: -110, y: h * 0.18, dir: 1 },
      { x: -110, y: h * 0.5, dir: 1 },
      { x: -110, y: h * 0.82, dir: 1 },
      { x: w + 110, y: h * 0.34, dir: -1 },
      { x: w + 110, y: h * 0.66, dir: -1 },
    ];
  }

  /** Desenha um canhão pirata (carreta de madeira, rodas, cano de ferro com anéis dourados) apontado para a arena. */
  private drawCannonBody(g: Phaser.GameObjects.Graphics, x: number, y: number, dir: 1 | -1, recoil: number): void {
    const bx = x - dir * recoil;
    // Carreta e rodas
    g.fillStyle(0x000000, 0.28).fillEllipse(x, y + 44, 120, 22);
    g.fillStyle(0x6b4423, 1).fillRoundedRect(bx - 44, y + 4, 88, 22, 6);
    g.fillStyle(0x8a5a2a, 1).fillRoundedRect(bx - 40, y + 6, 80, 8, 4);
    for (const wx of [-26, 26]) {
      g.fillStyle(0x3d2412, 1).fillCircle(bx + wx, y + 30, 19);
      g.fillStyle(0x7a4e28, 1).fillCircle(bx + wx, y + 30, 15);
      g.fillStyle(0x3d2412, 1).fillCircle(bx + wx, y + 30, 5);
      g.lineStyle(3, 0x3d2412, 1).lineBetween(bx + wx - 15, y + 30, bx + wx + 15, y + 30).lineBetween(bx + wx, y + 15, bx + wx, y + 45);
      g.fillStyle(0xe8c04a, 1).fillCircle(bx + wx, y + 30, 3);
    }
    // Cano inclinado para cima, na direção da arena
    const ang = -0.3;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const pt = (u: number, v: number): { x: number; y: number } => ({ x: bx + dir * (u * ca - v * sa), y: y + 2 + (u * sa + v * ca) });
    const poly = (pts: { x: number; y: number }[]): Phaser.Geom.Point[] => pts.map((q) => new Phaser.Geom.Point(q.x, q.y));
    g.fillStyle(0x22232b, 1).fillPoints(poly([pt(-34, -15), pt(52, -12), pt(52, 12), pt(-34, 15)]), true);
    g.fillStyle(0x3a3c48, 1).fillPoints(poly([pt(-30, -11), pt(50, -9), pt(50, -2), pt(-30, -3)]), true);
    g.fillStyle(0x22232b, 1).fillCircle(pt(-36, 0).x, pt(-36, 0).y, 10);
    for (const u of [-14, 20, 46]) {
      const a = pt(u, -15);
      const b = pt(u, 15);
      g.lineStyle(5, 0xe8c04a, 1).lineBetween(a.x, a.y, b.x, b.y);
    }
    const m = pt(56, 0);
    g.fillStyle(0x0a0a10, 1).fillCircle(m.x, m.y, 9);
  }

  /** Canhões do navio: 3 canhões nas margens atiram em arco; a sombra no chão avisa onde a bala vai cair. */
  private drawCannon(g: Phaser.GameObjects.Graphics, top: Phaser.GameObjects.Graphics, state: GameState, cannon: NonNullable<GameState['hazards']>['cannon'] & object): void {
    const t = state.tick;
    const spots = this.cannonSpots(state);
    const recoil = [0, 0, 0, 0, 0];
    const flash = [0, 0, 0, 0, 0];
    for (const shot of cannon.shots) {
      const idx = (shot.col + shot.row) % 5;
      const age = CANNON_FALL_TICKS - shot.ticks;
      recoil[idx] = Math.max(recoil[idx], 16 * Math.max(0, 1 - age / 16));
      flash[idx] = Math.max(flash[idx], Math.max(0, 1 - age / 10));
    }
    const cannonKey = themeKey(themeById('pirates'), 'cannon');
    const fireKey = themeKey(themeById('pirates'), 'cannon_fire');
    const useImages = this.scene.textures.exists(cannonKey) && this.scene.textures.exists(fireKey);
    spots.forEach((s, i) => {
      if (useImages) {
        const firing = flash[i] > 0 || recoil[i] > 4;
        let image = this.cannonImages[i];
        if (!image) {
          image = this.scene.add.image(0, 0, cannonKey).setOrigin(0.5, 1).setDepth(0.86);
          this.cannonImages[i] = image;
        }
        image.setTexture(firing ? fireKey : cannonKey);
        image.setScale((CANNON_SHOW_WIDTH / 430) * s.dir, CANNON_SHOW_WIDTH / 430).setPosition(s.x - s.dir * recoil[i] * 0.6, s.y + 44);
        return;
      }
      this.drawCannonBody(g, s.x, s.y, s.dir, recoil[i]);
      if (flash[i] > 0) {
        const mx = s.x + s.dir * 62;
        const my = s.y - 16;
        top.fillStyle(0xfff0a0, 0.9 * flash[i]).fillCircle(mx, my, 14 + 22 * (1 - flash[i]));
        top.fillStyle(0xff7a1a, 0.7 * flash[i]).fillCircle(mx + s.dir * 14, my - 4, 10 + 18 * (1 - flash[i]));
        top.fillStyle(0x8a8a96, 0.5 * flash[i]).fillCircle(mx + s.dir * 36, my - 18, 18 + 26 * (1 - flash[i]));
      }
    });
    for (const shot of cannon.shots) {
      const progress = 1 - shot.ticks / CANNON_FALL_TICKS;
      const tx = (shot.col + 0.5) * TILE_SIZE;
      const ty = (shot.row + 0.5) * TILE_SIZE;
      const blink = shot.ticks < 40 && Math.floor(t / 4) % 2 === 0;
      g.fillStyle(0x1b0a05, 0.15 + 0.4 * progress).fillCircle(tx, ty + 4, 10 + 26 * progress);
      g.lineStyle(3, blink ? 0xffe066 : 0xff7a1a, 0.5 + 0.4 * progress).strokeCircle(tx, ty + 4, 12 + 26 * progress);
      const s = spots[(shot.col + shot.row) % 5]!;
      const k = CANNON_SHOW_WIDTH / 150;
      const sx = s.x + s.dir * (useImages ? 51 * k : 62);
      const sy = useImages ? s.y + 44 - 92 * k : s.y - 16;
      const bx = sx + (tx - sx) * progress;
      const by = sy + (ty - sy) * progress - Math.sin(Math.PI * progress) * 230;
      top.fillStyle(0x000000, 0.18).fillCircle(bx, sy + (ty - sy) * progress + 10, 10);
      top.fillStyle(0x15151c, 1).fillCircle(bx, by, 16);
      top.fillStyle(0x4a4a58, 1).fillCircle(bx - 5, by - 5, 6);
      top.fillStyle(0x8a8a96, 0.35).fillCircle(bx - s.dir * 18, by + 6, 8).fillCircle(bx - s.dir * 34, by + 12, 5);
    }
  }

  /** Neblina do Nimbo: cobre a arena, menos em volta dele. */
  private drawFog(top: Phaser.GameObjects.Graphics, state: GameState): void {
    const fog = state.fog;
    if (!fog) return;
    const arena = state.arena;
    const owner = state.players.find((p) => p.id === fog.owner);
    const fade = Math.min(1, fog.ticks / 40, (FOG_TOTAL - fog.ticks) / 40);
    const t = state.tick;
    for (let row = 0; row < arena.rows; row++) {
      for (let col = 0; col < arena.cols; col++) {
        const d = owner ? Math.hypot(col + 0.5 - owner.x, row + 0.5 - owner.y) : 9;
        const clear = Math.max(0, Math.min(1, (d - 1.4) / 1.6));
        const alpha = (0.18 + 0.72 * clear) * Math.max(0, fade);
        if (alpha <= 0.01) continue;
        top.fillStyle(0xe4e9f0, alpha).fillRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      }
    }
    for (let k = 0; k < 7; k++) {
      const x = (((k * 197 + t * (0.6 + (k % 3) * 0.3)) % (arena.cols * TILE_SIZE + 300)) - 150);
      const y = ((k * 131) % (arena.rows * TILE_SIZE));
      top.fillStyle(0xffffff, 0.16 * Math.max(0, fade)).fillEllipse(x, y, 260, 90);
    }
    // Descargas elétricas na neblina (só enfeite, não machucam): a cada ~1,4 s um raio cai de cima em uma célula sorteada.
    const elapsed = FOG_TOTAL - fog.ticks;
    const slot = Math.floor(elapsed / FOG_BOLT_EVERY);
    const age = elapsed - slot * FOG_BOLT_EVERY;
    if (slot >= 1 && age < FOG_BOLT_LIFE && fade > 0.5) {
      const hash = (n: number): number => (((n * 2654435761) >>> 0) % 1000) / 1000;
      const col = 1 + Math.floor(hash(slot * 3 + 1) * (arena.cols - 2));
      const row = 1 + Math.floor(hash(slot * 3 + 2) * (arena.rows - 2));
      const k = 1 - age / FOG_BOLT_LIFE;
      const tx = (col + 0.5) * TILE_SIZE;
      const ty = (row + 0.5) * TILE_SIZE;
      top.fillStyle(0xdbeaff, 0.22 * k * k).fillRect(0, 0, arena.cols * TILE_SIZE, arena.rows * TILE_SIZE); // clarão geral
      top.fillStyle(0x9fd2ff, 0.55 * k).fillCircle(tx, ty, 18 + 34 * (1 - k));
      let px = tx + (hash(slot * 5 + 3) - 0.5) * 120;
      let py = -10;
      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        const u = i / steps;
        const nx = i === steps ? tx : tx + (px - tx) * (1 - u) + (hash(slot * 11 + i) - 0.5) * 46;
        const ny = -10 + (ty + 10) * u;
        top.lineStyle(9, 0x8ec8ff, 0.5 * k).lineBetween(px, py, nx, ny);
        top.lineStyle(3.5, 0xffffff, k).lineBetween(px, py, nx, ny);
        px = nx;
        py = ny;
      }
    }
  }

  /** Efeitos de cena: a bola que cai faz um clarão e a erupção treme a tela toda. */
  onEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'volcanoErupt') {
        this.scene.cameras.main.shake(2600, 0.006);
        this.spawnSmoke(8); // a erupção solta uma nuvem grande
      }
      if (event.type === 'lavaRiver') this.scene.cameras.main.shake(1200, 0.003);
      if (event.type === 'cannonImpact') {
        const x = (event.col + 0.5) * TILE_SIZE;
        const y = (event.row + 0.5) * TILE_SIZE;
        const flash = this.scene.add.circle(x, y, 20, 0xffe9a8, 0.95).setDepth(12);
        const smoke = this.scene.add.circle(x, y, 20, 0x6b6b78, 0.6).setDepth(11.9);
        this.scene.tweens.add({ targets: flash, scale: 2.6, alpha: 0, duration: 320, onComplete: () => flash.destroy() });
        this.scene.tweens.add({ targets: smoke, scale: 4, alpha: 0, duration: 700, onComplete: () => smoke.destroy() });
        this.scene.cameras.main.shake(140, 0.0025);
      }
      if (event.type === 'lavaImpact') {
        const x = (event.col + 0.5) * TILE_SIZE;
        const y = (event.row + 0.5) * TILE_SIZE;
        const flash = this.scene.add.circle(x, y, 20, 0xffd75a, 0.95).setDepth(12);
        const ring = this.scene.add.circle(x, y, 20, 0xff5a14, 0.55).setDepth(11.9);
        this.scene.tweens.add({ targets: flash, scale: 3, alpha: 0, duration: 380, onComplete: () => flash.destroy() });
        this.scene.tweens.add({ targets: ring, scale: 4.4, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
        this.scene.cameras.main.shake(160, 0.003);
      }
    }
  }
}
