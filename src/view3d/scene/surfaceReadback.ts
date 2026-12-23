import type { Crystal3Gpu } from './crystal3Gpu';
import { storageBuffer } from '../../shared/gpu/device';

export class SurfaceReadback {
  private readonly packed: GPUBuffer;
  private readonly staging: GPUBuffer;
  private readonly pipeline: GPUComputePipeline;
  private readonly groups = new WeakMap<GPUBuffer, GPUBindGroup>();

  constructor(
    private readonly device: GPUDevice,
    private readonly size: number,
    private readonly depth: number,
  ) {
    const bytes = size * size * depth * Float32Array.BYTES_PER_ELEMENT;
    this.packed = storageBuffer(device, bytes);
    this.staging = device.createBuffer({
      size: bytes,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    this.pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: {
        module: device.createShaderModule({
          code: `
@group(0) @binding(0) var<storage, read> state: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> density: array<f32>;
@compute @workgroup_size(64) fn pack(@builtin(global_invocation_id) id: vec3u) {
  let area = ${size * size}u;
  if (id.x >= area) { return; }
  let index = id.y * area + id.x;
  let cell = state[index];
  density[index] = select(0.0, 0.8 + 0.2 * min(1.0, cell.y), cell.x > 0.5);
}
`,
        }),
        entryPoint: 'pack',
      },
    });
  }

  async read(field: Crystal3Gpu) {
    const buffer = field.buffer;
    let group = this.groups.get(buffer);
    if (!group) {
      group = this.device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer } },
          { binding: 1, resource: { buffer: this.packed } },
        ],
      });
      this.groups.set(buffer, group);
    }
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil((this.size * this.size) / 64), this.depth);
    pass.end();
    encoder.copyBufferToBuffer(this.packed, 0, this.staging, 0, this.packed.size);
    this.device.queue.submit([encoder.finish()]);
    await this.staging.mapAsync(GPUMapMode.READ);
    try {
      return new Float32Array(this.staging.getMappedRange().slice(0));
    } finally {
      this.staging.unmap();
    }
  }

  dispose() {
    this.packed.destroy();
    this.staging.destroy();
  }
}
