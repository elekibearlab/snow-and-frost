import { crystalPresets } from '../../data/presets';
import { CrystalGpu } from '../../shared/crystal/crystalGpu';
import { storageBuffer } from '../../shared/gpu/device';
import { Metrics } from '../../shared/gpu/metrics';

/** Cells per side of each grid; GRID_SIZE in winter.wgsl must match */
const GRID_SIZE = 401;
/** Growth stops here, before the arms reach the vapor reservoir at the edge */
const MAX_RADIUS = 160;
/** Steps between two checks of the radius */
const STEPS_PER_CHECK = 200;
const BYTES_PER_GRID = GRID_SIZE * GRID_SIZE * 4 * Float32Array.BYTES_PER_ELEMENT;

/**
 * The crystals falling past the window: the presets of the 2D screen, grown on the GPU
 * when the winter scene opens. winter.wgsl draws them straight from the grown cells.
 */
export class FallingCrystals {
  /** The grown grids, one after another in the order of crystalPresets */
  readonly cells: GPUBuffer;
  /** Radius (in cells) of each grown crystal */
  readonly radii: GPUBuffer;

  constructor(private readonly device: GPUDevice) {
    this.cells = storageBuffer(device, BYTES_PER_GRID * crystalPresets.length);
    this.radii = storageBuffer(device, Float32Array.BYTES_PER_ELEMENT * crystalPresets.length);
  }

  async grow() {
    const metrics = new Metrics(this.device);
    const radii = new Float32Array(crystalPresets.length);
    for (const [number, preset] of crystalPresets.entries()) {
      const crystal = new CrystalGpu(this.device, GRID_SIZE, { ...preset.parameters });
      metrics.radius = 0;
      while (crystal.steps < preset.steps && metrics.radius < MAX_RADIUS) {
        crystal.step(Math.min(STEPS_PER_CHECK, preset.steps - crystal.steps));
        await metrics.update(crystal.buffer);
      }
      radii[number] = metrics.radius;
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(
        crystal.buffer,
        0,
        this.cells,
        number * BYTES_PER_GRID,
        BYTES_PER_GRID,
      );
      this.device.queue.submit([encoder.finish()]);
      crystal.dispose();
    }
    this.device.queue.writeBuffer(this.radii, 0, radii);
    metrics.dispose();
  }

  dispose() {
    this.cells.destroy();
    this.radii.destroy();
  }
}
