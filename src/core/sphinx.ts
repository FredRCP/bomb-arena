import { FLAME_TICKS } from '../config/bombs';
import { SPHINX_ARROW_ROWS, SPHINX_ARROW_SPEED, SPHINX_COOLDOWN_TICKS, SPHINX_RED_TICKS, SPHINX_WARN_TICKS } from '../config/hazards';
import { VEST_BREAK_SHIELD_TICKS } from '../config/items';
import { cellIndex } from './arena';
import { dropPowerups } from './items';
import { createRng } from './random';
import type { GameState, SphinxState } from './types';

// Fúria da esfinge (Egito).
// 1) Uma explosão acende a casa logo abaixo do busto (a "cara" da esfinge): a tela treme e ela fica vermelha.
// 2) Por SPHINX_WARN_TICKS três fileiras sorteadas piscam em vermelho (dá tempo de sair delas).
// 3) As flechas varrem as 3 fileiras de uma vez, cada uma para um lado: matam quem está na fileira (escudo e super-herói protegem,
//    o colete aguenta uma flechada; quem está dentro do túnel da pirâmide não é visto).
// 4) A esfinge só se irrita de novo SPHINX_COOLDOWN_TICKS depois.

export function createSphinx(): SphinxState {
  return { phase: 'idle', timer: 0, cooldown: 0, redTicks: 0, rows: [], dirs: [], x: 0 };
}

/** Coluna da esfinge (o bloco do meio da borda de cima). */
export function sphinxCol(cols: number): number {
  return Math.floor(cols / 2);
}

export function updateSphinx(state: GameState): void {
  const sp = state.hazards?.sphinxRage;
  if (!sp || state.round.phase !== 'playing') return;
  if (sp.redTicks > 0) sp.redTicks -= 1;
  if (sp.cooldown > 0) sp.cooldown -= 1;
  const { arena } = state;

  if (sp.phase === 'idle') {
    if (sp.cooldown > 0) return;
    const col = sphinxCol(arena.cols);
    const hit = state.flames.some((f) => f.col === col && f.row === 1 && f.ticksLeft >= FLAME_TICKS - 2);
    if (!hit) return;
    const rng = createRng(state.tick * 29 + 5);
    const pool = Array.from({ length: arena.rows - 2 }, (_, i) => i + 1);
    const rows: number[] = [];
    while (rows.length < SPHINX_ARROW_ROWS && pool.length > 0) rows.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
    sp.rows = rows.sort((a, b) => a - b);
    sp.dirs = sp.rows.map(() => (rng() < 0.5 ? 1 : -1));
    sp.phase = 'warn';
    sp.timer = SPHINX_WARN_TICKS;
    sp.redTicks = SPHINX_RED_TICKS;
    state.events.push({ type: 'sphinxHit' });
    return;
  }

  if (sp.phase === 'warn') {
    sp.timer -= 1;
    if (sp.timer > 0) return;
    sp.phase = 'fly';
    sp.x = 0;
    state.events.push({ type: 'sphinxFired', rows: [...sp.rows] });
    return;
  }

  // Voando: `x` é quanto as flechas já andaram (em células); cada fileira tem a sua direção.
  sp.x += SPHINX_ARROW_SPEED;
  const tunnel = state.hazards?.tunnel;
  sp.rows.forEach((row, i) => {
    const dir = sp.dirs[i]!;
    const ax = dir === 1 ? sp.x - 0.5 : arena.cols - sp.x + 0.5;
    for (const player of state.players) {
      if (!player.alive || player.shieldTicks > 0 || player.heroTicks > 0) continue;
      if (Math.floor(player.y) !== row || Math.abs(player.x - ax) > 0.85) continue;
      if (tunnel?.includes(cellIndex(arena, Math.floor(player.x), Math.floor(player.y)))) continue;
      if (player.vest) {
        player.vest = false;
        player.shieldTicks = VEST_BREAK_SHIELD_TICKS;
        state.events.push({ type: 'vestBroken', playerId: player.id });
      } else {
        player.alive = false;
        state.events.push({ type: 'playerHit', playerId: player.id, killers: [], dart: true });
        dropPowerups(state, player);
      }
    }
  });
  if (sp.x > arena.cols + 1) {
    sp.phase = 'idle';
    sp.rows = [];
    sp.dirs = [];
    sp.cooldown = SPHINX_COOLDOWN_TICKS;
  }
}
