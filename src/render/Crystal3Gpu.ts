import { createCrystal3, type Crystal3Parameters } from '../core/Crystal3';
import { Compute } from './Compute';
import source from './Crystal3.wgsl?raw';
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
      ['planar', 'vertical', 'drift', 'freeze', 'attach', 'melt'],
      createCrystal3(size, depth, parameters),
    );
  }
  step(count = 1) {
    const p = this.parameters;
    this.run(count, [p.rho, p.drift, ...p.beta, ...p.kappa, ...p.mu], true);
  }
}
