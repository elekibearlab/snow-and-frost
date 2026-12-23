import { readBuffer, storageBuffer } from './device';
/** Reduction reads only two integers back; the simulation stays on the device. */
export class Metrics {
  readonly result: GPUBuffer;
  private readonly pipeline: GPUComputePipeline;
  count = 0;
  radius = 0;
  private pending = false;
  constructor(readonly device: GPUDevice) {
    this.result = storageBuffer(device, 16);
    this.pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: {
        module: device.createShaderModule({
          code: `
      @group(0) @binding(0) var<storage,read> field:array<vec4f>;
      @group(0) @binding(1) var<storage,read_write> result:array<atomic<u32>>;
      @compute @workgroup_size(256) fn main(@builtin(global_invocation_id) id:vec3u){
        if(id.x>=arrayLength(&field)){return;}if(field[id.x].x>.5){atomicAdd(&result[0],1u);let size=u32(sqrt(f32(arrayLength(&field))));let q=i32(id.x%size)-i32(size/2u);let r=i32(id.x/size)-i32(size/2u);atomicMax(&result[1],u32(max(max(abs(q),abs(r)),abs(q+r))));}
      }`,
        }),
        entryPoint: 'main',
      },
    });
  }
  async update(buffer: GPUBuffer) {
    if (this.pending) {
      return;
    }
    this.pending = true;
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.clearBuffer(this.result);
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(
        0,
        this.device.createBindGroup({
          layout: this.pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer } },
            { binding: 1, resource: { buffer: this.result } },
          ],
        }),
      );
      pass.dispatchWorkgroups(Math.ceil(buffer.size / 16 / 256));
      pass.end();
      this.device.queue.submit([encoder.finish()]);
      const result = await readBuffer(this.device, this.result);
      const integers = new Uint32Array(result.buffer);
      this.count = integers[0];
      this.radius = integers[1];
    } finally {
      this.pending = false;
    }
  }
  dispose() {
    this.result.destroy();
  }
}
