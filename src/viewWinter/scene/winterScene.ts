import { FieldRenderer } from '../../shared/gpu/fieldRenderer';
import { FrostSimulation } from '../../shared/frost/frostSimulation';
import { storageBuffer } from '../../shared/gpu/device';
import frostShader from '../../shared/frost/frostDisplay.wgsl?raw';
import winterShader from './winter.wgsl?raw';
import { drawLandscape } from './landscape';
import { loadSprites } from './snowSprites';

export class WinterScene extends FrostSimulation {
  readonly screen = 'winter';
  readonly layers = { landscape: true, snow: true, frost: true };
  private renderer?: FieldRenderer;
  private landscape?: GPUTexture;
  private sprites?: GPUBuffer;

  constructor(canvas: HTMLCanvasElement, device: GPUDevice) {
    super(canvas, device, 'window');
  }

  async init() {
    const packed = await loadSprites();
    this.sprites = storageBuffer(this.device, packed.byteLength);
    this.device.queue.writeBuffer(this.sprites, 0, packed);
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
          resource: { buffer: this.sprites },
        },
        {
          layout: { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
          resource: this.landscape!.createView(),
        },
        {
          layout: { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
          resource: this.device.createSampler({ minFilter: 'linear', magFilter: 'linear' }),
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
      [this.frame / 30, 0, 0, 0, 2, Number(landscape), Number(snow), Number(frost), 0],
      [true, snow, frost, frost],
    );
  }

  dispose() {
    this.renderer?.dispose();
    this.landscape?.destroy();
    this.sprites?.destroy();
    super.dispose();
  }
}
