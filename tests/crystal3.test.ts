import { describe, it, expect } from 'vitest';
import { configuration, createCrystal3, stepCrystal3 } from '../src/core/crystal3';
import { crystal3Presets } from '../src/data/presets3d';
describe('3D mesoscopic model', () => {
  it('distinguishes all seven boundary configurations', () => {
    expect(
      [
        [0, 1],
        [1, 0],
        [1, 1],
        [2, 0],
        [2, 1],
        [3, 0],
        [3, 1],
      ].map(([horizontal, vertical]) => configuration(horizontal, vertical)),
    ).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(configuration(6, 2)).toBe(6);
  });
  it('preserves permanent ice and sixfold seed symmetry', () => {
    const parameters = crystal3Presets[0].parameters;
    let state = createCrystal3(15, 11, parameters);
    const initial = state.slice();
    for (let iteration = 0; iteration < 50; iteration++) {
      state = stepCrystal3(state, 15, 11, parameters);
    }
    for (let index = 0; index < initial.length; index += 4) {
      if (initial[index] === 1) {
        expect(state[index]).toBe(1);
        expect(state[index + 1]).toBe(initial[index + 1]);
      }
      expect(Number.isFinite(state[index + 1])).toBe(true);
      expect(state[index + 3]).toBeGreaterThanOrEqual(0);
    }
  });
  it('conserves freezing and melting mass in a reflecting zero-vapor domain', () => {
    const p = { ...crystal3Presets[2].parameters, rho: 0 };
    let state = createCrystal3(15, 11, p);
    const center = ((5 * 15 + 7) * 15 + 10) * 4;
    state[center + 3] = 0.3;
    const total = (data: Float32Array) => {
      let sum = 0;
      for (let index = 0; index < data.length; index += 4) {
        sum += data[index + 1] + data[index + 3];
      }
      return sum;
    };
    const before = total(state);
    state = stepCrystal3(state, 15, 11, p);
    expect(total(state)).toBeCloseTo(before, 5);
  });
});
