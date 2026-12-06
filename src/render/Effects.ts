import { SHOCK_FADE_TICKS } from '../config/powers';
import { shockGrowTicks, shockRadius } from '../core/shockwave';
import Phaser from 'phaser';
import type { GameEvent, GameState } from '../core';
import { MUMMY_WRAP_TICKS } from '../config/hazards';
import { TILE_SIZE } from './ArenaRenderer';
import { has, themeById, themeKey } from './theme';
import type { ThemeDef } from './theme';
import { ParticleSystem, alphaOf, fancyEffectsOn, sizeOf } from './particles';

// Efeitos visuais da arena: faíscas e fumaça na célula da bomba que explode, estilhaços quando uma caixa quebra, brilho ao pegar item,
// poeira de corrida e um leve tremor de tela. Tudo vem dos eventos do core e só desenha: não muda nenhuma regra.
// Abra o jogo com ?fx=0 para desligar tudo (se o computador estiver lento, por exemplo).

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

const SPARK_COLORS = [0xffe66d, 0xffa94d, 0xff6b35, 0xffffff] as const;
const SMOKE_COLORS = [0x6c6f7a, 0x8a8d99, 0xa4a7b3] as const;
const DUST_COLOR = 0xe8dcc0;

/** Cor do brilho de cada superpoder. */
const POWER_COLORS = { shield: 0x74c0fc, freeze: 0x9be7ff, stork: 0xe599f7, confuse: 0xb2f2bb, ghost: 0xced4da, jump: 0xffd43b, sprint: 0x2dc7ff, slime: 0x7ed957, invisible: 0xb388ff, twinbombs: 0xff6b35, fog: 0xdee2e6, magnet: 0xff6b6b, decoys: 0xffe066, song: 0xff9ed8 } as const;

export class Effects {
  private readonly particles = new ParticleSystem();
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly enabled: boolean;
  private readonly lastPos = new Map<number, { x: number; y: number }>();
  private readonly dustClock = new Map<number, number>();

  private readonly theme: ThemeDef;
  /** Raios do Bolt: de quem deu o choque até quem levou, valendo até o passo `until`. */
  private readonly stunImages = new Map<number, Phaser.GameObjects.Image>();
  private readonly arcs: Array<{ fromId: number; toId: number; until: number }> = [];

  constructor(private readonly scene: Phaser.Scene, themeId = 'classic') {
    this.theme = themeById(themeId);
    this.g = scene.add.graphics().setDepth(12);
    let on = true;
    try {
      on = new URLSearchParams(window.location.search).get('fx') !== '0';
    } catch {
      /* sem endereço (testes): efeitos ligados */
    }
    this.enabled = on;
  }

  /** Reage aos eventos do core (chamado junto com o som). */
  onEvents(events: readonly GameEvent[], state: GameState): void {
    if (!this.enabled) return;
    for (const event of events) {
      if (event.type === 'bombExploded') this.bombBlast(event.col, event.row);
      if (event.type === 'blockDestroyed') this.breakBlock(event.col, event.row);
      if (event.type === 'bombPlaced') this.puff((event.col + 0.5) * TILE_SIZE, (event.row + 0.9) * TILE_SIZE, 3, 0.35);
      if (event.type === 'powerUsed' && event.kind !== 'elephant' && event.kind !== 'airplane') {
        const p = state.players.find((q) => q.id === event.playerId);
        if (p) this.powerBurst(p.x * TILE_SIZE, p.y * TILE_SIZE - 10, POWER_COLORS[event.kind]);
        if (event.kind === 'confuse') for (const q of state.players) if (q.alive && q.id !== event.playerId && q.invertTicks > 0) this.stars(q.x * TILE_SIZE, q.y * TILE_SIZE - 30);
      }
      if (event.type === 'hypnotized') {
        const q = state.players.find((o) => o.id === event.playerId);
        if (q) this.powerBurst(q.x * TILE_SIZE, q.y * TILE_SIZE - 20, 0xff9ed8);
      }
      if (event.type === 'shocked') {
        this.arcs.push({ fromId: event.by, toId: event.playerId, until: state.tick + 36 });
        const q = state.players.find((o) => o.id === event.playerId);
        if (q) this.powerBurst(q.x * TILE_SIZE, q.y * TILE_SIZE - 20, 0xffe94d);
      }
      if (event.type === 'itemPicked' || event.type === 'playerRevived') {
        const p = state.players.find((q) => q.id === (event.type === 'itemPicked' ? event.playerId : event.playerId));
        if (p) this.sparkle(p.x * TILE_SIZE, p.y * TILE_SIZE - 20, event.type === 'itemPicked' ? 0xffe66d : 0x7ed957);
      }
      if (event.type === 'vestBroken' || event.type === 'playerHit' || event.type === 'thrownHit' || event.type === 'stunned' || event.type === 'slowed') {
        const p = state.players.find((q) => q.id === event.playerId);
        if (p) this.stars(p.x * TILE_SIZE, p.y * TILE_SIZE - 30);
      }
    }
  }

