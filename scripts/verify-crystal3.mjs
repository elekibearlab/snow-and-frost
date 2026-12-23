import { launchBrowser, openScene } from './browser.mjs';
import { writeFile } from 'node:fs/promises';
const browser = await launchBrowser();
try {
  const { page, check } = await openScene(browser, 'crystal');
  const report = await page.evaluate(async () => {
    const { createCrystal3, stepCrystal3 } = await import('/src/core/crystal3.ts');
    const { Crystal3Gpu } = await import('/src/view3d/scene/crystal3Gpu.ts');
    const { crystal3Presets } = await import('/src/data/presets3d.ts');
    const device = window.snow.device;
    const cases = [];
    for (const preset of crystal3Presets) {
      const p = { ...preset.parameters, drift: 0.005 };
      let cpu = createCrystal3(21, 15, p);
      const gpu = new Crystal3Gpu(device, 21, 15, p);
      for (let step = 0; step < 100; step++) {
        cpu = stepCrystal3(cpu, 21, 15, p);
      }
      gpu.step(100);
      const actual = await gpu.read();
      let massMax = 0,
        attachedMismatch = 0;
      for (let index = 0; index < actual.length; index++) {
        if (index % 4 === 0) {
          attachedMismatch += Number(actual[index] !== cpu[index]);
        } else {
          massMax = Math.max(massMax, Math.abs(actual[index] - cpu[index]));
        }
      }
      cases.push({ preset: preset.id, steps: 100, attachedMismatch, massMax });
      if (attachedMismatch || massMax > 0.002) {
        throw new Error(JSON.stringify(cases.at(-1)));
      }
      gpu.dispose();
    }
    const gpu = new Crystal3Gpu(device, 201, 101, crystal3Presets[1].parameters);
    gpu.step(2);
    await device.queue.onSubmittedWorkDone();
    const start = performance.now();
    gpu.step(60);
    await device.queue.onSubmittedWorkDone();
    const stepsPerSecond = 60000 / (performance.now() - start);
    gpu.dispose();
    return { cases, benchmark: { size: '201x201x101', stepsPerSecond } };
  });
  check();
  await writeFile('docs/validation/crystal3-gpu-validation.json', JSON.stringify(report, null, 2));
  console.log(report);
} finally {
  await browser.close();
}
