import { sampleNoise } from './crystal';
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
  height: number;
  phase: Float32Array;
  temperature: Float32Array;
  orientation: Float32Array;
  steps: number;
};

export function createFrost(size: number, mode: FrostMode, seed = 19, height = size): FrostState {
  const phase = new Float32Array(size * height);
  const temperature = new Float32Array(size * height);
  const orientation = new Float32Array(size * height);
  const seeds: { x: number; y: number; angle: number; radius: number }[] = [];
  if (mode === 'single') {
    seeds.push({ x: size / 2, y: height / 2, angle: Math.PI / 6, radius: 5 });
  } else {
    for (let index = 0; index < Math.max(64, 4 * Math.round((16 * height) / 1080)); index++) {
      const position = sampleNoise(index, seed);
      const edge = index % 4;
      seeds.push({
        x: edge === 0 ? 2 : edge === 1 ? size - 3 : position * size,
        y: edge === 2 ? 2 : edge === 3 ? height - 3 : position * height,
        angle: sampleNoise(index + 100, seed) * Math.PI * 2,
        radius: 1.8,
      });
    }
    // Curved scratches stay near the cold rim; the clear center has no nucleation sites.
    for (let index = 0; index < 6; index++) {
      const edge = index % 4;
      const position = 0.06 + 0.88 * sampleNoise(index + 200, seed);
      const angle = sampleNoise(index + 400, seed) * Math.PI * 2;
      const length = height * (0.045 + 0.055 * sampleNoise(index + 500, seed));
      for (let offset = 0; offset <= 80; offset++) {
        const along = (offset / 80 - 0.5) * length;
        const inward = height * (0.025 + 0.018 * Math.sin((offset / 80) * Math.PI));
        seeds.push({
          x: edge === 0 ? inward : edge === 1 ? size - inward : position * size + along,
          y: edge === 2 ? inward : edge === 3 ? height - inward : position * height + along,
          angle,
          radius: 0.8,
        });
      }
    }
  }
  // Triangle inequality excludes only seeds that cannot win anywhere inside a tile.
  // This retains the exact nearest seed while avoiding a full seed scan for every 4K pixel.
  const tileColumns = Math.ceil(size / 32);
  const candidates: (typeof seeds)[] = [];
  for (let tileRow = 0; tileRow < Math.ceil(height / 32); tileRow++) {
    for (let tileColumn = 0; tileColumn < tileColumns; tileColumn++) {
      const x = tileColumn * 32 + 16,
        y = tileRow * 32 + 16;
      let nearest = Infinity;
      for (const point of seeds) {
        nearest = Math.min(nearest, Math.hypot(x - point.x, y - point.y));
      }
      candidates.push(
        seeds.filter((point) => Math.hypot(x - point.x, y - point.y) <= nearest + Math.SQRT2 * 32),
      );
    }
  }
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < size; column++) {
      let nearest = Infinity;
      let nearestSeed = seeds[0];
      for (const point of candidates[
        Math.floor(row / 32) * tileColumns + Math.floor(column / 32)
      ]) {
        const distance = (column - point.x) ** 2 + (row - point.y) ** 2;
        if (distance < nearest) {
          nearest = distance;
          nearestSeed = point;
        }
      }
      const index = row * size + column;
      phase[index] = 0.5 * (1 - Math.tanh((Math.sqrt(nearest) - nearestSeed.radius) / 1.2));
      orientation[index] = nearestSeed.angle;
      if (mode === 'window') {
        const horizontal = Math.min(column, size - 1 - column) / height;
        const vertical = Math.min(row, height - 1 - row) / height;
        // The warm pane center suppresses growth, while two cold rims meet at each corner.
        const x = column / height,
          y = row / height;
        // Smooth, seeded waves bend the cold band without perturbing the growth equations.
        const wave = (along: number, edge: number) =>
          0.065 * Math.sin(along * 8 + sampleNoise(edge, seed) * 6.28) +
          0.03 * Math.sin(along * 19 + sampleNoise(edge + 4, seed) * 6.28);
        const horizontalDistance = horizontal - wave(y, column < size / 2 ? 0 : 1);
        const verticalDistance = vertical - wave(x, row < height / 2 ? 2 : 3);
        const distance =
          -0.055 *
          Math.log(Math.exp(-horizontalDistance / 0.055) + Math.exp(-verticalDistance / 0.055));
        const ramp = Math.max(0, Math.min(1, (distance - 0.16) / 0.22));
        temperature[index] =
          1.15 * ramp * ramp * (3 - 2 * ramp) - 0.025 * Math.exp(-(horizontal + vertical) / 0.1);
      }
    }
  }
  return { size, height, phase, temperature, orientation, steps: 0 };
}

export const windowFrostParameters: FrostParameters = {
  ...frostParameters,
  epsilon: 0.003,
  spacing: 0.009,
  timestep: 0.000009,
  tau: 0.000027,
  delta: 0.05,
  symmetry: 6,
  noise: 0.12,
  latentHeat: 1.8,
};

export function frostFlux(state: FrostState, parameters: FrostParameters) {
  const { size, height, phase, orientation } = state;
  const horizontal = new Float32Array(phase.length),
    vertical = new Float32Array(phase.length);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < size; column++) {
      const index = row * size + column;
      const gradientX =
        (phase[row * size + Math.min(size - 1, column + 1)] -
          phase[row * size + Math.max(0, column - 1)]) /
        (2 * parameters.spacing);
      const gradientY =
        (phase[Math.min(height - 1, row + 1) * size + column] -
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
  const { size, height, phase, temperature, orientation, steps } = state;
  const nextPhase = new Float32Array(phase.length),
    nextTemperature = new Float32Array(phase.length);
  const flux = frostFlux(state, parameters);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < size; column++) {
      const index = row * size + column;
      const left = row * size + Math.max(0, column - 1),
        right = row * size + Math.min(size - 1, column + 1);
      const down = Math.max(0, row - 1) * size + column,
        up = Math.min(height - 1, row + 1) * size + column;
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
            (phase[Math.min(height - 1, row + 2) * size + column] -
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
  return {
    size,
    height,
    phase: nextPhase,
    temperature: nextTemperature,
    orientation,
    steps: steps + 1,
  };
}
