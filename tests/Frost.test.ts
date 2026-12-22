import { it, expect } from 'vitest';
import { createFrost, frostParameters, stepFrost } from '../src/core/Frost';

it('preserves a uniform equilibrium and zero normal heat flux', () => {
  const state = createFrost(16, 'single');
  state.phase.fill(0.5);
  state.temperature.fill(1);
  const next = stepFrost(state, { ...frostParameters, noise: 0 });
  expect([...next.phase].every((value) => value === 0.5)).toBe(true);
  expect([...next.temperature].every((value) => value === 1)).toBe(true);
});
it('accounts for latent heat without creating net heat by diffusion', () => {
  let state = createFrost(32, 'single');
  const initialHeat = state.temperature.reduce(
    (sum, value, index) => sum + value - frostParameters.latentHeat * state.phase[index],
    0,
  );
  for (let step = 0; step < 30; step++) {
    state = stepFrost(state, frostParameters);
  }
  const finalHeat = state.temperature.reduce(
    (sum, value, index) => sum + value - frostParameters.latentHeat * state.phase[index],
    0,
  );
  expect(finalHeat).toBeCloseTo(initialHeat, 4);
  expect(
    [...state.phase].every((value) => Number.isFinite(value) && value >= 0 && value <= 1),
  ).toBe(true);
});
it('places window grains on all edges with reproducible orientations and scratches', () => {
  const state = createFrost(64, 'window');
  const other = createFrost(64, 'window');
  expect(state.phase).toEqual(other.phase);
  expect(new Set(state.orientation).size).toBeGreaterThan(20);
  for (const index of [3, 32, 60]) {
    expect(Math.max(...state.phase.slice(index * 64, (index + 1) * 64))).toBeGreaterThan(0.5);
  }
});

it('keeps the rectangular pane center clear and the corners colder than a single edge', () => {
  const state = createFrost(320, 'window', 19, 180);
  expect(state.phase.length).toBe(320 * 180);
  const center = 90 * 320 + 160;
  expect(state.phase[center]).toBe(0);
  expect(state.temperature[center]).toBeGreaterThan(1);
  expect(state.temperature[0]).toBeLessThan(state.temperature[160]);
  expect(state.temperature[160]).toBeLessThan(state.temperature[center]);
});
