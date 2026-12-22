import { describe, it, expect } from 'vitest';
import { Crystal } from '../src/core/Crystal';
import { crystalPresets } from '../src/data/Presets';

describe('Gravner–Griffeath lattice map', () => {
  it('starts with one permanent ice cell and a homogeneous vapor reservoir', () => {
    const crystal = new Crystal(31, crystalPresets[0].parameters);
    expect(crystal.attached.reduce((sum, value) => sum + value, 0)).toBe(1);
    expect(crystal.vapor[0]).toBe(0.5);
    expect(crystal.vapor[15 * 32]).toBe(0);
  });
  it('keeps all six rotations and nonnegative finite mass through attachment and melting', () => {
    const crystal = new Crystal(61, { ...crystalPresets[1].parameters });
    crystal.step(600);
    for (let row = -20; row <= 20; row++) {
      for (let column = -20; column <= 20; column++) {
        if (Math.abs(column + row) > 20) {
          continue;
        }
        const index = (row + 30) * 61 + column + 30;
        const rotated = (column + row + 30) * 61 - row + 30;
        expect(crystal.attached[index]).toBe(crystal.attached[rotated]);
        expect(crystal.iceMass[index]).toBeCloseTo(crystal.iceMass[rotated], 8);
        expect(Number.isFinite(crystal.vapor[index])).toBe(true);
        expect(crystal.vapor[index]).toBeGreaterThanOrEqual(0);
      }
    }
    expect(crystal.radius).toBeGreaterThan(3);
    expect(crystal.iceMass[30 * 62]).toBe(1);
  });
  it('freezes the entire boundary before attachment tests, with no in-place diffusion', () => {
    const crystal = new Crystal(11, {
      rho: 0.7,
      beta: 99,
      alpha: 99,
      theta: 0,
      kappa: 0.1,
      mu: 0.2,
      gamma: 0.01,
      sigma: 0,
    });
    crystal.step();
    const neighbor = 5 * 11 + 6;
    expect(crystal.boundaryMass[neighbor]).toBeCloseTo(0.7 * 0.9 * 0.8);
    expect(crystal.iceMass[neighbor]).toBeCloseTo(0.7 * 0.1 * 0.99);
    expect(crystal.vapor[neighbor]).toBeCloseTo(0.7 * 0.9 * 0.2 + 0.7 * 0.1 * 0.01);
    expect(crystal.vapor[0]).toBe(0.7);
  });
});
