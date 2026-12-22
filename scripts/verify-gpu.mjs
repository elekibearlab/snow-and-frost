import { writeFile, mkdir } from 'node:fs/promises';
import { launchBrowser, openScene } from './browser.mjs';
const browser = await launchBrowser();
try {
  const { page, check } = await openScene(browser, 'frost');
  const report = await page.evaluate(async () => {
    const { createFrost, stepFrost, frostParameters, windowFrostParameters } =
      await import('/src/core/Frost.ts');
    const { FrostGpu } = await import('/src/render/FrostGpu.ts');
    const cases = [];
    for (const mode of ['single', 'window']) {
      const parameters = {
        ...(mode === 'single' ? frostParameters : windowFrostParameters),
        noise: 0.08,
      };
      const initial = createFrost(96, mode, 19, 64);
      let cpu = initial;
      const gpu = new FrostGpu(96, mode, parameters, initial, 64);
      for (let step = 0; step < 120; step++) {
        cpu = stepFrost(cpu, parameters);
      }
      gpu.step(120);
      const actual = gpu.read();
      gpu.dispose();
      let phaseMax = 0,
        temperatureMax = 0,
        phaseMean = 0;
      for (let index = 0; index < cpu.phase.length; index++) {
        phaseMax = Math.max(phaseMax, Math.abs(cpu.phase[index] - actual.phase[index]));
        temperatureMax = Math.max(
          temperatureMax,
          Math.abs(cpu.temperature[index] - actual.temperature[index]),
        );
        phaseMean += Math.abs(cpu.phase[index] - actual.phase[index]) / cpu.phase.length;
      }
      if (!Number.isFinite(phaseMax) || phaseMax > 0.015 || temperatureMax > 0.02) {
        throw new Error(JSON.stringify({ mode, phaseMax, temperatureMax }));
      }
      cases.push({ mode, steps: 120, phaseMax, phaseMean, temperatureMax });
    }
    const gl = window.snow.frost.canvas.getContext('webgl2');
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    const start = performance.now();
    window.snow.frost.step(60);
    gl.finish();
    const elapsed = performance.now() - start;
    return {
      cases,
      benchmark: { size: 512, steps: 60, milliseconds: elapsed },
      renderer: extension
        ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER),
    };
  });
  check();
  await mkdir('docs', { recursive: true });
  await writeFile('docs/gpu-validation.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
