import { describe, expect, it } from 'vitest';
import { OCTOPUS_FIRST_TICKS, OCTOPUS_GRAB_TICKS, OCTOPUS_SWING_TICKS, OCTOPUS_WARN_TICKS, SHARK_FIRST_TICKS, SHARK_WARN_TICKS } from '../../src/config/hazards';
import { stageById } from '../../src/config/stages';
import { createGameState, drainEvents, step } from '../../src/core';
import type { GameState } from '../../src/core';

const make = (): GameState => createGameState({ players: 2, enemies: 0, seed: 7, items: false, sideline: false, hazards: { currents: true, sea: true } });
const run = (state: GameState, n: number): void => {
  for (let i = 0; i < n; i++) step(state, {});
};

describe('Fundo do Mar: tubarão e polvo', () => {
  it('o estágio liga o tubarão e o polvo (e a versão grande também)', () => {
    expect(stageById('sea').hazards?.sea).toBe(true);
    expect(stageById('sea19').hazards?.sea).toBe(true);
    expect(make().hazards?.sea).toBeDefined();
  });

  it('tubarão: aviso na fileira, depois derruba quem está nela e faz bomba explodir', () => {
    const state = make();
    const sea = state.hazards!.sea!;
    sea.shark.timer = 1;
    run(state, 2);
    expect(sea.shark.phase).toBe('warn');
    expect(drainEvents(state).some((e) => e.type === 'sharkWarn')).toBe(true);
    const row = sea.shark.row;
    const victim = state.players[0]!;
    victim.x = 8.5;
    victim.y = row + 0.5;
    const other = state.players[1]!;
    other.x = 1.5;
    other.y = (row === 1 ? 3 : 1) + 0.5; // fora da fileira
    state.bombs.push({ owner: other.id, col: 3, row, ticksLeft: 500, range: 2, walkThrough: [] });
    sea.shark.timer = 1;
    run(state, 2);
    expect(sea.shark.phase).toBe('swim');
    run(state, 120);
    expect(victim.alive).toBe(false);
    expect(other.alive).toBe(true);
  });

  it('tubarão: escudo protege', () => {
    const state = make();
    const sea = state.hazards!.sea!;
    sea.shark.phase = 'swim';
    sea.shark.row = 5;
    sea.shark.dir = 1;
    sea.shark.x = 3;
    const p = state.players[0]!;
    p.x = 5.5;
    p.y = 5.5;
    p.shieldTicks = 600;
    run(state, 40);
    expect(p.alive).toBe(true);
  });

  it('polvo: aparece, prende quem está colado e uma explosão o derruba soltando um item de bomba', () => {
    const state = make();
    const sea = state.hazards!.sea!;
    expect(OCTOPUS_FIRST_TICKS).toBeGreaterThan(0);
    sea.octopus.timer = 1;
    state.players[0]!.x = 1.5;
    state.players[0]!.y = 1.5;
    state.players[1]!.x = 15.5;
    state.players[1]!.y = 11.5;
    run(state, 2);
    expect(sea.octopus.phase).toBe('warn');
    run(state, OCTOPUS_WARN_TICKS + 1);
    expect(sea.octopus.phase).toBe('here');
    const { col, row } = sea.octopus;
    const near = state.players[0]!;
    near.x = col + 0.5;
    near.y = row + 1.0;
    sea.octopus.swing = OCTOPUS_SWING_TICKS;
    run(state, 22);
    expect(near.alive).toBe(true);
    expect(near.frozenTicks ?? 0).toBeGreaterThan(OCTOPUS_GRAB_TICKS - 40);
    expect(near.stunned).toBe(true);
    // explosão na casa do polvo
    near.x = 1.5;
    near.y = 1.5;
    state.flames.push({ col, row, ticksLeft: 10, owners: [near.id] } as never);
    drainEvents(state);
    run(state, 1);
    expect(sea.octopus.phase).toBe('idle');
    expect(state.items.some((i) => i.col === col && i.row === row && i.kind === 'bomb')).toBe(true);
  });

  it('constantes razoáveis: tubarão avisa por 2 s', () => {
    expect(SHARK_WARN_TICKS).toBe(120);
    expect(SHARK_FIRST_TICKS).toBeGreaterThan(SHARK_WARN_TICKS);
  });
});
