import { describe, expect, it } from 'vitest';
import { STAGES, stageById } from '../../src/config/stages';
import { trafficLanes } from '../../src/core/traffic';

describe('arenas grandes (19 x 13)', () => {
  const bigs = STAGES.filter((stage) => stage.id.endsWith('19'));

  it('todas as fases com versão grande: todas as fases com tema próprio', () => {
    expect(bigs.map((stage) => stage.id).sort()).toEqual(['construction19', 'egypt19', 'ice19', 'jungle19', 'pirates19', 'playground19', 'racing19', 'sea19', 'temple19', 'train19', 'volcano19']);
    for (const stage of bigs) {
      expect(stage.cols).toBe(19);
      expect(stage.rows).toBe(13);
      expect(stage.mobileOk).toBe(false);
    }
  });

  it('as faixas de tráfego da Selva e do Trenzinho grandes ficam dentro da arena, em fileiras/colunas ímpares', () => {
    for (const id of ['jungle19', 'train19']) {
      const stage = stageById(id);
      const kind = stage.hazards?.traffic;
      expect(kind).toBeTruthy();
      for (const lane of trafficLanes(kind!, stage.cols, stage.rows)) {
        const limit = lane.axis === 'row' ? stage.rows : stage.cols;
        expect(lane.index).toBeGreaterThan(0);
        expect(lane.index).toBeLessThan(limit - 1);
        expect(lane.index % 2).toBe(1);
      }
    }
  });

  it('a Selva grande tem a trilha do meio na coluna central (9)', () => {
    const stage = stageById('jungle19');
    expect(trafficLanes('log', stage.cols, stage.rows).map((lane) => lane.index)).toEqual([3, 9, 15]);
  });
});
