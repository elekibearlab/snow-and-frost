import { Metrics } from '../../shared/gpu/metrics';
import { FieldRenderer } from '../../shared/gpu/fieldRenderer';
import { crystalPresets } from '../../data/presets';
import { CrystalGpu } from '../../shared/crystal/crystalGpu';
import { crystalPalettes, crystalPaletteShader } from '../../shared/palette';
import shader from './crystal.wgsl?raw';

/** Radius (in cells) each preset grows to, so a finished crystal fills the view */
const framingRadius: Record<string, number> = {
  fern: 160,
  stellar: 160,
  plate: 92,
  sectored: 120,
  needles: 160,
};

const GRID_SIZE = 401;
const MAX_RADIUS = 160;

export class CrystalScene {
  readonly screen = 'crystal';
  readonly metrics: Metrics;
  readonly renderer: FieldRenderer;
  crystal: CrystalGpu;
  preset: (typeof crystalPresets)[number];
  speed = 24;
  playing = true;
  fps = 0;
  vaporView = true;
  palette: string = crystalPalettes[0].id;
  enlarged = false;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly device: GPUDevice,
    id: string,
  ) {
    this.preset = crystalPresets.find((preset) => preset.id === id) ?? crystalPresets[0];
    this.crystal = new CrystalGpu(device, GRID_SIZE, { ...this.preset.parameters });
    this.metrics = new Metrics(device);
    this.renderer = new FieldRenderer(
      device,
      canvas,
      crystalPaletteShader + shader,
      [{ name: 'crystal' }],
      [
        {
          layout: {
            binding: 2,
            visibility: GPUShaderStage.FRAGMENT,
            buffer: { type: 'read-only-storage' },
          },
          resource: { buffer: this.crystal.growthBuffer },
        },
      ],
    );
  }

  get steps() {
    return this.crystal.steps;
  }

  setPreset(id: string) {
    this.preset = crystalPresets.find((preset) => preset.id === id) ?? crystalPresets[0];
    this.replaceField(this.preset.parameters);
  }

  reset() {
    this.replaceField(this.crystal.parameters);
  }

  private replaceField(parameters: CrystalGpu['parameters']) {
    this.crystal.dispose();
    this.crystal = new CrystalGpu(this.device, GRID_SIZE, { ...parameters });
    this.renderer.replaceBinding(2, { buffer: this.crystal.growthBuffer });
    this.metrics.count = 0;
  }

  advance(steps = this.speed) {
    // Stop before the arms reach the vapor reservoir at the edge of the grid
    if (this.crystal.radius < MAX_RADIUS) {
      this.crystal.step(steps);
    }
  }

  draw() {
    this.renderer.draw(this.crystal, {
      time: this.crystal.steps,
      rho: this.crystal.parameters.rho,
      fieldView: this.vaporView,
      enlarged: this.enlarged,
      framing: framingRadius[this.preset.id],
      crystalPalette: crystalPalettes.findIndex(({ id }) => id === this.palette),
    });
  }

  async sampleStats() {
    const field = this.crystal;
    await this.metrics.update(field.buffer);
    if (field === this.crystal) {
      field.radius = this.metrics.radius;
    }
  }

  dispose() {
    this.crystal.dispose();
    this.metrics.dispose();
    this.renderer.dispose();
  }
}
