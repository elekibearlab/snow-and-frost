import type { CrystalSprite } from './landscape';

/** Cells per side of each sprite; SPRITE_SIZE in winter.wgsl must match */
const SPRITE_SIZE = 401;
const HALF = (SPRITE_SIZE - 1) / 2;
/** The crystal's radius maps to this many sprite cells, leaving room for the tips */
const RADIUS_IN_SPRITE = 170;

/**
 * Loads the grown crystals (public/crystals.json, made by `npm run headless`) and resamples
 * each from hexagonal cells to a square sprite: x = ice coverage, y = ice mass.
 */
export async function loadSprites() {
  const response = await fetch(`${import.meta.env.BASE_URL}crystals.json`);
  if (!response.ok) {
    throw new Error('Run npm run headless');
  }
  const data = (await response.json()) as CrystalSprite[];
  const packed = new Float32Array(data.length * SPRITE_SIZE * SPRITE_SIZE * 2);
  data.forEach((sprite, number) => {
    const masses = new Float32Array(SPRITE_SIZE * SPRITE_SIZE);
    for (const [column, row, mass] of sprite.cells) {
      masses[(row + HALF) * SPRITE_SIZE + column + HALF] = mass;
    }
    const sample = (q: number, r: number) => {
      if (q < 0 || r < 0 || q >= SPRITE_SIZE || r >= SPRITE_SIZE) {
        return 0;
      }
      return masses[r * SPRITE_SIZE + q];
    };
    for (let y = 0; y < SPRITE_SIZE; y++) {
      for (let x = 0; x < SPRITE_SIZE; x++) {
        const worldX = ((x - HALF) * sprite.radius) / RADIUS_IN_SPRITE,
          worldY = ((y - HALF) * sprite.radius) / RADIUS_IN_SPRITE;
        // Screen position to axial (q, r)
        const axialRow = worldY / 0.8660254 + HALF,
          axialColumn = worldX - worldY / 1.7320508 + HALF;
        const q = Math.floor(axialColumn),
          r = Math.floor(axialRow),
          u = axialColumn - q,
          v = axialRow - r;
        const values = [sample(q, r), sample(q + 1, r), sample(q, r + 1), sample(q + 1, r + 1)];
        const weights = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
        let coverage = 0,
          mass = 0;
        values.forEach((value, index) => {
          coverage += Number(value > 0) * weights[index];
          mass += value * weights[index];
        });
        const index = (number * SPRITE_SIZE * SPRITE_SIZE + y * SPRITE_SIZE + x) * 2;
        packed[index] = coverage;
        packed[index + 1] = mass;
      }
    }
  });
  return packed;
}
