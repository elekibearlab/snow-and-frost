import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

export async function launchBrowser() {
  const executablePath =
    process.env.CHROME_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
    ].find(existsSync);
  if (!executablePath) {
    throw new Error('Set CHROME_PATH to a Chromium executable');
  }
  const cache = resolve('.browser-cache');
  await mkdir(cache, { recursive: true });
  return puppeteer.launch({
    executablePath,
    headless: true,
    userDataDir: resolve(cache, process.env.SNOW_PROFILE ?? 'profile'),
    env: { ...process.env, TEMP: cache, TMP: cache, TMPDIR: cache },
    args: process.env.SOFTWARE_GL
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox']
      : ['--no-sandbox'],
  });
}

export async function openScene(
  browser,
  screen,
  { capture = true, manual = true, mode = 'single', lang = 'en', width = 1920, height = 1080 } = {},
) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const response = await page.goto(
    `${process.env.ORIGIN ?? 'http://127.0.0.1:5199'}/?lang=${lang}&manual=${Number(manual)}&capture=${capture ? 1 : 0}&mode=${mode}#${screen}`,
    { waitUntil: 'networkidle0' },
  );
  if (!response?.ok() && response?.status() !== 304) {
    throw new Error(`Could not load ${screen}: HTTP ${response?.status()}`);
  }
  await page.waitForFunction(() => window.ready || document.querySelector('[role=alert]'), {
    timeout: 60000,
  });
  if (!(await page.evaluate(() => window.ready))) {
    throw new Error(await page.$eval('[role=alert]', (element) => element.textContent));
  }
  return {
    page,
    check() {
      if (errors.length) {
        throw new Error(errors.join('\n'));
      }
    },
  };
}

export async function waitForStats(page) {
  await page.waitForFunction(() => {
    const stats = document.querySelectorAll('aside dl dd');
    return (
      stats[0]?.textContent === window.snow.steps.toLocaleString() &&
      stats[1]?.textContent === window.snow.metrics.count.toLocaleString()
    );
  });
}