  /** Chamado a cada quadro da tela: nasce o que for novo, anda com as partículas e desenha. */
  update(deltaMs: number, state: GameState): void {
    if (!this.enabled) return;
    this.spawnDust(deltaMs / 1000, state);
    this.fagulhaSmoke(deltaMs / 1000, state);
    this.particles.update(deltaMs / 1000);
    this.draw();
    this.drawDizzy(state);
  }

  /** Confuso (controles trocados: poder do Glauceste, flechas, pedra...): estrelinhas piscando girando sobre a cabeça. */
  /** Fagulha com as bombas gêmeas ativas: sai muita fumaça escura dela (ela também pisca vermelha, em drawDizzy). */
  private fagulhaSmoke(dt: number, state: GameState): void {
    for (const p of state.players) {
      if (!p.alive || p.heroTicks <= 0 || !state.bombs.some((b) => b.owner === p.id && b.blazing)) continue;
      const n = Math.max(1, Math.round(dt * 60 * 0.8));
      for (let i = 0; i < n; i++) {
        this.particles.spawn({ kind: 'smoke', x: p.x * TILE_SIZE + rand(-16, 16), y: p.y * TILE_SIZE - rand(10, 40), vx: rand(-22, 22), vy: rand(-70, -35), gravity: -14, life: rand(0.7, 1.2), size0: 9, size1: 34, color: pick([0x2b2b30, 0x4a4a52, 0x6b6b74]) });
      }
    }
  }

  /** Atordoado por pancada: a imagem de estrelinhas gira sobre a cabeça (se faltar a imagem, vale o desenho em código). */
  private updateStun(state: GameState): boolean {
    if (!this.scene.textures.exists('stun')) return false;
    for (const p of state.players) {
      let image = this.stunImages.get(p.id);
      const on = p.alive && !!p.stunned && (p.frozenTicks ?? 0) > 0 && !p.hypnotized;
      if (!on) {
        image?.setVisible(false);
        continue;
      }
      if (!image) {
        image = this.scene.add.image(0, 0, 'stun').setDepth(11);
        image.setScale(84 / image.width);
        this.stunImages.set(p.id, image);
      }
      image.setPosition(p.x * TILE_SIZE, p.y * TILE_SIZE - 40).setAngle(state.tick * 4).setVisible(true).setAlpha((p.frozenTicks ?? 0) < 30 && Math.floor(state.tick / 4) % 2 === 0 ? 0.5 : 0.95);
    }
    return true;
  }

