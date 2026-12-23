import {
  frostParameters,
  windowFrostParameters,
  type FrostMode,
  type FrostParameters,
} from '../core/Frost';
import { crystalPresets } from '../data/Presets';
import { CrystalGpu } from './CrystalGpu';
import { FrostGpu } from './FrostGpu';
import { requestDevice } from './Device';
import { Renderer } from './Renderer';
import { Metrics } from './Metrics';
import { Crystal3Gpu } from './Crystal3Gpu';
import { Crystal3View } from './Crystal3View';
import { crystal3Presets } from '../data/Presets3';
import type { CrystalSprite, WinterLayers } from './WinterView';
export type Screen = 'crystal' | 'crystal3' | 'frost' | 'winter';
export class Simulation {
  crystal!: CrystalGpu;
  frost: FrostGpu | null = null;
  device!: GPUDevice;
  renderer!: Renderer | Crystal3View;
  crystal3: Crystal3Gpu | null = null;
  selected3 = 'plate';
  metrics!: Metrics;
  mode: FrostMode = 'single';
  parameters: FrostParameters = { ...frostParameters };
  layers: WinterLayers = { landscape: true, snow: true, frost: true };
  speed = 24;
  vaporView = false;
  temperatureView = false;
  enlarged = false;
  playing = true;
  frame = 0;
  fps = 0;
  framingRadius = 160;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly screen: Screen,
  ) {}
  async loadSprites() {
    this.device = await requestDevice();
    this.renderer =
      this.screen === 'crystal3'
        ? new Crystal3View(this.device, this.canvas)
        : new Renderer(this.device, this.canvas);
    if (this.renderer instanceof Crystal3View) {
      await this.renderer.init();
      this.crystal3 = new Crystal3Gpu(this.device, 201, 101, { ...crystal3Presets[0].parameters });
      // Higher speeds drop below 50fps on an RTX 5070 (24 steps/frame ran at 16fps)
      this.speed = 6;
      await this.renderer.update(this.crystal3, true);
    }
    this.metrics = new Metrics(this.device);
    this.crystal = new CrystalGpu(this.device, 401, { ...crystalPresets[0].parameters });
    if (this.screen === 'frost' || this.screen === 'winter') {
      this.setMode(this.screen === 'winter' ? 'window' : 'single');
    }
    if (this.screen === 'winter') {
      const response = await fetch(`${import.meta.env.BASE_URL}crystals.json`);
      if (!response.ok) {
        throw new Error('Run npm run headless');
      }
      const data = (await response.json()) as CrystalSprite[];
      const packed = new Float32Array(5 * 401 * 401 * 4);
      data.forEach((sprite, number) => {
        const masses = new Float32Array(401 * 401);
        for (const [column, row, mass] of sprite.cells) {
          masses[(row + 200) * 401 + column + 200] = mass;
        }
        const sample = (q: number, r: number) => {
          if (q < 0 || r < 0 || q > 400 || r > 400) {
            return 0;
          }
          return masses[r * 401 + q];
        };
        for (let y = 0; y < 401; y++) {
          for (let x = 0; x < 401; x++) {
            const worldX = ((x - 200) * sprite.radius) / 170,
              worldY = ((y - 200) * sprite.radius) / 170;
            const axialRow = worldY / 0.8660254 + 200,
              axialColumn = worldX - worldY / 1.7320508 + 200;
            const q = Math.floor(axialColumn),
              r = Math.floor(axialRow),
              u = axialColumn - q,
              v = axialRow - r;
            const values = [sample(q, r), sample(q + 1, r), sample(q, r + 1), sample(q + 1, r + 1)];
            const weights = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
            let coverage = 0,
              mass = 0;
            values.forEach((value, index) => {
              coverage += Number(value > 0) * weights[index];
              mass += value * weights[index];
            });
            const index = (number * 401 * 401 + y * 401 + x) * 4;
            packed[index] = coverage;
            packed[index + 2] = mass;
          }
        }
      });
      this.device.queue.writeBuffer((this.renderer as Renderer).sprites, 0, packed);
    }
  }
  setMode(mode: FrostMode) {
    this.mode = mode;
    // The window grid is large: 16 steps/frame ran at 30fps, 8 keeps it near 60
    this.speed = mode === 'window' ? 8 : 20;
    this.parameters = { ...(mode === 'window' ? windowFrostParameters : frostParameters) };
    this.frost?.dispose();
    this.frost = new FrostGpu(
      this.device,
      mode === 'window' ? 4320 : 512,
      mode,
      this.parameters,
      undefined,
      mode === 'window' ? 2430 : 512,
    );
    this.frame = 0;
  }
  setPreset(id: string) {
    if (this.screen === 'crystal3') {
      const preset = crystal3Presets.find((item) => item.id === id) ?? crystal3Presets[0];
      this.selected3 = preset.id;
      this.crystal3?.dispose();
      this.crystal3 = new Crystal3Gpu(this.device, 201, 101, structuredClone(preset.parameters));
      void (this.renderer as Crystal3View).update(this.crystal3, true);
      this.frame = 0;
      return;
    }
    const preset = crystalPresets.find((item) => item.id === id)!;
    this.crystal.dispose();
    this.crystal = new CrystalGpu(this.device, 401, { ...preset.parameters });
    this.framingRadius = (
      { fern: 160, stellar: 160, plate: 92, sectored: 120, needles: 160 } as Record<string, number>
    )[id];
    this.frame = 0;
  }
  reset() {
    if (this.screen === 'crystal3') {
      this.setPreset(this.selected3);
      return;
    }
    const parameters = { ...this.crystal.parameters };
    this.crystal.dispose();
    this.crystal = new CrystalGpu(this.device, 401, parameters);
    if (this.frost) {
      this.frost.dispose();
      this.frost = new FrostGpu(
        this.device,
        this.mode === 'window' ? 4320 : 512,
        this.mode,
        this.parameters,
        undefined,
        this.mode === 'window' ? 2430 : 512,
      );
    }
    this.frame = 0;
    this.draw();
  }
  advance(steps = this.speed) {
    if (this.screen === 'crystal3') {
      const view = this.renderer as Crystal3View;
      if (
        view.minimum[2] > 10 &&
        view.maximum[2] < 90 &&
        Math.max(...view.maximum.slice(0, 2)) < 185 &&
        Math.min(...view.minimum.slice(0, 2)) > 15
      ) {
        this.crystal3!.step(steps);
      }
      void view.update(this.crystal3!);
    } else if (this.screen === 'crystal') {
      if (this.crystal.radius < 160) {
        this.crystal.step(steps);
      }
    } else {
      this.frost!.parameters = this.parameters;
      this.frost!.step(steps);
    }
    this.frame++;
  }
  draw() {
    this.renderer?.draw(this);
  }
  dispose() {
    this.crystal3?.dispose();
    this.crystal?.dispose();
    this.frost?.dispose();
    this.metrics?.dispose();
    this.renderer?.dispose();
    this.device?.destroy();
  }
}
