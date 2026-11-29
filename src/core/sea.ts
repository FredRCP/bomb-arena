import {
  OCTOPUS_FIRST_TICKS, OCTOPUS_GRAB_TICKS, OCTOPUS_HIT_AT, OCTOPUS_REACH, OCTOPUS_RESPAWN_TICKS, OCTOPUS_STAY_TICKS, OCTOPUS_SWING_EVERY_TICKS, OCTOPUS_SWING_TICKS, OCTOPUS_WARN_TICKS,
  SHARK_FIRST_TICKS, SHARK_HIT_HALF, SHARK_PERIOD_TICKS, SHARK_SPEED, SHARK_WARN_TICKS,
} from '../config/hazards';
import { VEST_BREAK_SHIELD_TICKS } from '../config/items';
import { cellIndex, getCell } from './arena';
import { dropPowerups, EVENT_ITEM_GRACE_TICKS } from './items';
import { createRng } from './random';
import type { GameState, SeaState } from './types';

// Fundo do Mar (só regras; o desenho está em render/SeaView.ts).
// TUBARÃO: uma sombra cruza uma fileira (aviso de 2 s) e o tubarão passa nadando por ela: derruba quem estiver na fileira e faz as bombas explodirem.
// POLVO: aparece numa casa livre, dá tentacoladas que prendem (1,7 s) quem estiver colado nele e vai embora; uma explosão o derruba (e ele solta um item de bomba).

export function createSea(): SeaState {
  return {
    shark: { phase: 'idle', timer: SHARK_FIRST_TICKS, row: 1, dir: 1, x: 0, cycle: 0 },
    octopus: { timer: OCTOPUS_FIRST_TICKS, phase: 'idle', col: 1, row: 1, ticks: 0, swing: 0, cycle: 0 },
  };
}

function hurt(state: GameState, player: GameState['players'][number]): void {
  if (!player.alive || player.shieldTicks > 0 || player.heroTicks > 0) return;
  if (player.vest) {
    player.vest = false;
    player.shieldTicks = VEST_BREAK_SHIELD_TICKS;
    state.events.push({ type: 'vestBroken', playerId: player.id });
    return;
  }
  player.alive = false;
  state.events.push({ type: 'playerHit', playerId: player.id, killers: [], crushed: true });
  dropPowerups(state, player);
}

function updateShark(state: GameState, shark: SeaState['shark']): void {
  const arena = state.arena;
  if (shark.phase === 'idle') {
    shark.timer -= 1;
    if (shark.timer > 0) return;
    const rng = createRng(state.tick * 17 + shark.cycle * 31 + 3);
    shark.row = 1 + Math.floor(rng() * (arena.rows - 2));
    shark.dir = rng() < 0.5 ? 1 : -1;
    shark.phase = 'warn';
    shark.timer = SHARK_WARN_TICKS;
    shark.cycle += 1;
    state.events.push({ type: 'sharkWarn', row: shark.row });
  } else if (shark.phase === 'warn') {
    shark.timer -= 1;
    if (shark.timer > 0) return;
    shark.phase = 'swim';
    shark.x = shark.dir > 0 ? -1.5 : arena.cols + 1.5;
    state.events.push({ type: 'sharkSwim', row: shark.row, dir: shark.dir });
  } else {
    shark.x += shark.dir * SHARK_SPEED;
    for (const player of state.players) {
      if (!player.alive || Math.floor(player.y) !== shark.row) continue;
      if (Math.abs(player.x - shark.x) <= SHARK_HIT_HALF) hurt(state, player);
    }
    for (const bomb of state.bombs) {
      if (bomb.row === shark.row && Math.abs(bomb.col + 0.5 - shark.x) <= SHARK_HIT_HALF && bomb.ticksLeft > 1) bomb.ticksLeft = 1;
    }
    if ((shark.dir > 0 && shark.x > arena.cols + 1.5) || (shark.dir < 0 && shark.x < -1.5)) {
      shark.phase = 'idle';
      shark.timer = SHARK_PERIOD_TICKS;
    }
  }
}

