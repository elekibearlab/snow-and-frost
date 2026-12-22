import { writeFile } from 'node:fs/promises';
import { launchBrowser, openScene } from './browser.mjs';
const browser = await launchBrowser();
const checks = [];
function assert(value, message) {
  if (!value) {
    throw new Error(message);
  }
  checks.push(message);
}
try {
  const { page, check } = await openScene(browser, 'crystal', {
    capture: false,
    width: 1440,
    height: 900,
  });
  await page.select('aside select', 'fern');
  assert(
    await page.evaluate(() => window.snow.crystal.parameters.beta === 1.4),
    'Selecting a preset resets its parameters',
  );
  await page.click('aside button');
  assert(await page.evaluate(() => !window.snow.playing), 'Pause button changes playback state');
  await page.evaluate(() => window.captureFrame(4000));
  await page.click('aside input[type=checkbox]');
  await page.screenshot({ path: 'docs/images/crystal-lattice.png' });
  await page.click('aside input[type=checkbox]');
  const selects = await page.$$('aside select');
  await selects[1].select('vapor');
  await page.evaluate(() => {
    window.snow.reset();
    window.captureFrame(4000);
  });
  await page.screenshot({ path: 'docs/images/crystal-vapor.png' });
  await page.click('nav a[href="#frost"]');
  await page.waitForFunction(() => window.ready && window.snow.screen === 'frost');
  await page.select('aside select', 'window');
  assert(
    await page.evaluate(() => window.snow.mode === 'window' && window.snow.speed === 60),
    'Window mode resets its seed and growth speed',
  );
  await page.click('nav a[href="#winter"]');
  await page.waitForFunction(() => window.ready && window.snow.screen === 'winter');
  await page.click('aside input[type=checkbox]');
  assert(
    await page.evaluate(() => !window.snow.layers.landscape),
    'Winter landscape layer toggles independently',
  );
  await page.click('aside input[type=checkbox]');
  const repeatability = await page.evaluate(() => {
    const results = [];
    for (let repeat = 0; repeat < 2; repeat++) {
      window.snow.reset();
      window.captureFrame(120);
      results.push({
        phase: window.snow.frost.read().phase,
        pixels: window.snow.canvas
          .getContext('2d')
          .getImageData(0, 0, window.snow.canvas.width, window.snow.canvas.height).data,
      });
    }
    let phaseMax = 0,
      pixelMax = 0;
    for (let index = 0; index < results[0].phase.length; index++) {
      phaseMax = Math.max(phaseMax, Math.abs(results[0].phase[index] - results[1].phase[index]));
    }
    for (let index = 0; index < results[0].pixels.length; index++) {
      pixelMax = Math.max(pixelMax, Math.abs(results[0].pixels[index] - results[1].pixels[index]));
    }
    return { phaseMax, pixelMax };
  });
  assert(
    repeatability.phaseMax === 0 && repeatability.pixelMax <= 1,
    'Reset reproduces identical phase values and winter pixels within one 8-bit level',
  );
  await page.click('header > a[aria-label]');
  await page.waitForFunction(
    () => window.ready && document.querySelector('aside h2')?.textContent === '冬の絵',
  );
  assert(
    page.url().includes('lang=ja') && page.url().includes('#winter'),
    'Language switch preserves selected screen',
  );
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await page.screenshot({ path: 'docs/images/ui-mobile-ja.png', fullPage: true });
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Mobile layout has no horizontal overflow',
  );
  check();
  await writeFile('docs/ui-validation.json', JSON.stringify({ checks, repeatability }, null, 2));
  console.log(checks.join('\n'));
} finally {
  await browser.close();
}
