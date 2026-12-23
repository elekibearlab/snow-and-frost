import fieldSource from './field.wgsl?raw';
import postSource from './post.wgsl?raw';
import { paletteShader } from '../palette';

type Layer = { name: string; instances?: number };
type ExtraBinding = { layout: GPUBindGroupLayoutEntry; resource: GPUBindingResource };

export class FieldRenderer {
  private readonly context: GPUCanvasContext;
  private readonly format = navigator.gpu.getPreferredCanvasFormat();
  private readonly uniform: GPUBuffer;
  private readonly sampler: GPUSampler;
  private readonly layout: GPUBindGroupLayout;
  private readonly pipelines: GPURenderPipeline[];
  private readonly post: GPURenderPipeline;
  private groups = new WeakMap<GPUBuffer, GPUBindGroup>();
  private target?: GPUTexture;
  private targetView?: GPUTextureView;
  private postGroup?: GPUBindGroup;

  constructor(
    readonly device: GPUDevice,
    readonly canvas: HTMLCanvasElement,
    source: string,
    private readonly layers: Layer[],
    private readonly extras: ExtraBinding[] = [],
  ) {
    this.context = canvas.getContext('webgpu')!;
    this.context.configure({ device, format: this.format, alphaMode: 'opaque' });
    this.uniform = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
    this.layout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' },
        },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
        ...extras.map(({ layout }) => layout),
      ],
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [this.layout] });
    const module = device.createShaderModule({ code: fieldSource + paletteShader + source });
    this.pipelines = layers.map(({ name, instances }) =>
      device.createRenderPipeline({
        layout,
        vertex: { module, entryPoint: instances ? 'snowVertex' : 'fullscreen' },
        fragment: {
          module,
          entryPoint: `${name}Fragment`,
          targets: [
            {
              format: this.format,
              blend: {
                color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
                alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
              },
            },
          ],
        },
      }),
    );
    const postModule = device.createShaderModule({ code: postSource });
    this.post = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: postModule, entryPoint: 'vertex' },
      fragment: { module: postModule, entryPoint: 'fragment', targets: [{ format: this.format }] },
    });
  }

  replaceBinding(binding: number, resource: GPUBindingResource) {
    this.extras.find(({ layout }) => layout.binding === binding)!.resource = resource;
    this.groups = new WeakMap();
  }

  draw(
    field: { buffer: GPUBuffer; width: number; height: number },
    options: number[],
    visible?: boolean[],
  ) {
    const { width, height } = this.canvas;
    this.device.queue.writeBuffer(
      this.uniform,
      0,
      new Float32Array([width, height, field.width, field.height, ...options]),
    );
    let group = this.groups.get(field.buffer);
    if (!group) {
      group = this.device.createBindGroup({
        layout: this.layout,
        entries: [
          { binding: 0, resource: { buffer: this.uniform } },
          { binding: 1, resource: { buffer: field.buffer } },
          ...this.extras.map(({ layout, resource }) => ({ binding: layout.binding, resource })),
        ],
      });
      this.groups.set(field.buffer, group);
    }
    if (this.target?.width !== width || this.target.height !== height) {
      this.target?.destroy();
      this.target = this.device.createTexture({
        size: [width, height],
        format: this.format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
      this.targetView = this.target.createView();
      this.postGroup = this.device.createBindGroup({
        layout: this.post.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.targetView },
          { binding: 1, resource: this.sampler },
        ],
      });
    }
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.targetView!,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    pass.setBindGroup(0, group);
    for (const [index, { instances }] of this.layers.entries()) {
      if (visible?.[index] === false) {
        continue;
      }
      pass.setPipeline(this.pipelines[index]);
      pass.draw(instances ? 6 : 3, instances ?? 1);
    }
    pass.end();
    const finish = encoder.beginRenderPass({
      colorAttachments: [
        { view: this.context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' },
      ],
    });
    finish.setPipeline(this.post);
    finish.setBindGroup(0, this.postGroup!);
    finish.draw(3);
    finish.end();
    this.device.queue.submit([encoder.finish()]);
  }

  dispose() {
    this.target?.destroy();
    this.uniform.destroy();
    this.context.unconfigure();
  }
}
