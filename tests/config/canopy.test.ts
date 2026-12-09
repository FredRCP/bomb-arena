import { describe, expect, it } from 'vitest';
import { CANOPY_GUST_PERIOD, CANOPY_GUST_TICKS, canopyAlpha, canopyCells } from '../../src/config/canopy';

function arena(cols: number, rows: number) {
  const cells: string[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push(r === 0 || c === 0 || r === rows - 1 || c === cols - 1 || (r % 2 === 0 && c % 2 === 0) ? 'wall' : 'empty');
  return { cols, rows, cells };
}

describe('copas da Selva', () => {
  it('ficam só sobre pilares internos, longe das bordas e dos cantos de saída', () => {
    const a = arena(17, 13);
    const list = canopyCells(a);
    expect(list.length).toBeGreaterThan(3);
    for (const c of list) {
      expect(a.cells[c.row * a.cols + c.col]).toBe('wall');
      expect(c.col).toBeGreaterThan(2);
      expect(c.row).toBeGreaterThan(2);
      expect(Math.min(c.col, a.cols - 1 - c.col) + Math.min(c.row, a.rows - 1 - c.row)).toBeGreaterThan(4);
    }
  });

  it('a copa fica fechada quase sempre e abre (quase transparente) durante a rajada, desencontrada entre as árvores', () => {
    expect(canopyAlpha(CANOPY_GUST_TICKS + 5, 0)).toBeGreaterThan(0.9);
    expect(canopyAlpha(Math.floor(CANOPY_GUST_TICKS / 2), 0)).toBeLessThan(0.3);
    expect(canopyAlpha(Math.floor(CANOPY_GUST_TICKS / 2), 1)).toBeGreaterThan(0.9);
    expect(canopyAlpha(CANOPY_GUST_PERIOD, 0)).toBeCloseTo(canopyAlpha(0, 0), 5);
  });
});
