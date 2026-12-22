import { sampleNoise } from './Crystal';
export type FrostParameters = {
  tau: number;
  epsilon: number;
  delta: number;
  symmetry: number;
  alpha: number;
  gamma: number;
  equilibrium: number;
  latentHeat: number;
  spacing: number;
  timestep: number;
  noise: number;
};
export const frostParameters: FrostParameters = {
  tau: 0.0003,
  epsilon: 0.01,
  delta: 0.05,
  symmetry: 6,
  alpha: 0.9,
  gamma: 10,
  equilibrium: 1,
  latentHeat: 1.8,
  spacing: 0.03,
  timestep: 0.0001,
  noise: 0.01,
};
export type FrostMode = 'single' | 'window';
export type FrostState = {
  size: number;
  phase: Float32Array;
  temperature: Float32Array;
  orientation: Float32Array;
  steps: number;
};

export function createFrost(size: number, mode: FrostMode, seed = 19): FrostState {
  const phase = new Float32Array(size * size);
  const temperature = new Float32Array(size * size);
  const orientation = new Float32Array(size * size);
  const seeds: { x: number; y: number; angle: number; radius: number }[] = [];
  if (mode === 'single') {
    seeds.push({ x: size / 2, y: size / 2, angle: Math.PI / 6, radius: 5 });
  } else {
    for (let index = 0; index < 64; index++) {
      const position = 0.03 + sampleNoise(index, seed) * 0.94;
      const edge = index % 4;
      seeds.push({
        x: edge === 0 ? 3 : edge === 1 ? size - 4 : position * size,
        y: edge === 2 ? 3 : edge === 3 ? size - 4 : position * size,
        angle: sampleNoise(index + 100, seed) * Math.PI * 2,
        radius: 2.5,
      });
    }
    // Short scratches nucleate a few interior grains without frosting the entire pane at once.
    for (let index = 0; index < 7; index++) {
      const x = (0.1 + 0.8 * sampleNoise(index + 200, seed)) * size;
      const y = (0.12 + 0.76 * sampleNoise(index + 300, seed)) * size;
      const angle = sampleNoise(index + 400, seed) * Math.PI;
      for (let offset = -3; offset <= 3; offset++) {
        seeds.push({
          x: x + offset * Math.cos(angle),
          y: y + offset * Math.sin(angle),
          angle,
          radius: 1.5,
        });
      }
    }
  }
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      let nearest = Infinity;
      let nearestSeed = seeds[0];
      for (const point of seeds) {
        const distance = Math.hypot(column - point.x, row - point.y) - point.radius;
        if (distance < nearest) {
          nearest = distance;
          nearestSeed = point;
        }
      }
      const index = row * size + column;
      phase[index] = 0.5 * (1 - Math.tanh(nearest / 1.2));
      orientation[index] = nearestSeed.angle;
    }
  }
  return { size, phase, temperature, orientation, steps: 0 };
}

export function frostFlux(state: FrostState, parameters: FrostParameters) {
  const { size, phase, orientation } = state;
  const horizontal = new Float32Array(phase.length),
    vertical = new Float32Array(phase.length);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const index = row * size + column;
      const gradientX =
        (phase[row * size + Math.min(size - 1, column + 1)] -
          phase[row * size + Math.max(0, column - 1)]) /
        (2 * parameters.spacing);
      const gradientY =
        (phase[Math.min(size - 1, row + 1) * size + column] -
          phase[Math.max(0, row - 1) * size + column]) /
        (2 * parameters.spacing);
      const angle = Math.atan2(gradientY, gradientX);
      const argument = parameters.symmetry * (angle - orientation[index]);
      const epsilon = parameters.epsilon * (1 + parameters.delta * Math.cos(argument));
      const derivative =
        -parameters.epsilon * parameters.delta * parameters.symmetry * Math.sin(argument);
      horizontal[index] = epsilon * epsilon * gradientX - epsilon * derivative * gradientY;
      vertical[index] = epsilon * epsilon * gradientY + epsilon * derivative * gradientX;
    }
  }
  return { horizontal, vertical };
}

export function stepFrost(state: FrostState, parameters: FrostParameters): FrostState {
  const { size, phase, temperature, orientation, steps } = state;
  const nextPhase = new Float32Array(phase.length),
    nextTemperature = new Float32Array(phase.length);
  const flux = frostFlux(state, parameters);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const index = row * size + column;
      const left = row * size + Math.max(0, column - 1),
        right = row * size + Math.min(size - 1, column + 1);
      const down = Math.max(0, row - 1) * size + column,
        up = Math.min(size - 1, row + 1) * size + column;
      const gradientX = (phase[right] - phase[left]) / (2 * parameters.spacing);
      const gradientY = (phase[up] - phase[down]) / (2 * parameters.spacing);
      const angle = Math.atan2(gradientY, gradientX);
      const epsilon =
        parameters.epsilon *
        (1 + parameters.delta * Math.cos(parameters.symmetry * (angle - orientation[index])));
      // Use nearest-neighbor Laplacian for the isotropic part; central flux alone decouples checkerboard sublattices.
      const isotropic =
        (epsilon *
          epsilon *
          (phase[left] + phase[right] + phase[down] + phase[up] - 4 * phase[index])) /
        parameters.spacing ** 2;
      const derivativeX =
        (flux.horizontal[right] - flux.horizontal[left]) / (2 * parameters.spacing);
      const derivativeY = (flux.vertical[up] - flux.vertical[down]) / (2 * parameters.spacing);
      const centralIsotropic =
        (epsilon *
          epsilon *
          (phase[row * size + Math.min(size - 1, column + 2)] -
            2 * phase[index] +
            phase[row * size + Math.max(0, column - 2)] +
            (phase[Math.min(size - 1, row + 2) * size + column] -
              2 * phase[index] +
              phase[Math.max(0, row - 2) * size + column]))) /
        (4 * parameters.spacing ** 2);
      const driving =
        (parameters.alpha / Math.PI) *
        Math.atan(parameters.gamma * (parameters.equilibrium - temperature[index]));
      const value = phase[index];
      const reaction =
        value * (1 - value) * (value - 0.5 + driving) +
        parameters.noise * value * (1 - value) * (sampleNoise(index, steps) - 0.5);
      const change =
        (parameters.timestep / parameters.tau) *
        (isotropic + derivativeX + derivativeY - centralIsotropic + reaction);
      nextPhase[index] = Math.min(1, Math.max(0, value + change));
      const laplacian =
        (temperature[left] +
          temperature[right] +
          temperature[down] +
          temperature[up] -
          4 * temperature[index]) /
        parameters.spacing ** 2;
      nextTemperature[index] =
        temperature[index] +
        parameters.timestep * laplacian +
        parameters.latentHeat * (nextPhase[index] - value);
    }
  }
  return { size, phase: nextPhase, temperature: nextTemperature, orientation, steps: steps + 1 };
}
