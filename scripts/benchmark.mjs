import { writeFile } from 'node:fs/promises';
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const report = [];
try {
  for (const [screen, mode] of [
    ['crystal', 'single'],
    ['crystal3', 'single'],
    ['frost', 'single'],
    ['frost', 'window'],
    ['winter', 'window'],
  ]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    await page.evaluateOnNewDocument(() => {
      let bufferBytes = 0;
      let peakBufferBytes = 0;
      let bufferAllocations = 0;
      let workerMessages = 0;
      let workerBytes = 0;
      let workerMilliseconds = 0;
      const sizes = new WeakMap();
      const createBuffer = GPUDevice.prototype.createBuffer;
      GPUDevice.prototype.createBuffer = function (options) {
        const buffer = createBuffer.call(this, options);
        sizes.set(buffer, options.size);
        bufferBytes += options.size;
        bufferAllocations++;
        peakBufferBytes = Math.max(peakBufferBytes, bufferBytes);
        return buffer;
      };
      const destroy = GPUBuffer.prototype.destroy;
      GPUBuffer.prototype.destroy = function () {
        bufferBytes -= sizes.get(this) ?? 0;
        sizes.delete(this);
        destroy.call(this);
      };
      const postMessage = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message, transfer) {
        if (message.data instanceof Float32Array) {
          workerMessages++;
          workerBytes += message.data.byteLength;
          const start = performance.now();
          this.addEventListener(
            'message',
            () => {
              workerMilliseconds += performance.now() - start;
            },
            { once: true },
          );
        }
        postMessage.call(this, message, transfer);
      };
      window.getCosts = () => ({
        bufferBytes,
        peakBufferBytes,
        bufferAllocations,
        workerMessages,
        workerBytes,
        workerMilliseconds,
      });
    });
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.goto(
      `${process.env.ORIGIN ?? 'http://127.0.0.1:5199'}/?lang=en&manual=1&mode=${mode}#${screen}`,
      { waitUntil: 'networkidle0' },
    );
    await page.waitForFunction(() => window.ready, { timeout: 60000 });
    const measurement = await page.evaluate(async () => {
      const scene = window.snow;
      const field = scene.crystal3 ?? scene.frost ?? scene.crystal;
      scene.canvas.width = 1920;
      scene.canvas.height = 1080;
      for (let frame = 0; frame < 30; frame++) {
        scene.advance();
        scene.draw();
        await scene.device.queue.onSubmittedWorkDone();
      }
      const before = window.getCosts();
      const initialSteps = field.steps;
      const frames = 240;
      const start = performance.now();
      for (let frame = 0; frame < frames; frame++) {
        await new Promise(requestAnimationFrame);
        scene.advance();
        scene.draw();
        await scene.device.queue.onSubmittedWorkDone();
      }
      const seconds = (performance.now() - start) / 1000;
      const after = window.getCosts();
      const workerMessages = after.workerMessages - before.workerMessages;
      return {
        speed: scene.speed,
        fps: frames / seconds,
        stepsPerSecond: (field.steps - initialSteps) / seconds,
        liveBufferBytes: after.bufferBytes,
        peakBufferBytes: after.peakBufferBytes,
        bufferAllocations: after.bufferAllocations - before.bufferAllocations,
        workerMessages,
        workerBytes: after.workerBytes - before.workerBytes,
        workerMilliseconds: workerMessages
          ? (after.workerMilliseconds - before.workerMilliseconds) / workerMessages
          : null,
      };
    });
    if (errors.length) {
      throw new Error(errors.join('\n'));
    }
    report.push({ screen, mode, ...measurement });
    console.log(report.at(-1));
    await page.close();
  }
  await writeFile(process.argv[2], JSON.stringify(report, null, 2) + '\n');
} finally {
  await browser.close();
}
