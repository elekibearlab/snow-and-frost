import { FieldRenderer } from '../../shared/gpu/fieldRenderer';
import { FrostSimulation } from '../../shared/frost/frostSimulation';
import shader from '../../shared/frost/frostDisplay.wgsl?raw';
import type { FrostMode } from '../../core/frost';

export class FrostScene extends FrostSimulation {
  readonly screen = 'frost';
  readonly renderer: FieldRenderer;
  temperatureView = false;

  constructor(canvas: HTMLCanvasElement, device: GPUDevice, mode: FrostMode) {
    super(canvas, device, mode);
    this.renderer = new FieldRenderer(device, canvas, shader, [{ name: 'frost' }]);
  }

  draw() {
    this.renderer.draw(this.frost, { screen: 'frost', fieldView: this.temperatureView });
  }

  dispose() {
    this.renderer.dispose();
    super.dispose();
  }
}
