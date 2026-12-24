import { crystal3Presets } from '../../data/presets3d';
import { Crystal3Gpu } from './crystal3Gpu';
import { Crystal3View } from './crystalView';

const GRID_SIZE = 201;
const LAYERS = 101;
/** Growth stops while the ice is still this many cells away from the reservoir */
const MARGIN = 15;
const VERTICAL_MARGIN = 10;

export class Crystal3Scene {
  readonly screen = 'crystal3';
  readonly renderer: Crystal3View;
  crystal3: Crystal3Gpu;
  preset: (typeof crystal3Presets)[number];
  speed = 6;
  playing = true;
  fps = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly device: GPUDevice,
    id: string,
  ) {
    this.preset = crystal3Presets.find((preset) => preset.id === id) ?? crystal3Presets[0];
    this.crystal3 = this.createField();
    this.renderer = new Crystal3View(device, canvas, this.crystal3.size, this.crystal3.depth);
    this.renderer.setField(this.crystal3);
  }

  get steps() {
    return this.crystal3.steps;
  }

  get metrics() {
    return this.renderer;
  }

  async init() {
    await this.renderer.init();
    await this.refreshSurface();
  }

  private createField() {
    return new Crystal3Gpu(this.device, GRID_SIZE, LAYERS, structuredClone(this.preset.parameters));
  }

  setPreset(id: string) {
    this.preset = crystal3Presets.find((preset) => preset.id === id) ?? crystal3Presets[0];
    this.crystal3.dispose();
    this.crystal3 = this.createField();
    this.renderer.setField(this.crystal3);
    void this.refreshSurface().catch(console.error);
  }

  reset() {
    this.setPreset(this.preset.id);
  }

  advance(steps = this.speed) {
    const { minimum, maximum } = this.renderer;
    const insideGrid =
      minimum[2] > VERTICAL_MARGIN &&
      maximum[2] < LAYERS - 1 - VERTICAL_MARGIN &&
      Math.max(maximum[0], maximum[1]) < GRID_SIZE - 1 - MARGIN &&
      Math.min(minimum[0], minimum[1]) > MARGIN;
    if (insideGrid) {
      this.crystal3.step(steps);
    }
    void this.renderer.update(this.crystal3).catch(console.error);
  }

  refreshSurface() {
    return this.renderer.update(this.crystal3, true);
  }

  draw() {
    this.renderer.draw();
  }

  dispose() {
    this.renderer.dispose();
    this.crystal3.dispose();
  }
}
