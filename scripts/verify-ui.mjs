import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { launchBrowser, openScene } from './browser.mjs';
const browser = await launchBrowser();
const report = [];
try {
  for (const [screen, mode] of [
    ['crystal', 'single'],
    ['frost', 'single'],
    ['frost', 'window'],
    ['winter', 'window'],
  ]) {
    const { page, check } = await openScene(browser, screen, {
      mode,
      capture: false,
      lang: 'ja',
      width: 1440,
      height: 900,
    });
    const benchmark = await page.evaluate(async () => {
      const simulation = window.snow;
      simulation.canvas.width = 1920;
      simulation.canvas.height = 1080;
      const start = performance.now();
      for (let frame = 0; frame < 120; frame++) {
        await new Promise(requestAnimationFrame);
        simulation.advance();
        simulation.draw();
        await simulation.device.queue.onSubmittedWorkDone();
      }
      simulation.fps = 120000 / (performance.now() - start);
      return {
        fps: simulation.fps,
        speed: simulation.speed,
        steps: simulation.screen === 'crystal' ? simulation.crystal.steps : simulation.frost.steps,
        width: simulation.canvas.width,
        height: simulation.canvas.height,
      };
    });
    await page.evaluate(async () => {
      window.snow.playing = false;
      await window.captureFrame(0);
    });
    if (screen === 'crystal') {
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Space');
      assert.equal(await page.evaluate(() => window.snow.playing), true);
      await page.keyboard.press('Space');
      await page.keyboard.press('KeyR');
      assert.equal(await page.evaluate(() => window.snow.crystal.steps), 0);
      await page.evaluate(() => window.captureFrame(6200));
    }
    const name = screen === 'frost' ? `frost-${mode}` : screen;
    await page.screenshot({ path: `docs/images/ui-${name}-ja.png` });
    if (screen === 'crystal') {
      await page.screenshot({ path: 'docs/images/ui-ja.png' });
    }
    check();
    report.push({ screen, mode, ...benchmark });
    await page.close();
  }
  const { page, check } = await openScene(browser, 'crystal', {
    capture: false,
    lang: 'en',
    width: 1440,
    height: 900,
  });
  await page.evaluate(() => window.captureFrame(6000));
  await page.screenshot({ path: 'docs/images/ui-en.png' });
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => window.ready && window.snow.screen === 'crystal3');
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => window.ready && window.snow.screen === 'frost');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await page.screenshot({ path: 'docs/images/ui-mobile-ja.png' });
  check();
  await page.close();
  const absent = await browser.newPage();
  await absent.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'gpu', { value: undefined });
  });
  await absent.goto(`${process.env.ORIGIN ?? 'http://127.0.0.1:5199'}/`);
  await absent.waitForSelector('[role=alert]');
  assert.match(await absent.$eval('[role=alert]', (element) => element.textContent), /WebGPU/);
  await absent.close();
  await writeFile(
    'docs/ui-validation.json',
    JSON.stringify(
      { keyboard: true, unsupportedWebGPU: true, mobile: true, benchmark: report },
      null,
      2,
    ),
  );
  console.log(report);
} finally {
  await browser.close();
}
