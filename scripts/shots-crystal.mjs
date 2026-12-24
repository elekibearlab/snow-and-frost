import { writeFile, readFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { launchBrowser, openScene } from './browser.mjs';
const browser = await launchBrowser();
try {
  const { page, check } = await openScene(browser, 'crystal');
  const presets = JSON.parse(await readFile('docs/validation/crystal-metrics.json', 'utf8'));
  const report = [];
  for (const preset of presets) {
    const actual = await page.evaluate(async (preset) => {
      window.snow.setPreset(preset.id);
      await window.captureFrame(preset.steps);
      await window.snow.metrics.update(window.snow.crystal.buffer);
      const data = await window.snow.crystal.read();
      let cells = 0;
      for (let index = 0; index < data.length; index += 4) {
        cells += Number(data[index] > 0.5);
      }
      return { cells, radius: window.snow.metrics.radius, steps: window.snow.crystal.steps };
    }, preset);
    await page.screenshot({ path: `docs/images/validation/crystal-${preset.id}.png` });
    report.push({
      id: preset.id,
      original: { cells: preset.cells, radius: preset.radius, steps: preset.steps },
      webgpu: actual,
    });
    check();
  }
  await writeFile('docs/validation/crystal-webgpu-shapes.json', JSON.stringify(report, null, 2));
  for (const [name, steps, property] of [
    ['crystal-lattice', 290, 'enlarged'],
    ['crystal-vapor', 4000, 'vaporView'],
  ]) {
    await page.evaluate(
      async ({ steps, property }) => {
        window.snow.setPreset('fern');
        window.snow[property] = true;
        await window.captureFrame(steps);
      },
      { steps, property },
    );
    await page.screenshot({ path: `docs/images/validation/${name}.png` });
    await page.evaluate(() => {
      window.snow.enlarged = false;
      window.snow.vaporView = false;
    });
  }
  await page.close();
  const sheet = createCanvas(1800, 500),
    context = sheet.getContext('2d');
  context.fillStyle = '#05070f';
  context.fillRect(0, 0, 1800, 500);
  for (let index = 0; index < presets.length; index++) {
    const item = presets[index];
    const image = await loadImage(`docs/images/validation/crystal-${item.id}.png`);
    context.drawImage(image, 420, 0, 1080, 1080, index * 360, 55, 360, 360);
    context.fillStyle = '#d9eefa';
    context.font = '20px sans-serif';
    context.fillText(item.id, index * 360 + 16, 35);
    context.font = '16px sans-serif';
    context.fillText(`${item.steps} steps`, index * 360 + 16, 450);
  }
  await writeFile('docs/images/validation/crystal-contact-sheet.png', sheet.toBuffer('image/png'));
} finally {
  await browser.close();
}
