import { writeFile } from 'node:fs/promises';
import { launchBrowser, openScene } from './browser.mjs';
const browser = await launchBrowser();
try {
  const { page, check } = await openScene(browser, 'crystal');
  const report = await page.evaluate(async () => {
    const { Crystal } = await import('/src/core/crystal.ts');
    const { CrystalGpu } = await import('/src/view2d/scene/crystalGpu.ts');
    const { FrostGpu } = await import('/src/shared/frost/frostGpu.ts');
    const { FrostGpu: LegacyFrost } = await import('/scripts/legacy/frostWebGL.ts');
    const { createFrost, stepFrost, frostParameters, windowFrostParameters } =
      await import('/src/core/frost.ts');
    const { crystalPresets } = await import('/src/data/presets.ts');
    const device = window.snow.device;
    const cases = [];
    for (const preset of crystalPresets) {
      const cpu = new Crystal(51, { ...preset.parameters });
      const gpu = new CrystalGpu(device, 51, { ...preset.parameters });
      cpu.step(120);
      gpu.step(120);
      const actual = await gpu.read();
      let massMax = 0,
        attachedMismatch = 0;
      for (let index = 0; index < 51 * 51; index++) {
        attachedMismatch += Number(cpu.attached[index] !== actual[index * 4]);
        massMax = Math.max(
          massMax,
          Math.abs(cpu.boundaryMass[index] - actual[index * 4 + 1]),
          Math.abs(cpu.iceMass[index] - actual[index * 4 + 2]),
          Math.abs(cpu.vapor[index] - actual[index * 4 + 3]),
        );
      }
      if (attachedMismatch || massMax > 0.002) {
        throw new Error(JSON.stringify({ preset: preset.id, attachedMismatch, massMax }));
      }
      cases.push({ model: 'crystal', preset: preset.id, steps: 120, attachedMismatch, massMax });
      gpu.dispose();
    }
    for (const mode of ['single', 'window']) {
      const parameters = {
        ...(mode === 'single' ? frostParameters : windowFrostParameters),
        noise: 0.08,
      };
      let cpu = createFrost(96, mode, 19, 64);
      const gpu = new FrostGpu(device, 96, mode, parameters, cpu, 64);
      for (let step = 0; step < 120; step++) {
        cpu = stepFrost(cpu, parameters);
      }
      gpu.step(120);
      const actual = await gpu.readState();
      let phaseMax = 0,
        temperatureMax = 0;
      for (let index = 0; index < cpu.phase.length; index++) {
        phaseMax = Math.max(phaseMax, Math.abs(cpu.phase[index] - actual.phase[index]));
        temperatureMax = Math.max(
          temperatureMax,
          Math.abs(cpu.temperature[index] - actual.temperature[index]),
        );
      }
      if (!Number.isFinite(phaseMax) || phaseMax > 0.015 || temperatureMax > 0.02) {
        throw new Error(JSON.stringify({ mode, phaseMax, temperatureMax }));
      }
      cases.push({ model: 'frost', mode, steps: 120, phaseMax, temperatureMax });
      gpu.dispose();
    }
    const benchmark = [];
    const cpu = new Crystal(401, { ...crystalPresets[0].parameters });
    let start = performance.now();
    cpu.step(120);
    benchmark.push({
      backend: 'CPU',
      model: 'crystal',
      size: '401x401',
      stepsPerSecond: 120000 / (performance.now() - start),
    });
    const legacy = new LegacyFrost(512, 'single', { ...frostParameters });
    start = performance.now();
    legacy.step(60);
    legacy.canvas.getContext('webgl2').finish();
    benchmark.push({
      backend: 'WebGL2',
      model: 'frost',
      size: '512x512',
      stepsPerSecond: 60000 / (performance.now() - start),
    });
    legacy.dispose();
    const legacyWindow = new LegacyFrost(
      4320,
      'window',
      { ...windowFrostParameters },
      undefined,
      2430,
    );
    start = performance.now();
    legacyWindow.step(30);
    legacyWindow.canvas.getContext('webgl2').finish();
    benchmark.push({
      backend: 'WebGL2',
      model: 'window',
      size: '4320x2430',
      stepsPerSecond: 30000 / (performance.now() - start),
    });
    legacyWindow.dispose();
    for (const mode of ['crystal', 'single', 'window']) {
      const gpu =
        mode === 'crystal'
          ? new CrystalGpu(device, 401, { ...crystalPresets[0].parameters })
          : new FrostGpu(
              device,
              mode === 'window' ? 4320 : 512,
              mode,
              mode === 'window' ? windowFrostParameters : frostParameters,
              undefined,
              mode === 'window' ? 2430 : 512,
            );
      gpu.step(4);
      await device.queue.onSubmittedWorkDone();
      start = performance.now();
      gpu.step(60);
      await device.queue.onSubmittedWorkDone();
      benchmark.push({
        backend: 'WebGPU',
        model: mode,
        size: `${gpu.width}x${gpu.height}`,
        stepsPerSecond: 60000 / (performance.now() - start),
      });
      gpu.dispose();
    }
    const info = (await navigator.gpu.requestAdapter()).info;
    return {
      adapter: {
        vendor: info.vendor,
        architecture: info.architecture,
        device: info.device,
        description: info.description,
      },
      cases,
      benchmark,
    };
  });
  check();
  await writeFile('docs/validation/webgpu-validation.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
