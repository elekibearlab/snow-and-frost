import { Crystal, type CrystalParameters } from '../../core/crystal';
import { Compute } from '../../shared/gpu/compute';
import source from '../../core/crystal.wgsl?raw';
export class CrystalGpu extends Compute {
  radius = 0;
  constructor(
    device: GPUDevice,
    readonly size: number,
    public parameters: CrystalParameters,
  ) {
    const initial = new Crystal(size, parameters);
    const data = new Float32Array(size * size * 4);
    for (let index = 0; index < size * size; index++) {
      data.set(
        [
          initial.attached[index],
          initial.boundaryMass[index],
          initial.iceMass[index],
          initial.vapor[index],
        ],
        index * 4,
      );
    }
    super(device, size, size, source, ['diffuse', 'freeze', 'attach', 'melt'], data, 8);
  }
  get growthBuffer() {
    return this.buffers[2];
  }

  step(count = 1) {
    this.run(count, Object.values(this.parameters), true);
  }
}
