import {
  PIRATE_FIRST_TICKS, PIRATE_KEG_EVERY_TICKS, PIRATE_KEG_FUSE_TICKS, PIRATE_KEG_RANGE, PIRATE_MAX, PIRATE_OWNER, PIRATE_PLACE_DROP_AT, PIRATE_PLACE_TICKS, PIRATE_RESPAWN_TICKS, PIRATE_SPEED, PIRATE_STAY_TICKS, PIRATE_WARN_TICKS,
  TIDE_CRATES, TIDE_FIRST_TICKS, TIDE_FLOOD_TICKS, TIDE_PERIOD_TICKS, TIDE_PUSH, TIDE_WARN_TICKS, TIDE_WIDTH,
  TREASURE_FIRST_TICKS, TREASURE_RESPAWN_TICKS, TREASURE_STAY_TICKS,
} from '../config/hazards';
import { cellIndex, getCell } from './arena';
import { blockedCellsFor, walkThroughCellsFor } from './bombs';
import { applyItem, EVENT_ITEM_GRACE_TICKS, maybeHideItem } from './items';
import { movePlayer, stepDistanceOf } from './movement';
import { createRng } from './random';
import { move, walkable } from './scorpion';
import type { GameState, PiratesState, PlayerId, TideState } from './types';

// Ilha dos Piratas (só regras; o desenho está em render/PiratesView.ts).
// MARÉ: de tempos em tempos a água avisa (espuma), sobe por um lado da ilha por 8 s e empurra para o outro lado quem está nela; ao baixar, deixa caixotes novos na areia.
// PIRATAS: um pirata sai da beira, anda deixando barris de pólvora que explodem em cruz e vai embora (uma explosão o derruba).
// TESOURO: um baú dourado aparece numa casa livre; quem pisa nele leva um prêmio raro (super-herói ou colete, mais bomba e alcance).

export function createPirates(): PiratesState {
  return {
    tide: { phase: 'idle', timer: TIDE_FIRST_TICKS, side: 1, cycle: 0 },
    crew: { timer: PIRATE_FIRST_TICKS, warning: null, list: [], nextId: 0 },
    treasure: { timer: TREASURE_FIRST_TICKS, cell: null, ticks: 0, opened: 0 },
  };
}

/** Colunas (de ponta a ponta, sem a parede) cobertas pela água quando ela vem de `side`. */
export function tideColumns(cols: number, side: -1 | 1): number[] {
  const out: number[] = [];
  for (let i = 0; i < TIDE_WIDTH; i++) out.push(side < 0 ? 1 + i : cols - 2 - i);
  return out;
}

export function isFlooded(state: GameState, col: number): boolean {
  const tide = state.hazards?.pirates?.tide;
  return !!tide && tide.phase === 'flood' && tideColumns(state.arena.cols, tide.side).includes(col);
}

function pickFreeCell(state: GameState, rng: () => number, minDistance: number, region?: (col: number) => boolean): { col: number; row: number } | null {
  const { arena } = state;
  const alive = state.players.filter((p) => p.alive);
  const pool: Array<{ col: number; row: number }> = [];
  for (let row = 1; row < arena.rows - 1; row++) {
    for (let col = 1; col < arena.cols - 1; col++) {
      if (region && !region(col)) continue;
      if (!walkable(state, col, row) || state.items.some((i) => i.col === col && i.row === row)) continue;
      if (alive.some((p) => Math.abs(Math.floor(p.x) - col) + Math.abs(Math.floor(p.y) - row) < minDistance)) continue;
      pool.push({ col, row });
    }
  }
  return pool.length === 0 ? null : pool[Math.floor(rng() * pool.length)]!;
}

