import { FieldRenderer } from '../../shared/gpu/fieldRenderer';
import { FrostSimulation } from '../../shared/frost/frostSimulation';
import frostShader from '../../shared/frost/frostDisplay.wgsl?raw';
import winterShader from './winter.wgsl?raw';
import { drawLandscape } from './landscape';
import { FallingCrystals } from './fallingCrystals';

export class WinterScene extends FrostSimulation {
  readonly screen = 'winter';
  readonly layers = { landscape: true, snow: true, frost: true };
  private renderer?: FieldRenderer;
  private landscape?: GPUTexture;
  private crystals?: FallingCrystals;

  constructor(canvas: HTMLCanvasElement, device: GPUDevice) {
    super(canvas, device, 'window');
  }

  async init() {
    this.crystals = new FallingCrystals(this.device);
    await this.crystals.grow();
    this.updateLandscape(1, 1);
    this.renderer = new FieldRenderer(
      this.device,
      this.canvas,
      frostShader + winterShader,
      [
        { name: 'landscape' },
        { name: 'snow', instances: 92 },
        { name: 'frost' },
        { name: 'frame' },
      ],
      [
        {
          layout: {
            binding: 2,
            visibility: GPUShaderStage.FRAGMENT,
            buffer: { type: 'read-only-storage' },
          },
          resource: { buffer: this.crystals.cells },
        },
        {
          layout: { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
          resource: this.landscape!.createView(),
        },
        {
          layout: { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
          resource: this.device.createSampler({ minFilter: 'linear', magFilter: 'linear' }),
        },
        {
          layout: {
            binding: 5,
            visibility: GPUShaderStage.FRAGMENT,
            buffer: { type: 'read-only-storage' },
          },
          resource: { buffer: this.crystals.radii },
        },
      ],
    );
  }

  private updateLandscape(width: number, height: number) {
    this.landscape?.destroy();
    this.landscape = this.device.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const image = new OffscreenCanvas(width, height);
    drawLandscape(image.getContext('2d')!, width, height);
    this.device.queue.copyExternalImageToTexture({ source: image }, { texture: this.landscape }, [
      width,
      height,
    ]);
    this.renderer?.replaceBinding(3, this.landscape.createView());
  }

  draw() {
    const { width, height } = this.canvas;
    if (this.landscape?.width !== width || this.landscape.height !== height) {
      this.updateLandscape(width, height);
    }
    const { landscape, snow, frost } = this.layers;
    this.renderer!.draw(
      this.frost,
      { time: this.frame / 30, screen: 'winter', landscape, snow, frost },
      [true, snow, frost, frost],
    );
  }

  dispose() {
    this.renderer?.dispose();
    this.landscape?.destroy();
    this.crystals?.dispose();
    super.dispose();
  }
}
