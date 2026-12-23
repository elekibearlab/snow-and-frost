import { mkdir, writeFile } from 'node:fs/promises';
import { launchBrowser, openScene, waitForStats } from './browser.mjs';
const browser = await launchBrowser();
await mkdir('docs/images/validation', { recursive: true });
try {
  for (const [screen, mode, steps, name] of [
    ['frost', 'single', 6000, 'frost-single'],
    ['frost', 'window', 27000, 'frost-window'],
    ['winter', 'window', 27000, 'winter'],
  ]) {
    const { page, check } = await openScene(browser, screen, { mode });
    // Batches keep the browser responsive even when the solver is running far ahead of real time.
    for (let done = 0; done < steps; done += 100) {
      await page.evaluate(() => window.captureFrame(100));
      if (mode === 'window' && screen === 'frost' && [6000, 12000, 18000].includes(done + 100)) {
        await page.screenshot({ path: `docs/images/validation/frost-window-${done + 100}.png` });
      }
    }
    await page.screenshot({
      path: `docs/images/${name === 'frost-single' ? 'validation/' : ''}${name}.png`,
    });
    if (screen === 'frost') {
      await page.evaluate(() => {
        window.snow.temperatureView = true;
        window.snow.draw();
      });
      await page.screenshot({ path: `docs/images/validation/${name}-temperature.png` });
      const metrics = await page.evaluate(async () => {
        const state = await window.snow.frost.readState();
        let cells = 0;
        for (const value of state.phase) {
          if (value > 0.5) {
            cells++;
          }
        }
        const fraction = (x0, y0, x1, y1) => {
          let frozen = 0,
            total = 0;
          for (let row = y0; row < y1; row++) {
            for (let column = x0; column < x1; column++) {
              total++;
              if (state.phase[row * state.size + column] > 0.5) {
                frozen++;
              }
            }
          }
          return frozen / total;
        };
        return {
          steps: state.steps,
          cells,
          width: state.size,
          height: state.height,
          centerFraction: fraction(
            Math.floor(state.size * 0.3),
            Math.floor(state.height * 0.3),
            Math.floor(state.size * 0.7),
            Math.floor(state.height * 0.7),
          ),
          cornerFraction: fraction(
            0,
            0,
            Math.floor(state.size * 0.1),
            Math.floor(state.height * 0.1),
          ),
        };
      });
      await writeFile(`docs/validation/${name}-metrics.json`, JSON.stringify(metrics, null, 2));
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
    await waitForStats(page);
    await page.screenshot({
      path: `docs/images/${lang === 'ja' ? '' : 'validation/'}ui-${lang}.png`,
    });
    check();
    await page.close();
  }
} finally {
  await browser.close();
}
