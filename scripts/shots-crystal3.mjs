import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { launchBrowser, openScene, waitForStats } from './browser.mjs';
const browser = await launchBrowser();
const report = [];

async function measureFrame(png) {
  const image = await loadImage(Buffer.from(png));
  const context = createCanvas(image.width, image.height).getContext('2d');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, image.width, image.height).data;
  let left = image.width;
  let right = -1;
  let top = image.height;
  let bottom = -1;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const offset = (y * image.width + x) * 4;
      if (
        Math.max(
          Math.abs(pixels[offset] - pixels[0]),
          Math.abs(pixels[offset + 1] - pixels[1]),
          Math.abs(pixels[offset + 2] - pixels[2]),
        ) <= 12
      ) {
        continue;
      }
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  assert.ok(left > 0 && top > 0 && right < image.width - 1 && bottom < image.height - 1);
  assert.ok(right >= left && bottom >= top, 'The capture contains no crystal');
  const width = right - left + 1;
  const height = bottom - top + 1;
  const shortSide = Math.min(image.width, image.height);
  return { width, height, shortSide, fraction: Math.max(width, height) / shortSide };
}

try {
  for (const id of ['plate', 'dendrite', 'column', 'prism']) {
    const { page, check } = await openScene(browser, 'crystal3');
    await page.evaluate(async (id) => {
      window.snow.setPreset(id);
      await window.captureFrame(0);
    }, id);
    for (let batch = 0; batch < 200; batch++) {
      const grew = await page.evaluate(async () => {
        const previous = window.snow.steps;
        window.snow.advance(100);
        await window.snow.refreshSurface();
        return window.snow.steps > previous;
      });
      if (!grew) {
        break;
      }
    }
    const metrics = await page.evaluate(async () => {
      const field = window.snow.crystal3;
      const data = await field.read();
      const center = 100,
        size = 201,
        plane = size * size;
      let differences = 0,
        cells = 0;
      for (let z = 0; z < 101; z++) {
        for (let row = 0; row < size; row++) {
          for (let column = 0; column < size; column++) {
            const q = column - center,
              r = row - center;
            if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) >= 98) {
              continue;
            }
            const index = (z * plane + row * size + column) * 4,
              rotated = (z * plane + (q + r + center) * size - r + center) * 4;
            if (data[index] > 0.5) {
              cells++;
            }
            differences += Number(data[index] !== data[rotated]);
          }
        }
      }
      return {
        steps: field.steps,
        cells,
        minimum: window.snow.renderer.minimum,
        maximum: window.snow.renderer.maximum,
        sixfoldDifferences: differences,
        sixfoldDifferenceFraction: differences / Math.max(1, cells),
      };
    });
    const framing = {};
    for (const angle of ['oblique', 'side', 'top']) {
      await page.evaluate(async (angle) => {
        const view = window.snow.renderer;
        view.controls.autoRotate = false;
        view.setAngle(angle);
        window.snow.draw();
        await window.snow.device.queue.onSubmittedWorkDone();
      }, angle);
      const png = await page.screenshot({
        path: `docs/images/${id === 'dendrite' && angle === 'oblique' ? '' : 'validation/'}crystal3d-${id}-${angle}.png`,
      });
      framing[angle] = await measureFrame(png);
      if (angle === 'side' && ['plate', 'dendrite'].includes(id)) {
        framing[angle].fraction = framing[angle].width / framing[angle].shortSide;
      }
      const { fraction } = framing[angle];
      assert.ok(fraction >= 0.7 && fraction <= 0.8, `${id} / ${angle}: ${fraction}`);
    }
    check();
    report.push({ id, ...metrics, framing });
    console.log(id, metrics, framing);
    await page.close();
  }
  const { page, check } = await openScene(browser, 'crystal3', {
    capture: false,
    lang: 'ja',
    width: 1440,
    height: 900,
  });
  await page.evaluate(async () => {
    await window.captureFrame(10000);
    window.snow.renderer.setAngle('oblique');
    window.snow.draw();
  });
  await waitForStats(page);
  await page.screenshot({ path: 'docs/images/validation/ui-crystal3-ja.png' });
  const fps = await page.evaluate(async () => {
    window.snow.canvas.width = 1920;
    window.snow.canvas.height = 1080;
    let frames = 0;
    const start = performance.now();
    for (let index = 0; index < 120; index++) {
      await new Promise(requestAnimationFrame);
      window.snow.advance();
      window.snow.draw();
      await window.snow.device.queue.onSubmittedWorkDone();
      frames++;
    }
    return (frames * 1000) / (performance.now() - start);
  });
  check();
  console.log('3D FPS', fps);
  await page.close();
  await writeFile(
    'docs/validation/crystal3-shapes.json',
    JSON.stringify(
      {
        presets: report,
        renderBenchmark: {
          width: 1920,
          height: 1080,
          stepsPerFrame: 6,
          fps,
          includesSurfaceWorker: true,
        },
      },
      null,
      2,
    ),
  );
  const sheet = createCanvas(1440, 1140),
    context = sheet.getContext('2d');
  context.fillStyle = '#050b18';
  context.fillRect(0, 0, 1440, 1140);
  for (const [row, preset] of report.entries()) {
    for (const [column, angle] of ['oblique', 'side', 'top'].entries()) {
      const image = await loadImage(
        `docs/images/${preset.id === 'dendrite' && angle === 'oblique' ? '' : 'validation/'}crystal3d-${preset.id}-${angle}.png`,
      );
      context.drawImage(image, column * 480, row * 285 + 15, 480, 270);
      context.fillStyle = '#dceffa';
      context.font = '15px sans-serif';
      context.fillText(`${preset.id} · ${angle}`, column * 480 + 10, row * 285 + 16);
    }
  }
  await writeFile(
    'docs/images/validation/crystal3d-contact-sheet.png',
    sheet.toBuffer('image/png'),
  );
} finally {
  await browser.close();
}
