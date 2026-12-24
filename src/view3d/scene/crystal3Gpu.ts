import { createCrystal3, type Crystal3Parameters } from '../../core/crystal3';
import { Compute } from '../../shared/gpu/compute';
import source from '../../core/crystal3.wgsl?raw';
/** The 3D crystal on the GPU: hexagonal layers stacked along z, one layer per dispatch row */
export class Crystal3Gpu extends Compute {
  constructor(
    device: GPUDevice,
    readonly size: number,
    readonly depth: number,
    public parameters: Crystal3Parameters,
  ) {
    super(
      device,
      size * size,
      depth,
      source,
      ['diffusePlanar', 'diffuseVertical', 'drift', 'freeze', 'attach', 'melt'],
      createCrystal3(size, depth, parameters),
      8,
    );
  }
  step(count = 1) {
    const p = this.parameters;
    // Packed as described at `Params` in crystal3.wgsl
    this.run(count, [p.rho, p.drift, ...p.beta, ...p.kappa, ...p.mu], true);
  }
}