function updateTide(state: GameState, tide: TideState): void {
  const { arena } = state;
  tide.timer -= 1;
  if (tide.phase === 'idle' && tide.timer <= 0) {
    tide.side = createRng(state.tick * 13 + tide.cycle * 7 + 5)() < 0.5 ? -1 : 1;
    tide.phase = 'warn';
    tide.timer = TIDE_WARN_TICKS;
    state.events.push({ type: 'tideWarn', side: tide.side });
  } else if (tide.phase === 'warn' && tide.timer <= 0) {
    tide.phase = 'flood';
    tide.timer = TIDE_FLOOD_TICKS;
    state.events.push({ type: 'tideFlood', side: tide.side });
  } else if (tide.phase === 'flood') {
    const cols = tideColumns(arena.cols, tide.side);
    const dir = tide.side < 0 ? 'right' : 'left';
    for (const player of state.players) {
      if (!player.alive || player.sideline !== null) continue;
      if (!cols.includes(Math.floor(player.x))) continue;
      movePlayer(arena, player, dir, blockedCellsFor(state, player.id), walkThroughCellsFor(state, player.id), TIDE_PUSH / stepDistanceOf(player));
    }
    if (tide.timer <= 0) {
      tide.phase = 'idle';
      tide.timer = TIDE_PERIOD_TICKS;
      tide.cycle += 1;
      state.events.push({ type: 'tideEbb', side: tide.side });
      // A água baixa e deixa caixotes na areia molhada.
      const rng = createRng(state.tick * 29 + tide.cycle * 11 + 3);
      for (let n = 0; n < TIDE_CRATES; n++) {
        const cell = pickFreeCell(state, rng, 3, (col) => cols.includes(col));
        if (!cell || state.bombs.some((b) => b.col === cell.col && b.row === cell.row)) continue;
        arena.cells[cellIndex(arena, cell.col, cell.row)] = 'block';
        maybeHideItem(state, cell.col, cell.row, rng);
      }
    }
  }
}

function killPirate(state: GameState, crew: PiratesState['crew'], pirate: PiratesState['crew']['list'][number], col: number, row: number): void {
  crew.list.splice(crew.list.indexOf(pirate), 1);
  crew.timer = Math.max(crew.timer, PIRATE_RESPAWN_TICKS);
  state.events.push({ type: 'pirateKilled', col, row });
  // Derrubado, o pirata deixa cair um item de fogo (+1 de alcance), poupado da explosão que o pegou.
  if (!state.items.some((i) => i.col === col && i.row === row)) {
    state.items.push({ col, row, kind: 'range', sparedUntil: state.tick + EVENT_ITEM_GRACE_TICKS });
    state.events.push({ type: 'itemSpawned', col, row, kind: 'range' });
  }
}

