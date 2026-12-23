import {
  createFrost,
  type FrostMode,
  type FrostParameters,
  type FrostState,
} from '../../core/frost';
import { Compute } from '../gpu/compute';
import source from '../../core/frost.wgsl?raw';
export class FrostGpu extends Compute {
  constructor(
    device: GPUDevice,
    readonly size: number,
    mode: FrostMode,
    public parameters: FrostParameters,
    initial?: FrostState,
    height = size,
  ) {
    const state = initial ?? createFrost(size, mode, 19, height);
    const data = new Float32Array(size * height * 4);
    for (let index = 0; index < size * height; index++) {
      data.set(
        [state.phase[index], state.temperature[index], state.orientation[index], 1],
        index * 4,
      );
    }
    super(device, size, height, source, ['flux', 'evolve'], data, 8);
    this.steps = state.steps;
  }
  step(count = 1) {
    const p = this.parameters;
    this.run(
      count,
      [
        p.spacing,
        p.timestep,
        p.tau,
        p.epsilon,
        p.delta,
        p.symmetry,
        p.alpha,
        p.gamma,
        p.equilibrium,
        p.latentHeat,
        p.noise,
      ],
      false,
    );
  }
  async readState(): Promise<FrostState> {
    const data = await this.read();
    const phase = new Float32Array(this.size * this.height),
      temperature = phase.slice(),
      orientation = phase.slice();
    for (let index = 0; index < phase.length; index++) {
      phase[index] = data[index * 4];
      temperature[index] = data[index * 4 + 1];
      orientation[index] = data[index * 4 + 2];
    }
    return {
      size: this.size,
      height: this.height,
      phase,
      temperature,
      orientation,
      steps: this.steps,
    };
  }
}
