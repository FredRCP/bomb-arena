import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../src/characters/characters';
import { POWER_INFO } from '../../src/characters/powerInfo';

describe('textos dos superpoderes', () => {
  it('todo personagem com superpoder tem nome, descrição e historinha', () => {
    for (const character of CHARACTERS.filter((c) => c.power)) {
      const info = POWER_INFO[character.id];
      expect(info, character.id).toBeTruthy();
      expect(info!.name.length).toBeGreaterThan(2);
      expect(info!.what.length).toBeGreaterThan(10);
      expect(info!.story.length).toBeGreaterThan(10);
      expect(info!.what.length, `${character.id} what`).toBeLessThanOrEqual(80);
      expect(info!.story.length, `${character.id} story`).toBeLessThanOrEqual(85);
    }
  });
});
