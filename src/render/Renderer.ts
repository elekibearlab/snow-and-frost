import source from './Display.wgsl?raw';
import { storageBuffer } from './Device';
import type { Simulation } from './Simulation';
export class Renderer {
  private readonly context: GPUCanvasContext;
  private readonly uniform: GPUBuffer;
  readonly sprites: GPUBuffer;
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
      ],
    });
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
        0,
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
      ],
    });
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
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
    this.device.queue.submit([encoder.finish()]);
  }
  dispose() {
    this.uniform.destroy();
    this.sprites.destroy();
    this.context.unconfigure();
  }
}
