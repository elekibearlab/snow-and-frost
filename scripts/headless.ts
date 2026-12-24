import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { Crystal } from '../src/core/crystal';
import { crystalPresets } from '../src/data/presets';
import { drawCrystal } from './drawCrystal';

await mkdir('docs/images/validation', { recursive: true });
await mkdir('docs/validation', { recursive: true });
await mkdir('public', { recursive: true });
await mkdir('.cache', { recursive: true });
const selected = process.argv[process.argv.indexOf('--preset') + 1];
if (process.argv.includes('--preset')) {
  const preset = crystalPresets.find((item) => item.id === selected)!;
  const crystal = new Crystal(401, { ...preset.parameters });
  const start = performance.now();
  while (crystal.steps < preset.steps && crystal.radius < 160) {
    crystal.step(10);
  }
  const canvas = createCanvas(1000, 1000);
  drawCrystal(canvas.getContext('2d') as unknown as CanvasRenderingContext2D, crystal, 1000, 1000);
  await writeFile(`docs/images/validation/crystal-${preset.id}.png`, canvas.toBuffer('image/png'));
  const cells: number[][] = [];
  for (let row = 0; row < crystal.size; row++) {
    for (let column = 0; column < crystal.size; column++) {
      const index = row * crystal.size + column;
      if (crystal.attached[index]) {
        cells.push([column - 200, row - 200, Number(crystal.iceMass[index].toFixed(3))]);
      }
    }
  }
  await writeFile(
    `.cache/${preset.id}.json`,
    JSON.stringify({ id: preset.id, cells, radius: crystal.radius }),
  );
  await writeFile(
    `.cache/${preset.id}-metrics.json`,
    JSON.stringify(
      {
        id: preset.id,
        steps: crystal.steps,
        radius: crystal.radius,
        cells: cells.length,
        seconds: (performance.now() - start) / 1000,
        parameters: preset.parameters,
      },
      null,
      2,
    ),
  );
  console.log(
    `${preset.id}: ${crystal.steps} steps, radius ${crystal.radius}, ${cells.length} cells, ${((performance.now() - start) / 1000).toFixed(1)}s`,
  );
} else {
  // Independent presets can occupy separate CPU cores without changing their numerical history.
  await Promise.all(
    crystalPresets.map(
      (preset) =>
        new Promise<void>((resolve, reject) => {
          const child = spawn(
            process.execPath,
            ['--import', 'tsx', import.meta.filename, '--preset', preset.id],
            { stdio: 'inherit' },
          );
          child.on('exit', (code) => {
            if (code === 0) {
              resolve();
            } else {
              reject(new Error(`${preset.id} exited ${code}`));
            }
          });
        }),
    ),
  );
  const sprites = await Promise.all(
    crystalPresets.map(async (preset) =>
      JSON.parse(await readFile(`.cache/${preset.id}.json`, 'utf8')),
    ),
  );
  await writeFile('public/crystals.json', JSON.stringify(sprites));
  const metrics = await Promise.all(
    crystalPresets.map(async (preset) =>
      JSON.parse(await readFile(`.cache/${preset.id}-metrics.json`, 'utf8')),
    ),
  );
  await writeFile('docs/validation/crystal-metrics.json', JSON.stringify(metrics, null, 2));
  const sheet = createCanvas(1500, 650),
    context = sheet.getContext('2d');
  context.fillStyle = '#050e20';
  context.fillRect(0, 0, 1500, 650);
  for (let index = 0; index < crystalPresets.length; index++) {
    const preset = crystalPresets[index],
      image = await loadImage(`docs/images/validation/crystal-${preset.id}.png`);
    context.drawImage(image, index * 300, 80, 300, 300);
    context.fillStyle = '#cce9fa';
    context.font = '20px sans-serif';
    context.fillText(preset.name.en, index * 300 + 16, 45);
    context.font = '15px sans-serif';
    context.fillStyle = '#7f9bb3';
    context.fillText(`${metrics[index].steps} steps`, index * 300 + 16, 415);
    context.fillText(`${metrics[index].cells} ice cells`, index * 300 + 16, 443);
  }
  await writeFile('docs/images/validation/crystal-contact-sheet.png', sheet.toBuffer('image/png'));
}