  private drawDizzy(state: GameState): void {
    const g = this.g;
    const stunImage = this.updateStun(state);
    // Fagulha prestes a explodir: um clarão vermelho piscando em volta dela.
    for (const p of state.players) {
      if (!p.alive || p.heroTicks <= 0 || !state.bombs.some((b) => b.owner === p.id && b.blazing)) continue;
      const on = Math.floor(state.tick / 8) % 2 === 0;
      g.fillStyle(0xff2418, on ? 0.38 : 0.12).fillCircle(p.x * TILE_SIZE, p.y * TILE_SIZE - 22, on ? 46 : 38);
    }
    // Círculo de choque do Bolt: um anel elétrico que cresce até 5 células, acompanhando-o.
    for (const wave of state.shockwaves ?? []) {
      const owner = state.players.find((p) => p.id === wave.owner);
      if (!owner) continue;
      const r = shockRadius(wave.ticks, wave.song) * TILE_SIZE;
      const grow = shockGrowTicks(wave);
      const fade = wave.ticks > grow ? 1 - (wave.ticks - grow) / SHOCK_FADE_TICKS : 1;
      const cx = owner.x * TILE_SIZE;
      const cy = owner.y * TILE_SIZE;
      if (wave.song) {
        // Canto da Ceci: ondas suaves rosa/douradas e notinhas girando na borda.
        g.fillStyle(0xffb6e6, 0.14 * fade).fillCircle(cx, cy, r);
        for (const [width, color, alpha, off] of [[8, 0xff9ed8, 0.4, 0], [3, 0xfff3b0, 0.95, 0], [2.5, 0xffffff, 0.6, -r * 0.18]] as const) {
          if (r + off < 4) continue;
          g.lineStyle(width, color, alpha * fade);
          g.strokeCircle(cx, cy, r + off + 3 * Math.sin(state.tick * 0.25));
        }
        for (let k = 0; k < 10; k++) {
          const a = state.tick * 0.03 + (k / 10) * Math.PI * 2;
          const nx = cx + Math.cos(a) * r;
          const ny = cy + Math.sin(a) * r;
          g.fillStyle(k % 2 === 0 ? 0xffe066 : 0xff7ac8, fade);
          g.fillCircle(nx, ny, 7);
          g.fillRect(nx + 5, ny - 20, 3, 20);
          g.fillTriangle(nx + 8, ny - 20, nx + 18, ny - 14, nx + 8, ny - 12);
        }
        continue;
      }
      g.fillStyle(0x7fdcff, 0.16 * fade).fillCircle(cx, cy, r);
      for (const [width, color, alpha] of [[9, 0x4fc3ff, 0.45], [3.5, 0xffffff, 1]] as const) {
        g.lineStyle(width, color, alpha * fade);
        g.beginPath();
        const segs = 40;
        for (let k = 0; k <= segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const rr = r + (k % 2 === 0 ? 1 : -1) * (5 + 4 * Math.sin(state.tick * 0.9 + k * 1.7));
          const x = cx + Math.cos(a) * rr;
          const y = cy + Math.sin(a) * rr;
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
    }
    // Hipnotizados (canto da Ceci): espiral rosa girando sobre a cabeça e notinhas subindo e sumindo, todos no mesmo ritmo.
    for (const q of state.players) {
      if (!q.alive || !q.hypnotized || (q.frozenTicks ?? 0) <= 0) continue;
      const cx = q.x * TILE_SIZE;
      const cy = q.y * TILE_SIZE - 80;
      g.lineStyle(3, 0xff5fb8, 0.95);
      g.beginPath();
      for (let k = 0; k <= 36; k++) {
        const a = k * 0.55 + state.tick * 0.18;
        const rr = 2 + k * 0.5;
        const x = cx + Math.cos(a) * rr;
        const y = cy + 12 + Math.sin(a) * rr * 0.55;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokePath();
      for (let k = 0; k < 3; k++) {
        const life = ((state.tick + k * 26) % 78) / 78; // 0..1: nasce na cabeça, sobe e some
        const nx = cx + (k - 1) * 20 + Math.sin(state.tick * 0.12 + k * 2) * 7;
        const ny = cy - 6 - life * 46;
        const alpha = Math.min(1, (1 - life) * 1.6);
        g.fillStyle(k === 1 ? 0xff7ac8 : 0xffe066, alpha);
        g.fillCircle(nx, ny, 5);
        g.fillRect(nx + 3, ny - 18, 2.5, 18);
        if (k !== 1) g.fillTriangle(nx + 5.5, ny - 18, nx + 14, ny - 12, nx + 5.5, ny - 9);
        else g.fillRect(nx + 3, ny - 18, 10, 3);
      }
    }
    // Choque do Bolt: raios em zigue-zague até quem levou.
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const arc = this.arcs[i]!;
      if (state.tick > arc.until) {
        this.arcs.splice(i, 1);
        continue;
      }
      const a = state.players.find((p) => p.id === arc.fromId);
      const b = state.players.find((p) => p.id === arc.toId);
      if (!a || !b) continue;
      const x1 = a.x * TILE_SIZE;
      const y1 = a.y * TILE_SIZE - 24;
      const x2 = b.x * TILE_SIZE;
      const y2 = b.y * TILE_SIZE - 24;
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      let px = x1;
      let py = y1;
      const steps = 7;
      for (let k = 1; k <= steps; k++) {
        const u = k / steps;
        const jitter = k === steps ? 0 : Math.sin(state.tick * 2.3 + k * 5.1 + i) * 14;
        const qx = x1 + (x2 - x1) * u + nx * jitter;
        const qy = y1 + (y2 - y1) * u + ny * jitter;
        g.lineStyle(6, 0xfff3a0, 0.55).lineBetween(px, py, qx, qy);
        g.lineStyle(2.5, 0xffffff, 1).lineBetween(px, py, qx, qy);
        px = qx;
        py = qy;
      }
    }
    for (const p of state.players) {
      // Congelado (bola de neve, poder de gelo): contorno de gelo em volta do corpo, piscando perto de descongelar.
      if (p.alive && (p.frozenTicks ?? 0) > 0 && !p.stunned && !this.scene.textures.exists('ice1') && ((p.frozenTicks ?? 0) > 60 || Math.floor(state.tick / 5) % 2 === 0)) {
        const fx = p.x * TILE_SIZE;
        const fy = p.y * TILE_SIZE - 6;
        const wrapAt = state.hazards?.mummy?.wrappedAt[p.id];
        if (wrapAt !== undefined && state.tick - wrapAt <= MUMMY_WRAP_TICKS + 2) {
          // Enfaixado pela múmia: o casulo (imagem) é desenhado pelo MummyView, então aqui não entra o gelo.
        } else {
          g.fillStyle(0x9fe3ff, 0.32).fillRoundedRect(fx - 27, fy - 32, 54, 66, 14);
          g.lineStyle(5, 0x3aa0e0, 0.95).strokeRoundedRect(fx - 27, fy - 32, 54, 66, 14);
          g.lineStyle(2.5, 0xeafaff, 1).strokeRoundedRect(fx - 24, fy - 29, 48, 60, 12);
          g.fillStyle(0xffffff, 0.9).fillTriangle(fx - 19, fy - 24, fx - 8, fy - 24, fx - 19, fy - 10); // brilho
          g.fillStyle(0xffffff, 0.8).fillTriangle(fx + 17, fy + 22, fx + 8, fy + 24, fx + 17, fy + 12);
        }
      }
      if (!p.alive || p.hypnotized || (p.invertTicks <= 0 && p.slowTicks <= 0 && (!p.stunned || stunImage))) continue;
      const cx = p.x * TILE_SIZE;
      const cy = p.y * TILE_SIZE - 44;
      for (let k = 0; k < 3; k++) {
        const a = state.tick * 0.09 + (k * Math.PI * 2) / 3;
        const x = cx + Math.cos(a) * 20;
        const y = cy + Math.sin(a) * 6;
        const on = (Math.floor(state.tick / 6) + k) % 2 === 0;
        const r = on ? 7 : 4;
        g.fillStyle(on ? 0xffe66d : 0xffffff, on ? 1 : 0.7);
        const pts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
          const rad = i % 2 === 0 ? r : r * 0.45;
          pts.push({ x: x + Math.cos(ang) * rad, y: y + Math.sin(ang) * rad });
        }
        g.fillPoints(pts, true);
      }
    }
  }

  private draw(): void {
    const g = this.g;
    g.clear();
    for (const p of this.particles.list) {
      const alpha = alphaOf(p);
      const size = sizeOf(p);
      if (p.kind === 'ring') {
        g.lineStyle(3, p.color, alpha);
        g.strokeCircle(p.x, p.y, size);
      } else if (p.kind === 'chip') {
        g.fillStyle(p.color, alpha);
        g.fillRect(p.x - size / 2, p.y - size / 2, size, size * 0.7);
      } else {
        g.fillStyle(p.color, p.kind === 'smoke' ? alpha * 0.55 : alpha);
        g.fillCircle(p.x, p.y, size);
      }
    }
  }

  /** Faíscas e fumaça só na célula da bomba. O resto da explosão fica só com o fogo, como era. */
  private bombBlast(col: number, row: number): void {
    const cx = (col + 0.5) * TILE_SIZE;
    const cy = (row + 0.5) * TILE_SIZE;
    for (let i = 0; i < 8; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(80, 220);
      this.particles.spawn({ kind: 'spark', x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40, gravity: 260, life: rand(0.25, 0.5), size0: rand(3, 5), size1: 1, color: pick(SPARK_COLORS) });
    }
    for (let i = 0; i < 2; i++) {
      this.particles.spawn({ kind: 'smoke', x: cx + rand(-10, 10), y: cy + rand(-6, 6), vx: rand(-14, 14), vy: rand(-30, -12), gravity: -10, life: rand(0.6, 0.9), size0: 12, size1: 30, color: pick(SMOKE_COLORS) });
    }
  }

  /** Estilhaços laranja e uma nuvem de poeira onde a caixa quebrou. */
  private breakBlock(col: number, row: number): void {
    const cx = (col + 0.5) * TILE_SIZE;
    const cy = (row + 0.5) * TILE_SIZE;
    for (let i = 0; i < 5; i++) {
      const angle = rand(-Math.PI, 0);
      const speed = rand(90, 240);
      this.particles.spawn({ kind: 'chip', x: cx + rand(-14, 14), y: cy + rand(-10, 10), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, gravity: 620, life: rand(0.5, 0.8), size0: rand(7, 12), size1: 5, color: pick(this.theme.chips) });
    }
    this.puff(cx, cy, 2, 0.6);
    // Fases com pedras (gelo): um montinho de pedaços que cresce um pouco e some.
    if (this.theme.rubble && has(this.scene, this.theme, 'rubble')) {
      const rubble = this.scene.add.image(cx, cy + 4, themeKey(this.theme, 'rubble')).setDepth(2);
      rubble.setScale(58 / rubble.width);
      const start = rubble.scale;
      this.scene.tweens.add({ targets: rubble, scale: start * 1.25, alpha: 0, duration: 420, ease: 'Quad.easeOut', onComplete: () => rubble.destroy() });
    }
  }

  private puff(x: number, y: number, count: number, life: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.spawn({ kind: 'smoke', x: x + rand(-14, 14), y: y + rand(-6, 6), vx: rand(-30, 30), vy: rand(-26, -6), gravity: -8, life: rand(life * 0.7, life), size0: 7, size1: 22, color: DUST_COLOR });
    }
  }

