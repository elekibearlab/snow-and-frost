import source from './Display.wgsl?raw';
import postSource from './Post.wgsl?raw';
import { storageBuffer } from './Device';
import type { Simulation } from './Simulation';
import { drawLandscape } from './WinterView';
export class Renderer {
  private readonly context: GPUCanvasContext;
  private readonly uniform: GPUBuffer;
  readonly sprites: GPUBuffer;
  private target: GPUTexture | null = null;
  private post: GPURenderPipeline;
  private sampler: GPUSampler;
  /** The night view, drawn once per canvas size (see drawLandscape) */
  private landscape: GPUTexture | null = null;
  private readonly layout: GPUBindGroupLayout;
  private readonly pipelines: Record<string, GPURenderPipeline> = {};
  constructor(
    readonly device: GPUDevice,
    readonly canvas: HTMLCanvasElement,
  ) {
    this.context = canvas.getContext('webgpu')!;
    const format = navigator.gpu.getPreferredCanvasFormat();
    this.context.configure({ device, format, alphaMode: 'opaque' });
    this.uniform = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.sprites = storageBuffer(device, 5 * 401 * 401 * 16);
    this.layout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' },
        },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ],
    });
    const postModule = device.createShaderModule({ code: postSource });
    this.post = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: postModule, entryPoint: 'vertex' },
      fragment: { module: postModule, entryPoint: 'fragment', targets: [{ format }] },
    });
    this.sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
    const module = device.createShaderModule({ code: source });
    for (const name of ['crystal', 'frost', 'landscape', 'snow', 'frame']) {
      this.pipelines[name] = device.createRenderPipeline({
        layout: device.createPipelineLayout({ bindGroupLayouts: [this.layout] }),
        vertex: { module, entryPoint: name === 'snow' ? 'snowVertex' : 'fullscreen' },
        fragment: {
          module,
          entryPoint: `${name}Fragment`,
          targets: [
            {
              format,
              blend: {
                color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
                alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
              },
            },
          ],
        },
        primitive: { topology: 'triangle-list' },
      });
    }
  }
  draw(simulation: Simulation) {
    const field = simulation.screen === 'crystal' ? simulation.crystal : simulation.frost!;
    this.device.queue.writeBuffer(
      this.uniform,
      0,
      new Float32Array([
        this.canvas.width,
        this.canvas.height,
        field.width,
        field.height,
        simulation.frame / 30,
        simulation.crystal.parameters.rho,
        Number(simulation.screen === 'crystal' ? simulation.vaporView : simulation.temperatureView),
        Number(simulation.enlarged),
        simulation.screen === 'crystal' ? 0 : simulation.screen === 'frost' ? 1 : 2,
        Number(simulation.layers.landscape),
        Number(simulation.layers.snow),
        Number(simulation.layers.frost),
        simulation.framingRadius,
        0,
        0,
        0,
      ]),
    );
    const group = this.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: { buffer: this.uniform } },
        { binding: 1, resource: { buffer: field.buffer } },
        { binding: 2, resource: { buffer: this.sprites } },
        {
          binding: 3,
          resource: this.landscapeTexture(simulation.screen === 'winter').createView(),
        },
        { binding: 4, resource: this.sampler },
      ],
    });
    const encoder = this.device.createCommandEncoder();
    if (
      !this.target ||
      this.target.width !== this.canvas.width ||
      this.target.height !== this.canvas.height
    ) {
      this.target?.destroy();
      this.target = this.device.createTexture({
        size: [this.canvas.width, this.canvas.height],
        format: navigator.gpu.getPreferredCanvasFormat(),
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.target.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    pass.setBindGroup(0, group);
    for (const name of simulation.screen === 'winter'
      ? ['landscape', 'snow', 'frost', 'frame']
      : [simulation.screen]) {
      pass.setPipeline(this.pipelines[name]);
      pass.draw(name === 'snow' ? 6 : 3, name === 'snow' ? 130 : 1);
    }
    pass.end();
    const finish = encoder.beginRenderPass({
      colorAttachments: [
        { view: this.context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' },
      ],
    });
    finish.setPipeline(this.post);
    finish.setBindGroup(
      0,
      this.device.createBindGroup({
        layout: this.post.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.target.createView() },
          { binding: 1, resource: this.sampler },
        ],
      }),
    );
    finish.draw(3);
    finish.end();
    this.device.queue.submit([encoder.finish()]);
  }
  /**
   * Returns the night view as a texture. Other screens get a 1×1 texture, since the bind group needs one
   *
   * @param winter Whether the winter screen is shown
   */
  private landscapeTexture(winter: boolean) {
    const width = winter ? this.canvas.width : 1;
    const height = winter ? this.canvas.height : 1;
    if (this.landscape && this.landscape.width === width && this.landscape.height === height) {
      return this.landscape;
    }
    this.landscape?.destroy();
    this.landscape = this.device.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    if (winter) {
      const canvas = new OffscreenCanvas(width, height);
      drawLandscape(canvas.getContext('2d') as unknown as CanvasRenderingContext2D, width, height);
      this.device.queue.copyExternalImageToTexture(
        { source: canvas },
        { texture: this.landscape },
        [width, height],
      );
    }
    return this.landscape;
  }
  dispose() {
    this.landscape?.destroy();
    this.target?.destroy();
    this.uniform.destroy();
    this.sprites.destroy();
    this.context.unconfigure();
  }
}
