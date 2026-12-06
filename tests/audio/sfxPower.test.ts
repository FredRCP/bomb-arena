import { afterEach, describe, expect, it, vi } from 'vitest';
import { POWER_BOOST, Sfx, type PowerSfx } from '../../src/audio/sfx';
import { SHARK_SPEED } from '../../src/config/hazards';

/** Objeto "esponja": aceita qualquer método/propriedade (como um nó do Web Audio) e devolve outro igual. */
function fake(store: Record<string, unknown> = {}): any {
  const target = function () {} as unknown as Record<string, unknown>;
  return new Proxy(target, {
    get: (_t, key: string) => {
      if (key === 'connect') return (node: unknown) => node;
      if (key === 'then') return undefined;
      if (key in store) return store[key];
      return fake();
    },
    set: (_t, key: string, value) => {
      store[key] = value;
      return true;
    },
    apply: () => fake(),
  });
}

const ALL: PowerSfx[] = ['power-elephant', 'power-airplane', 'power-shield', 'power-freeze', 'power-stork', 'power-confuse', 'power-ghost', 'power-jump', 'power-sprint', 'power-slime', 'power-invisible', 'power-twinbombs', 'power-fog', 'power-magnet', 'power-decoys', 'power-song'];

function installAudio(): { sounds: () => number; gains: Array<Record<string, unknown>> } {
  let sounds = 0;
  const gains: Array<Record<string, unknown>> = [];
  class FakeContext {
    currentTime = 0;
    state = 'running';
    sampleRate = 8000;
    destination = fake();
    createGain() {
      const store: Record<string, unknown> = { gain: fake({ value: 1 }) };
      gains.push(store);
      return fake(store);
    }
    createOscillator() {
      sounds += 1;
      return fake();
    }
    createBufferSource() {
      sounds += 1;
      return fake();
    }
    createBuffer(_c: number, length: number) {
      return { getChannelData: () => new Float32Array(length) };
    }
    createBiquadFilter() {
      return fake();
    }
    createDynamicsCompressor() {
      return fake();
    }
    resume() {
      return Promise.resolve();
    }
    decodeAudioData() {
      return Promise.reject(new Error('sem arquivo'));
    }
  }
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('fetch', () => Promise.reject(new Error('sem rede')));
  return { sounds: () => sounds, gains };
}

describe('sons dos superpoderes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('todos os 15 superpoderes têm som (sintetizado ou de arquivo)', () => {
    for (const kind of ALL) {
      const audio = installAudio();
      const sfx = new Sfx();
      sfx.play(kind);
      expect(audio.sounds(), kind).toBeGreaterThan(0);
    }
  });

  it('os poderes saem por um canal com ganho extra, e os outros sons não', () => {
    const audio = installAudio();
    const sfx = new Sfx();
    sfx.play('place');
    const before = audio.gains.filter((g) => (g.gain as { value: number }).value === POWER_BOOST).length;
    expect(before).toBe(0);
    sfx.play('power-elephant');
    const after = audio.gains.filter((g) => (g.gain as { value: number }).value === POWER_BOOST).length;
    expect(after).toBe(1);
    expect(POWER_BOOST).toBeGreaterThan(1.5);
  });

  it('tubarão cruza a arena em cerca de 3 s', () => {
    const seconds = (19 + 3) / SHARK_SPEED / 60;
    expect(seconds).toBeGreaterThan(2.6);
    expect(seconds).toBeLessThan(3.6);
  });
});
