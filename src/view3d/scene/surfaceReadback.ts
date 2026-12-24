import type { Crystal3Gpu } from './crystal3Gpu';
import { storageBuffer } from '../../shared/gpu/device';
import source from './surfacePack.wgsl?raw';

/** Reads the 3D crystal back as one density per cell for the surface worker */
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
        module: device.createShaderModule({ code: source }),
        entryPoint: 'pack',
        constants: { layerCells: size * size },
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
