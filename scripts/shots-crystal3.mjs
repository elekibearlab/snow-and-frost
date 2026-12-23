import { writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { launchBrowser, openScene, waitForStats } from './browser.mjs';
const browser = await launchBrowser();
const report = [];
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
        await window.captureFrame(100);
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
    for (const angle of ['oblique', 'side', 'top']) {
      await page.evaluate((angle) => {
        const view = window.snow.renderer;
        view.controls.autoRotate = false;
        view.setAngle(angle);
        window.snow.draw();
      }, angle);
      await page.screenshot({
        path: `docs/images/${id === 'dendrite' && angle === 'oblique' ? '' : 'validation/'}crystal3d-${id}-${angle}.png`,
      });
    }
    check();
    report.push({ id, ...metrics });
    console.log(id, metrics);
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