function updateCrew(state: GameState, crew: PiratesState['crew']): void {
  if (crew.list.length < PIRATE_MAX && !crew.warning) {
    crew.timer -= 1;
    if (crew.timer <= 0) {
      // Sai da beira: perto da parede lateral.
      const rng = createRng(state.tick * 71 + 17);
      const edge = (col: number): boolean => col <= 2 || col >= state.arena.cols - 3;
      const cell = pickFreeCell(state, rng, 4, edge);
      if (cell) {
        crew.warning = { ...cell, ticks: PIRATE_WARN_TICKS };
        state.events.push({ type: 'pirateWarn', ...cell });
      } else crew.timer = 60;
    }
  }
  if (crew.warning && --crew.warning.ticks <= 0) {
    const { col, row } = crew.warning;
    crew.warning = null;
    if (walkable(state, col, row)) {
      crew.nextId += 1;
      crew.list.push({ id: crew.nextId, col, row, tcol: col, trow: row, progress: 1, x: col + 0.5, y: row + 0.5, dx: 0, dy: 0, stay: PIRATE_STAY_TICKS, kegIn: 120 });
      state.events.push({ type: 'pirateSpawned', col, row });
    }
    crew.timer = PIRATE_RESPAWN_TICKS;
  }
  for (const pirate of [...crew.list]) {
    if (pirate.placing && pirate.placing > 0) {
      // Parado, soltando o barril: no meio da animação o barril cai na casa dele.
      pirate.placing -= 1;
      if (pirate.placing === PIRATE_PLACE_DROP_AT) {
        const col = Math.floor(pirate.x);
        const row = Math.floor(pirate.y);
        if (!state.bombs.some((b) => b.col === col && b.row === row)) {
          state.bombs.push({ owner: PIRATE_OWNER as unknown as PlayerId, col, row, ticksLeft: PIRATE_KEG_FUSE_TICKS, range: PIRATE_KEG_RANGE, walkThrough: [], keg: true });
          state.events.push({ type: 'kegPlaced', col, row });
        }
      }
      pirate.stay -= 1;
      if (pirate.stay <= 0) {
        crew.list.splice(crew.list.indexOf(pirate), 1);
        state.events.push({ type: 'pirateLeft', col: Math.floor(pirate.x), row: Math.floor(pirate.y) });
      }
      // O fogo ainda o derruba enquanto ele está parado (mesma regra de baixo).
      const cc = Math.floor(pirate.x);
      const rr = Math.floor(pirate.y);
      if (state.flames.some((f) => f.ticksLeft > 0 && f.col === cc && f.row === rr && (f.owners ?? []).some((o) => (o as number) !== PIRATE_OWNER))) killPirate(state, crew, pirate, cc, rr);
      continue;
    }
    move(state, pirate, PIRATE_SPEED);
    const col = pirate.progress < 0.5 ? pirate.col : pirate.tcol;
    const row = pirate.progress < 0.5 ? pirate.row : pirate.trow;
    // O pirata é imune ao fogo dos próprios barris: só morre por fogo de bomba de jogador.
    if (state.flames.some((f) => f.ticksLeft > 0 && f.col === col && f.row === row && (f.owners ?? []).some((o) => (o as number) !== PIRATE_OWNER))) {
      killPirate(state, crew, pirate, col, row);
      continue;
    }
    pirate.kegIn -= 1;
    if (pirate.kegIn <= 0) {
      pirate.kegIn = PIRATE_KEG_EVERY_TICKS;
      // Para o passo (fica no centro da casa em que está) e começa a largar o barril.
      pirate.tcol = pirate.col = col;
      pirate.trow = pirate.row = row;
      pirate.progress = 0;
      pirate.x = col + 0.5;
      pirate.y = row + 0.5;
      pirate.dx = 0;
      pirate.dy = 0;
      pirate.placing = PIRATE_PLACE_TICKS;
    }
    pirate.stay -= 1;
    if (pirate.stay <= 0) {
      crew.list.splice(crew.list.indexOf(pirate), 1);
      state.events.push({ type: 'pirateLeft', col, row });
    }
  }
}

function updateTreasure(state: GameState, treasure: PiratesState['treasure']): void {
  if (!treasure.cell) {
    treasure.timer -= 1;
    if (treasure.timer > 0) return;
    const cell = pickFreeCell(state, createRng(state.tick * 41 + 9), 4);
    if (!cell) {
      treasure.timer = 60;
      return;
    }
    treasure.cell = cell;
    treasure.ticks = TREASURE_STAY_TICKS;
    state.events.push({ type: 'treasureAppeared', ...cell });
    return;
  }
  const { col, row } = treasure.cell;
  const taker = state.players.find((p) => p.alive && p.sideline === null && Math.floor(p.x) === col && Math.floor(p.y) === row);
  if (taker) {
    const rng = createRng(state.tick * 53 + taker.id * 7 + 1);
    applyItem(taker, rng() < 0.5 ? 'hero' : 'vest');
    applyItem(taker, 'bomb');
    applyItem(taker, 'range');
    treasure.cell = null;
    treasure.opened += 1;
    treasure.timer = TREASURE_RESPAWN_TICKS;
    state.events.push({ type: 'treasureOpened', playerId: taker.id, col, row });
    return;
  }
  treasure.ticks -= 1;
  if (treasure.ticks <= 0 || getCell(state.arena, col, row) !== 'empty') {
    treasure.cell = null;
    treasure.timer = TREASURE_RESPAWN_TICKS;
  }
}

/** Um passo dos eventos da Ilha dos Piratas. */
export function updatePirates(state: GameState): void {
  const pirates = state.hazards?.pirates;
  if (!pirates || state.round.phase !== 'playing') return;
  updateTide(state, pirates.tide);
  updateCrew(state, pirates.crew);
  updateTreasure(state, pirates.treasure);
}
