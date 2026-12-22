import { mkdir, writeFile } from 'node:fs/promises';
import { launchBrowser, openScene } from './browser.mjs';
const browser = await launchBrowser();
await mkdir('docs/images', { recursive: true });
try {
  for (const [screen, mode, steps, name] of [
    ['frost', 'single', 6000, 'frost-single'],
    ['frost', 'window', 1400, 'frost-window'],
    ['winter', 'window', 1200, 'winter'],
  ]) {
    const { page, check } = await openScene(browser, screen, { mode });
    // Batches keep the browser responsive even when the solver is running far ahead of real time.
    for (let done = 0; done < steps; done += 100) {
      await page.evaluate(() => window.captureFrame(100));
    }
    await page.screenshot({ path: `docs/images/${name}.png` });
    if (screen === 'frost') {
      await page.evaluate(() => {
        window.snow.temperatureView = true;
        window.snow.draw();
      });
      await page.screenshot({ path: `docs/images/${name}-temperature.png` });
      const metrics = await page.evaluate(() => {
        const state = window.snow.frost.read();
        let cells = 0;
        for (const value of state.phase) {
          if (value > 0.5) {
            cells++;
          }
        }
        return { steps: state.steps, cells, size: state.size };
      });
      await writeFile(`docs/${name}-metrics.json`, JSON.stringify(metrics, null, 2));
    }
    check();
    console.log(`${name}: ${steps} steps`);
    await page.close();
  }
  for (const lang of ['ja', 'en']) {
    const { page, check } = await openScene(browser, 'crystal', {
      capture: false,
      lang,
      width: 1440,
      height: 900,
    });
    await page.evaluate(() => window.captureFrame(3000));
    await page.screenshot({ path: `docs/images/ui-${lang}.png` });
    check();
    await page.close();
  }
} finally {
  await browser.close();
}
