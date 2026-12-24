import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const baseline = '6ba71b537170092d8839c540b2cdc87cb69a3394';
async function measure(source, redThreshold) {
  const image = await loadImage(source);
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  const width = image.width,
    height = image.height;
  const distances = new Float32Array(width * height);
  for (let index = 0; index < distances.length; index++) {
    distances[index] = data[index * 4] > redThreshold ? 10000 : 0;
  }
  // A distance ridge estimates local displayed thickness, independent of stem direction.
  for (let row = 1; row < height - 1; row++) {
    for (let column = 1; column < width - 1; column++) {
      const index = row * width + column;
      if (distances[index]) {
        distances[index] = Math.min(
          distances[index],
          distances[index - 1] + 1,
          distances[index - width] + 1,
          distances[index - width - 1] + Math.SQRT2,
          distances[index - width + 1] + Math.SQRT2,
        );
      }
    }
  }
  for (let row = height - 2; row > 0; row--) {
    for (let column = width - 2; column > 0; column--) {
      const index = row * width + column;
      if (distances[index]) {
        distances[index] = Math.min(
          distances[index],
          distances[index + 1] + 1,
          distances[index + width] + 1,
          distances[index + width + 1] + Math.SQRT2,
          distances[index + width - 1] + Math.SQRT2,
        );
      }
    }
  }
  const thicknesses = [];
  for (let row = 2; row < height - 2; row++) {
    for (let column = 2; column < width - 2; column++) {
      const index = row * width + column,
        distance = distances[index];
      if (distance < 2 || distance > 100) {
        continue;
      }
      const neighbors = [index - 1, index + 1, index - width, index + width];
      if (
        neighbors.every((neighbor) => distance >= distances[neighbor]) &&
        neighbors.some((neighbor) => distance > distances[neighbor])
      ) {
        thicknesses.push(2 * distance);
      }
    }
  }
  thicknesses.sort((first, second) => first - second);
  return {
    width,
    height,
    redThreshold,
    samples: thicknesses.length,
    lowerQuartile: thicknesses[Math.floor(thicknesses.length * 0.25)],
    median: thicknesses[Math.floor(thicknesses.length * 0.5)],
    upperQuartile: thicknesses[Math.floor(thicknesses.length * 0.75)],
  };
}
const previous = await measure(
  execFileSync('git', ['show', `${baseline}:docs/images/frost-window.png`], {
    maxBuffer: 8 * 1024 * 1024,
  }),
  55,
);
const current = await measure('docs/images/frost-window.png', 110);
const report = {
  baseline,
  method:
    'Twice 8-neighbor chamfer distance at 4-neighbor local ridges; red thresholds approximate half opacity for the two renderers. Finished images have different growth conditions; this compares display thickness, not paired physical branches.',
  previous,
  current,
  medianRatio: current.median / previous.median,
};
await mkdir('docs/validation', { recursive: true });
await writeFile('docs/validation/branch-width-validation.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.medianRatio > 1 / 3) {
  throw new Error('Displayed median branch width exceeds one third of baseline');
}
