import { SHOCK_FADE_TICKS, SHOCK_GROW_TICKS, SHOCK_RADIUS, SHOCK_TICKS, SONG_GROW_TICKS, SONG_HEADSTART_TICKS, SONG_RADIUS } from '../config/powers';
import type { GameState, PlayerState, ShockwaveState } from './types';

// Poder do Bolt: um círculo de choque nasce nele e cresce até SHOCK_RADIUS células. Quem o círculo alcança (sem escudo/herói)
// leva um choque e fica imobilizado SHOCK_TICKS (estrelinhas, não gelo). Cada jogador só leva uma vez por círculo.
// Poder da Ceci: mesmo mecanismo, mas é um canto — círculo maior e mais lento que hipnotiza (SONG_TICKS parado).

/** Raio atual (em células) do círculo, dado o tempo de vida dele. */
export function shockRadius(ticks: number, song = false): number {
  return song ? SONG_RADIUS * Math.min(1, ticks / SONG_GROW_TICKS) : SHOCK_RADIUS * Math.min(1, ticks / SHOCK_GROW_TICKS);
}

/** Passos até o círculo parar de crescer. */
export function shockGrowTicks(wave: Pick<ShockwaveState, 'song'>): number {
  return wave.song ? SONG_GROW_TICKS : SHOCK_GROW_TICKS;
}

export function spawnShockwave(state: GameState, owner: PlayerState, song = false): void {
  (state.shockwaves ??= []).push({ owner: owner.id, ticks: 0, hit: [], ...(song ? { song: true } : {}) });
}

export function updateShockwaves(state: GameState): void {
  const waves = state.shockwaves;
  if (!waves || waves.length === 0) return;
  for (const wave of [...waves]) {
    const owner = state.players.find((p) => p.id === wave.owner);
    wave.ticks += 1;
    if (!owner || !owner.alive || wave.ticks > shockGrowTicks(wave) + SHOCK_FADE_TICKS) {
      waves.splice(waves.indexOf(wave), 1);
      continue;
    }
    const radius = shockRadius(wave.ticks, wave.song);
    for (const o of state.players) {
      if (o.id === owner.id || !o.alive || o.sideline !== null || wave.hit.includes(o.id)) continue;
      if (Math.hypot(o.x - owner.x, o.y - owner.y) > radius) continue;
      wave.hit.push(o.id);
      if (o.shieldTicks > 0 || o.heroTicks > 0) continue;
      // Canto: todo mundo acorda junto, 1 s depois da Ceci parar de cantar. Choque: tempo fixo.
      o.frozenTicks = Math.max(o.frozenTicks ?? 0, wave.song ? (owner.singTicks ?? 0) + SONG_HEADSTART_TICKS : SHOCK_TICKS);
      o.stunned = true; // (sem bloco de gelo); a tela desenha estrelinhas no choque e notas/balanço na hipnose
      if (wave.song) o.hypnotized = true;
      o.slide = null;
      state.events.push({ type: wave.song ? 'hypnotized' : 'shocked', playerId: o.id, by: owner.id });
    }
  }
}
