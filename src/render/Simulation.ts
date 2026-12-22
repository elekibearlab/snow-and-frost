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
import type { CrystalSprite, WinterLayers } from './WinterView';
export type Screen = 'crystal' | 'frost' | 'winter';
export class Simulation {
  crystal!: CrystalGpu;
  frost: FrostGpu | null = null;
  device!: GPUDevice;
  renderer!: Renderer;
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
    this.renderer = new Renderer(this.device, this.canvas);
    this.metrics = new Metrics(this.device);
    this.crystal = new CrystalGpu(this.device, 401, { ...crystalPresets[0].parameters });
    if (this.screen !== 'crystal') {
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
        for (const [column, row, mass] of sprite.cells) {
          const scale = 170 / sprite.radius;
          const horizontal = (column + row / 2) * scale + 200,
            vertical = row * 0.8660254 * scale + 200;
          const radius = Math.max(0.7, scale * 0.6);
          for (
            let y = Math.max(0, Math.floor(vertical - radius));
            y <= Math.min(400, vertical + radius);
            y++
          ) {
            for (
              let x = Math.max(0, Math.floor(horizontal - radius));
              x <= Math.min(400, horizontal + radius);
              x++
            ) {
              const distance = Math.hypot(x - horizontal, y - vertical);
              const weight = Math.max(0, Math.min(1, (radius - distance) * 2));
              const index = (number * 401 * 401 + y * 401 + x) * 4;
              if (weight > packed[index]) {
                packed[index] = weight;
                packed[index + 2] = mass;
              }
            }
          }
        }
      });
      this.device.queue.writeBuffer(this.renderer.sprites, 0, packed);
    }
  }
  setMode(mode: FrostMode) {
    this.mode = mode;
    this.speed = mode === 'window' ? 2 : 20;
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
    const preset = crystalPresets.find((item) => item.id === id)!;
    this.crystal.dispose();
    this.crystal = new CrystalGpu(this.device, 401, { ...preset.parameters });
    this.framingRadius = (
      { fern: 160, stellar: 160, plate: 92, sectored: 120, needles: 160 } as Record<string, number>
    )[id];
    this.frame = 0;
  }
  reset() {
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
    if (this.screen === 'crystal') {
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
    this.crystal?.dispose();
    this.frost?.dispose();
    this.metrics?.dispose();
    this.renderer?.dispose();
    this.device?.destroy();
  }
}
