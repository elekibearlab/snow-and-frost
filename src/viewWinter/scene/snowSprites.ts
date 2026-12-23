import type { CrystalSprite } from './landscape';

export async function loadSprites() {
  const response = await fetch(`${import.meta.env.BASE_URL}crystals.json`);
  if (!response.ok) {
    throw new Error('Run npm run headless');
  }
  const data = (await response.json()) as CrystalSprite[];
  const packed = new Float32Array(data.length * 401 * 401 * 2);
  data.forEach((sprite, number) => {
    const masses = new Float32Array(401 * 401);
    for (const [column, row, mass] of sprite.cells) {
      masses[(row + 200) * 401 + column + 200] = mass;
    }
    const sample = (q: number, r: number) => {
      if (q < 0 || r < 0 || q > 400 || r > 400) {
        return 0;
      }
      return masses[r * 401 + q];
    };
    for (let y = 0; y < 401; y++) {
      for (let x = 0; x < 401; x++) {
        const worldX = ((x - 200) * sprite.radius) / 170,
          worldY = ((y - 200) * sprite.radius) / 170;
        const axialRow = worldY / 0.8660254 + 200,
          axialColumn = worldX - worldY / 1.7320508 + 200;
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
        const index = (number * 401 * 401 + y * 401 + x) * 2;
        packed[index] = coverage;
        packed[index + 1] = mass;
      }
    }
  });
  return packed;
}
