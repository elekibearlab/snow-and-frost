import { storageBuffer, readBuffer } from './device';

/** Dynamic offsets keep each dispatch's parameters intact until the GPU consumes them. */
export class Compute {
  readonly buffers: GPUBuffer[];
  readonly uniform: GPUBuffer;
  private readonly pipelines: GPUComputePipeline[];
  private readonly groups: GPUBindGroup[];
  current = 0;
  steps = 0;
  constructor(
    readonly device: GPUDevice,
    readonly width: number,
    readonly height: number,
    source: string,
    entries: string[],
    data: Float32Array,
    scratchBytesPerCell: number,
  ) {
    this.buffers = [
      storageBuffer(device, data.byteLength),
      storageBuffer(device, data.byteLength),
      storageBuffer(device, width * height * scratchBytesPerCell),
    ];
    // The first dispatch writes every output and scratch cell before they are read.
    device.queue.writeBuffer(this.buffers[0], 0, data as Float32Array<ArrayBuffer>);
    this.uniform = device.createBuffer({
      size: 256 * 128,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const layout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 },
        },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      ],
    });
    const module = device.createShaderModule({ code: source });
    this.pipelines = entries.map((entryPoint) =>
      device.createComputePipeline({
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        compute: { module, entryPoint },
      }),
    );
    this.groups = [0, 1].map((current) =>
      device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: { buffer: this.uniform, size: 128 } },
          { binding: 1, resource: { buffer: this.buffers[current] } },
          { binding: 2, resource: { buffer: this.buffers[1 - current] } },
          { binding: 3, resource: { buffer: this.buffers[2] } },
        ],
      }),
    );
  }
  run(count: number, parameters: number[], swapEachPass: boolean) {
    for (let start = 0; start < count; start += 128) {
      const batch = Math.min(128, count - start);
      const values = new Float32Array(64 * batch);
      for (let iteration = 0; iteration < batch; iteration++) {
        values.set(
          [this.width, this.height, this.steps + iteration, ...parameters],
          iteration * 64,
        );
      }
      this.device.queue.writeBuffer(this.uniform, 0, values);
      const encoder = this.device.createCommandEncoder();
      for (let iteration = 0; iteration < batch; iteration++) {
        for (let stage = 0; stage < this.pipelines.length; stage++) {
          const pass = encoder.beginComputePass();
          pass.setPipeline(this.pipelines[stage]);
          pass.setBindGroup(0, this.groups[this.current], [iteration * 256]);
          pass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
          pass.end();
          if (swapEachPass) {
            this.current = 1 - this.current;
          }
        }
        if (!swapEachPass) {
          this.current = 1 - this.current;
        }
      }
      this.device.queue.submit([encoder.finish()]);
      this.steps += batch;
    }
  }
  get buffer() {
    return this.buffers[this.current];
  }
  read() {
    return readBuffer(this.device, this.buffer);
  }
  dispose() {
    for (const buffer of [...this.buffers, this.uniform]) {
      buffer.destroy();
    }
  }
}
