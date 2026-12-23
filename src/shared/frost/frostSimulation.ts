import { frostParameters, windowFrostParameters, type FrostMode } from '../../core/frost';
import { Metrics } from '../gpu/metrics';
import { FrostGpu } from './frostGpu';

export abstract class FrostSimulation {
  abstract readonly screen: 'frost' | 'winter';
  frost: FrostGpu;
  readonly metrics: Metrics;
  playing = true;
  fps = 0;
  frame = 0;
  speed: number;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly device: GPUDevice,
    public mode: FrostMode,
  ) {
    this.speed = mode === 'window' ? 8 : 20;
    this.frost = this.createField();
    this.metrics = new Metrics(device);
  }

  get steps() {
    return this.frost.steps;
  }

  get parameters() {
    return this.frost.parameters;
  }

  private createField(
    parameters = this.mode === 'window' ? windowFrostParameters : frostParameters,
  ) {
    const width = this.mode === 'window' ? 4320 : 512;
    const height = this.mode === 'window' ? 2430 : 512;
    return new FrostGpu(this.device, width, this.mode, { ...parameters }, undefined, height);
  }

  setMode(mode: FrostMode) {
    this.mode = mode;
    this.speed = mode === 'window' ? 8 : 20;
    this.replaceField();
  }

  reset() {
    this.replaceField(this.parameters);
  }

  private replaceField(parameters?: FrostGpu['parameters']) {
    this.frost.dispose();
    this.frost = this.createField(parameters);
    this.metrics.count = 0;
    this.frame = 0;
  }

  advance(steps = this.speed) {
    this.frost.step(steps);
    this.frame++;
  }

  sampleStats() {
    return this.metrics.update(this.frost.buffer);
  }

  dispose() {
    this.frost.dispose();
    this.metrics.dispose();
  }
}
