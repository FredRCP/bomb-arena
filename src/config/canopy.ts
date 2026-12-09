// Selva: onde ficam as copas e quando o vento as abre. Puro (sem Phaser), para testar.

/** Raio (em células) da copa em volta do centro do pilar, para saber quem está escondido. */
export const CANOPY_RADIUS = 1.25;
export const CANOPY_GUST_PERIOD = 17 * 60;
export const CANOPY_GUST_TICKS = 130;
const HIDDEN_ALPHA = 0.94;
const GUST_ALPHA = 0.22;

/** Centros das copas: pilares internos num padrão que deixa os cantos de saída livres. */
export function canopyCells(arena: { cols: number; rows: number; cells: readonly string[] }): Array<{ col: number; row: number }> {
  const out: Array<{ col: number; row: number }> = [];
  for (let row = 2; row < arena.rows - 2; row++) {
    for (let col = 2; col < arena.cols - 2; col++) {
      if (arena.cells[row * arena.cols + col] !== 'wall') continue;
      const a = (col - 1) >> 1;
      const b = (row - 1) >> 1;
      if (a % 2 === 1 && b % 2 === 1) out.push({ col, row });
    }
  }
  return out;
}

/** Opacidade da copa no passo `tick` (o `index` desencontra as rajadas entre as árvores). */
export function canopyAlpha(tick: number, index: number): number {
  const phase = (tick + index * 197) % CANOPY_GUST_PERIOD;
  if (phase >= CANOPY_GUST_TICKS) return HIDDEN_ALPHA;
  const t = phase / CANOPY_GUST_TICKS;
  const dip = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1; // desce rápido, fica, sobe
  return HIDDEN_ALPHA + (GUST_ALPHA - HIDDEN_ALPHA) * Math.max(0, Math.min(1, dip));
}

