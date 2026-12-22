import { Crystal } from '../core/Crystal';
import {
  frostParameters,
  windowFrostParameters,
  type FrostMode,
  type FrostParameters,
} from '../core/Frost';
import { crystalPresets } from '../data/Presets';
import { FrostGpu } from './FrostGpu';
import { drawCrystal } from './CrystalView';
import { createSprites, drawWinter, type CrystalSprite, type WinterLayers } from './WinterView';

export type Screen = 'crystal' | 'frost' | 'winter';
export class Simulation {
  crystal = new Crystal(401, { ...crystalPresets[0].parameters });
  frost: FrostGpu | null = null;
  mode: FrostMode = 'single';
  parameters: FrostParameters = { ...frostParameters };
  sprites: HTMLCanvasElement[] = [];
  layers: WinterLayers = { landscape: true, snow: true, frost: true };
  speed = 40;
  vaporView = false;
  temperatureView = false;
  enlarged = false;
  playing = true;
  frame = 0;
  private readonly context: CanvasRenderingContext2D;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly screen: Screen,
  ) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas2D required');
    }
    this.context = context;
    if (screen !== 'crystal') {
      this.setMode(screen === 'winter' ? 'window' : 'single');
    }
  }
  async loadSprites() {
    if (this.screen === 'winter') {
      const response = await fetch(`${import.meta.env.BASE_URL}crystals.json`);
      if (!response.ok) {
        throw new Error('Run npm run headless to generate crystal sprites');
      }
      this.sprites = createSprites((await response.json()) as CrystalSprite[]);
    }
  }
  setMode(mode: FrostMode) {
    this.mode = mode;
    this.speed = mode === 'window' ? 60 : 20;
    this.parameters = { ...(mode === 'window' ? windowFrostParameters : frostParameters) };
    this.frost?.dispose();
    this.frost = this.createFrostGpu();
    this.frame = 0;
  }
  private createFrostGpu() {
    return new FrostGpu(
      this.mode === 'window' ? 4320 : 512,
      this.mode,
      this.parameters,
      undefined,
      this.mode === 'window' ? 2430 : 512,
    );
  }
  reset() {
    this.crystal = new Crystal(401, { ...this.crystal.parameters });
    if (this.frost) {
      this.frost.dispose();
      this.frost = this.createFrostGpu();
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
    const { width, height } = this.canvas;
    if (this.screen === 'crystal') {
      drawCrystal(this.context, this.crystal, width, height, this.vaporView, this.enlarged);
    } else if (this.screen === 'frost') {
      this.context.fillStyle = '#050e20';
      this.context.fillRect(0, 0, width, height);
      const image = this.frost!.render(this.temperatureView);
      const scale = Math.min(width / image.width, height / image.height);
      this.context.drawImage(
        image,
        (width - image.width * scale) / 2,
        (height - image.height * scale) / 2,
        image.width * scale,
        image.height * scale,
      );
    } else {
      drawWinter(
        this.context,
        width,
        height,
        this.frame / 30,
        this.sprites,
        this.frost!.render(false, true),
        this.layers,
      );
    }
  }
  dispose() {
    this.frost?.dispose();
  }
}