function freeCell(state: GameState, rng: () => number): { col: number; row: number } | null {
  const { arena } = state;
  const alive = state.players.filter((p) => p.alive);
  const pool: Array<{ col: number; row: number }> = [];
  for (let row = 1; row < arena.rows - 1; row++) {
    for (let col = 1; col < arena.cols - 1; col++) {
      if (getCell(arena, col, row) !== 'empty') continue;
      if (state.bombs.some((b) => b.col === col && b.row === row) || state.items.some((i) => i.col === col && i.row === row)) continue;
      if (alive.some((p) => Math.abs(Math.floor(p.x) - col) + Math.abs(Math.floor(p.y) - row) < 4)) continue;
      pool.push({ col, row });
    }
  }
  return pool.length === 0 ? null : pool[Math.floor(rng() * pool.length)]!;
}

function updateOctopus(state: GameState, oc: SeaState['octopus']): void {
  if (oc.phase === 'idle') {
    oc.timer -= 1;
    if (oc.timer > 0) return;
    const cell = freeCell(state, createRng(state.tick * 23 + oc.cycle * 11 + 9));
    oc.cycle += 1;
    if (!cell) {
      oc.timer = 60;
      return;
    }
    oc.col = cell.col;
    oc.row = cell.row;
    oc.phase = 'warn';
    oc.ticks = OCTOPUS_WARN_TICKS;
    state.events.push({ type: 'octopusWarn', col: oc.col, row: oc.row });
    return;
  }
  if (oc.phase === 'warn') {
    oc.ticks -= 1;
    if (oc.ticks > 0) return;
    oc.phase = 'here';
    oc.ticks = OCTOPUS_STAY_TICKS;
    oc.swing = 0;
    state.events.push({ type: 'octopusAppeared', col: oc.col, row: oc.row });
    return;
  }
  // Aqui: uma explosão na casa dele o derruba.
  if (state.flames.some((f) => f.ticksLeft > 0 && f.col === oc.col && f.row === oc.row)) {
    state.events.push({ type: 'octopusKilled', col: oc.col, row: oc.row });
    if (!state.items.some((i) => i.col === oc.col && i.row === oc.row)) {
      state.items.push({ col: oc.col, row: oc.row, kind: 'bomb', sparedUntil: state.tick + EVENT_ITEM_GRACE_TICKS });
      state.events.push({ type: 'itemSpawned', col: oc.col, row: oc.row, kind: 'bomb' });
    }
    oc.phase = 'idle';
    oc.timer = OCTOPUS_RESPAWN_TICKS;
    return;
  }
  oc.ticks -= 1;
  if (oc.ticks <= 0) {
    state.events.push({ type: 'octopusLeft', col: oc.col, row: oc.row });
    oc.phase = 'idle';
    oc.timer = OCTOPUS_RESPAWN_TICKS;
    return;
  }
  if (oc.swing > 0) {
    oc.swing -= 1;
    if (OCTOPUS_SWING_TICKS - oc.swing === OCTOPUS_HIT_AT) {
      for (const player of state.players) {
        if (!player.alive || player.shieldTicks > 0 || player.heroTicks > 0) continue;
        if (Math.abs(player.x - (oc.col + 0.5)) > OCTOPUS_REACH || Math.abs(player.y - (oc.row + 0.5)) > OCTOPUS_REACH) continue;
        player.frozenTicks = Math.max(player.frozenTicks ?? 0, OCTOPUS_GRAB_TICKS);
        player.stunned = true;
        state.events.push({ type: 'octopusGrab', playerId: player.id });
      }
    }
  } else if ((OCTOPUS_STAY_TICKS - oc.ticks) % OCTOPUS_SWING_EVERY_TICKS === OCTOPUS_SWING_EVERY_TICKS - 1) {
    oc.swing = OCTOPUS_SWING_TICKS;
    state.events.push({ type: 'octopusSwing', col: oc.col, row: oc.row });
  }
}

export function updateSea(state: GameState): void {
  const sea = state.hazards?.sea;
  if (!sea || state.round.phase !== 'playing') return;
  updateShark(state, sea.shark);
  updateOctopus(state, sea.octopus);
}

/** Casa (índice) do polvo, ou -1 se ele não está na arena. */
export function octopusCellIndex(state: GameState): number {
  const oc = state.hazards?.sea?.octopus;
  return oc && oc.phase === 'here' ? cellIndex(state.arena, oc.col, oc.row) : -1;
}