  /** Explosão de brilho de um superpoder: dois anéis e um leque de faíscas. */
  private powerBurst(x: number, y: number, color: number): void {
    this.particles.spawn({ kind: 'ring', x, y, vx: 0, vy: 0, gravity: 0, life: 0.6, size0: 10, size1: 70, color });
    this.particles.spawn({ kind: 'ring', x, y, vx: 0, vy: 0, gravity: 0, life: 0.45, size0: 6, size1: 46, color: 0xffffff });
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      this.particles.spawn({ kind: 'spark', x, y, vx: Math.cos(angle) * 150, vy: Math.sin(angle) * 150 - 30, gravity: 100, life: rand(0.5, 0.8), size0: 5, size1: 1, color: i % 2 ? color : 0xffffff });
    }
  }

  /** Brilho ao pegar um item: um anel que se abre e faíscas subindo. */
  private sparkle(x: number, y: number, color: number): void {
    this.particles.spawn({ kind: 'ring', x, y, vx: 0, vy: 0, gravity: 0, life: 0.45, size0: 8, size1: 34, color });
    for (let i = 0; i < 6; i++) {
      const angle = rand(0, Math.PI * 2);
      this.particles.spawn({ kind: 'spark', x, y, vx: Math.cos(angle) * 90, vy: Math.sin(angle) * 90 - 50, gravity: 120, life: rand(0.4, 0.7), size0: 4, size1: 1, color });
    }
  }

  /** Estrelinhas quando alguém é atingido. */
  private stars(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      this.particles.spawn({ kind: 'spark', x, y, vx: Math.cos(angle) * 160, vy: Math.sin(angle) * 160 - 60, gravity: 300, life: 0.55, size0: 5, size1: 1.5, color: i % 2 ? 0xffe66d : 0xffffff });
    }
  }

  /** Poeirinha atrás de quem corre (desliga sozinha se o jogo estiver lento). */
  private spawnDust(dt: number, state: GameState): void {
    const fancy = fancyEffectsOn(this.scene.game.loop.actualFps);
    for (const player of state.players) {
      const last = this.lastPos.get(player.id);
      this.lastPos.set(player.id, { x: player.x, y: player.y });
      if (!fancy || !last || !player.alive || player.sideline !== null) continue;
      const moved = Math.hypot(player.x - last.x, player.y - last.y);
      if (moved < 0.01 || moved > 0.5) continue; // parado, ou saltou (voltou à arena)
      const clock = (this.dustClock.get(player.id) ?? 0) + dt;
      if (clock < 0.16) {
        this.dustClock.set(player.id, clock);
        continue;
      }
      this.dustClock.set(player.id, 0);
      this.particles.spawn({ kind: 'smoke', x: player.x * TILE_SIZE + rand(-6, 6), y: player.y * TILE_SIZE + 26, vx: rand(-14, 14), vy: rand(-16, -4), gravity: -6, life: 0.4, size0: 4, size1: 13, color: DUST_COLOR });
    }
  }
}
