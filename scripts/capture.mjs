import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { dirname } from 'node:path';
import { launchBrowser, openScene } from './browser.mjs';

const argumentsList = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argumentsList.indexOf(name);
  return index >= 0 ? argumentsList[index + 1] : fallback;
};
const screen = option('--screen', 'winter');
if (!['crystal', 'crystal3', 'frost', 'winter'].includes(screen)) {
  throw new Error('Unknown screen');
}
const preset = option('--preset', screen === 'crystal3' ? 'dendrite' : 'fern');
const mode = option('--mode', screen === 'winter' ? 'window' : 'single');
const seconds = Number(option('--seconds', '10')),
  steps = Number(option('--steps', screen === 'crystal' ? '24' : mode === 'window' ? '90' : '20')),
  warmup = Number(option('--warmup', '0'));
const name =
  screen === 'crystal3'
    ? 'crystal3d'
    : screen === 'frost' && mode === 'window'
      ? 'frost-window'
      : screen;
const output = option('--out', `docs/videos/${name}.mp4`);
if (
  !Number.isFinite(seconds) ||
  seconds <= 0 ||
  !Number.isInteger(steps) ||
  steps < 0 ||
  !Number.isInteger(warmup) ||
  warmup < 0
) {
  throw new Error('Use positive seconds, positive integer steps, and nonnegative integer warmup');
}
await mkdir(dirname(output), { recursive: true });
await mkdir('docs/images/validation', { recursive: true });
const browser = await launchBrowser();
let encoder;
try {
  const { page, check } = await openScene(browser, screen, {
    mode,
  });
  if (screen === 'crystal3') {
    await page.evaluate((id) => window.snow.setPreset(id), preset);
  }
  for (let done = 0; done < warmup; done += 100) {
    await page.evaluate((count) => window.captureFrame(count), Math.min(100, warmup - done));
  }
  encoder = spawn(
    process.env.FFMPEG_PATH ?? 'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-framerate',
      '30',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      output,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  encoder.on('error', (error) => {
    throw error;
  });
  for (let frame = 0; frame < Math.round(seconds * 30); frame++) {
    await page.evaluate(
      async ({ frame, steps }) => {
        if (frame === 0) {
          window.snow.draw();
        } else {
          await window.captureFrame(steps);
        }
      },
      { frame, steps },
    );
    const image = await page.screenshot({ type: 'png' });
    if ([0, Math.round(seconds * 15) - 1, Math.round(seconds * 30) - 1].includes(frame)) {
      await writeFile(
        `docs/images/validation/film-${name}-${String(frame).padStart(3, '0')}.png`,
        image,
      );
    }
    if (!encoder.stdin.write(image)) {
      await once(encoder.stdin, 'drain');
    }
    if (frame % 60 === 0) {
      console.log(`${screen}: ${frame}/${Math.round(seconds * 30)}`);
    }
    check();
  }
  encoder.stdin.end();
  const [code] = await once(encoder, 'exit');
  if (code !== 0) {
    throw new Error(`ffmpeg exited ${code}`);
  }
  await writeFile(
    output.replace(/\.mp4$/i, '.settings.json'),
    JSON.stringify(
      {
        screen,
        seconds,
        stepsPerFrame: steps,
        warmup,
        width: 1920,
        height: 1080,
        fps: 30,
        mode,
        preset,
      },
      null,
      2,
    ),
  );
  console.log(output);
} finally {
  if (encoder && encoder.exitCode === null) {
    encoder.stdin.destroy();
    encoder.kill();
  }
  await browser.close();
}
