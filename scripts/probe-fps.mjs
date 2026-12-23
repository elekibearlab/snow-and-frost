// Opens each screen in real time (not capture mode), waits, and reads the FPS from the panel.
import { launchBrowser } from './browser.mjs';
const out = process.argv[2];
const browser = await launchBrowser();
const screens = [
  ['crystal', 'single'],
  ['crystal3', 'single'],
  ['frost', 'single'],
  ['frost', 'window'],
  ['winter', 'window'],
];
for (const [screen, mode] of screens) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:5199/?lang=ja&mode=${mode}#${screen}`, {
    waitUntil: 'networkidle0',
  });
  await new Promise((r) => setTimeout(r, 8000));
  const text = await page.evaluate(
    () => document.body.innerText.match(/FPS\s*\n?\s*([\d.]+)/)?.[1] ?? '?',
  );
  const step = await page.evaluate(
    () => document.body.innerText.match(/ステップ\s*\n?\s*([\d,]+)/)?.[1] ?? '?',
  );
  await page.screenshot({ path: `${out}/${screen}-${mode}.png` });
  console.log(screen, mode, 'FPS', text, 'step', step, errors.slice(0, 3).join(' | '));
  await page.close();
}
await browser.close();
