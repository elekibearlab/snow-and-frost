/**
 * Kobayashi's phase-field model of dendritic growth (Physica D 63, 1993), used for frost.
 * Each cell holds the ice fraction p (0 water, 1 ice), the temperature T and a crystal axis.
 * frost.wgsl runs the same step on the GPU.
 */
import { sampleNoise } from './crystal';

export type FrostParameters = {
  /** Relaxation time of p */
  tau: number;
  /** Interface width */
  epsilon: number;
  /** Strength of the anisotropy */
  delta: number;
  /** Number of preferred growth directions */
  symmetry: number;
  /** How strongly undercooling drives freezing ... */
  alpha: number;
  /** ... and how sharply */
  gamma: number;
  /** Equilibrium temperature */
  equilibrium: number;
  /** Heat released per unit of new ice */
  latentHeat: number;
  /** Grid spacing */
  spacing: number;
  timestep: number;
  /** Amplitude of the noise at the interface */
  noise: number;
};

/** One crystal in the middle (Kobayashi's Fig. 3 values with six-fold anisotropy) */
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

/** A window-sized grid: finer cells and more noise, so many thin branches compete */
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

export type FrostMode = 'single' | 'window';

export type FrostState = {
  size: number;
  height: number;
  phase: Float32Array;
  temperature: Float32Array;
  orientation: Float32Array;
  steps: number;
};

/** A nucleus of ice: position, crystal axis and radius in cells */
type Seed = { x: number; y: number; angle: number; radius: number };

/** Tiles for the nearest-seed search */
const TILE = 32;

/** single: one nucleus in the middle. window: nuclei along the edges and on a few scratches */
function placeSeeds(mode: FrostMode, size: number, height: number, seed: number): Seed[] {
  if (mode === 'single') {
    return [{ x: size / 2, y: height / 2, angle: Math.PI / 6, radius: 5 }];
  }
  const seeds: Seed[] = [];
  // Edges in turn: left, right, top, bottom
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
  return seeds;
}

/**
 * The seeds that can be nearest to some point of each tile. The triangle inequality only
 * drops seeds that cannot win anywhere inside the tile, so the result stays exact while
 * a 4K grid does not scan every seed for every cell.
 */
function seedCandidates(seeds: Seed[], size: number, height: number) {
  const candidates: Seed[][] = [];
  for (let tileRow = 0; tileRow < Math.ceil(height / TILE); tileRow++) {
    for (let tileColumn = 0; tileColumn < Math.ceil(size / TILE); tileColumn++) {
      const x = tileColumn * TILE + TILE / 2;
      const y = tileRow * TILE + TILE / 2;
      let nearest = Infinity;
      for (const point of seeds) {
        nearest = Math.min(nearest, Math.hypot(x - point.x, y - point.y));
      }
      candidates.push(
        seeds.filter(
          (point) => Math.hypot(x - point.x, y - point.y) <= nearest + Math.SQRT2 * TILE,
        ),
      );
    }
  }
  return candidates;
}

/**
 * Starting temperature of the window: cold (0) at the rim, warm (above the equilibrium)
 * in the middle of the pane, so the frost grows in from the frame and stops.
 */
function windowTemperature(
  column: number,
  row: number,
  size: number,
  height: number,
  seed: number,
) {
  const horizontal = Math.min(column, size - 1 - column) / height;
  const vertical = Math.min(row, height - 1 - row) / height;
  const x = column / height;
  const y = row / height;
  // Smooth, seeded waves bend the cold band without perturbing the growth equations.
  const wave = (along: number, edge: number) =>
    0.065 * Math.sin(along * 8 + sampleNoise(edge, seed) * 6.28) +
    0.03 * Math.sin(along * 19 + sampleNoise(edge + 4, seed) * 6.28);
  const horizontalDistance = horizontal - wave(y, column < size / 2 ? 0 : 1);
  const verticalDistance = vertical - wave(x, row < height / 2 ? 2 : 3);
  // A soft minimum of the two distances, so two cold rims meet smoothly at each corner
  const distance =
    -0.055 * Math.log(Math.exp(-horizontalDistance / 0.055) + Math.exp(-verticalDistance / 0.055));
  const ramp = Math.max(0, Math.min(1, (distance - 0.16) / 0.22));
  return 1.15 * ramp * ramp * (3 - 2 * ramp) - 0.025 * Math.exp(-(horizontal + vertical) / 0.1);
}

/**
 * Initial state: each cell takes the crystal axis of its nearest seed, and the ice fraction
 * falls off smoothly (tanh) around the seed's radius.
 */
export function createFrost(size: number, mode: FrostMode, seed = 19, height = size): FrostState {
  const phase = new Float32Array(size * height);
  const temperature = new Float32Array(size * height);
  const orientation = new Float32Array(size * height);
  const seeds = placeSeeds(mode, size, height, seed);
  const candidates = seedCandidates(seeds, size, height);
  const tileColumns = Math.ceil(size / TILE);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < size; column++) {
      let nearest = Infinity;
      let nearestSeed = seeds[0];
      const tile = Math.floor(row / TILE) * tileColumns + Math.floor(column / TILE);
      for (const point of candidates[tile]) {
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
        temperature[index] = windowTemperature(column, row, size, height, seed);
      }
    }
  }
  return { size, height, phase, temperature, orientation, steps: 0 };
}

/** Indices of the four neighbors. Outside the grid reads the edge cell (zero flux) */
function neighborsOf(state: FrostState, column: number, row: number) {
  const { size, height } = state;
  return {
    left: row * size + Math.max(0, column - 1),
    right: row * size + Math.min(size - 1, column + 1),
    down: Math.max(0, row - 1) * size + column,
    up: Math.min(height - 1, row + 1) * size + column,
  };
}

/** ε for an interface whose normal points at `angle`; it peaks along the crystal axes */
function anisotropicEpsilon(parameters: FrostParameters, angle: number, axis: number) {
  return (
    parameters.epsilon * (1 + parameters.delta * Math.cos(parameters.symmetry * (angle - axis)))
  );
}

/** The anisotropic flux ε²∇p plus the term that turns the interface towards the axes */
export function frostFlux(state: FrostState, parameters: FrostParameters) {
  const { size, height, phase, orientation } = state;
  const horizontal = new Float32Array(phase.length);
  const vertical = new Float32Array(phase.length);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < size; column++) {
      const index = row * size + column;
      const { left, right, down, up } = neighborsOf(state, column, row);
      const gradientX = (phase[right] - phase[left]) / (2 * parameters.spacing);
      const gradientY = (phase[up] - phase[down]) / (2 * parameters.spacing);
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

/** One step of p and T. Returns a new state */
export function stepFrost(state: FrostState, parameters: FrostParameters): FrostState {
  const { size, height, phase, temperature, orientation, steps } = state;
  const { spacing, timestep } = parameters;
  const nextPhase = new Float32Array(phase.length);
  const nextTemperature = new Float32Array(phase.length);
  const flux = frostFlux(state, parameters);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < size; column++) {
      const index = row * size + column;
      const { left, right, down, up } = neighborsOf(state, column, row);
      const gradientX = (phase[right] - phase[left]) / (2 * spacing);
      const gradientY = (phase[up] - phase[down]) / (2 * spacing);
      const epsilon = anisotropicEpsilon(
        parameters,
        Math.atan2(gradientY, gradientX),
        orientation[index],
      );

      // The central-difference divergence of the flux couples only cells two apart, which
      // leaves checkerboards alone. Swap its ε²∇p part for the nearest-neighbor Laplacian.
      const isotropic =
        (epsilon *
          epsilon *
          (phase[left] + phase[right] + phase[down] + phase[up] - 4 * phase[index])) /
        spacing ** 2;
      const derivativeX = (flux.horizontal[right] - flux.horizontal[left]) / (2 * spacing);
      const derivativeY = (flux.vertical[up] - flux.vertical[down]) / (2 * spacing);
      const twoLeft = row * size + Math.max(0, column - 2);
      const twoRight = row * size + Math.min(size - 1, column + 2);
      const twoDown = Math.max(0, row - 2) * size + column;
      const twoUp = Math.min(height - 1, row + 2) * size + column;
      const centralIsotropic =
        (epsilon *
          epsilon *
          (phase[twoRight] -
            2 * phase[index] +
            phase[twoLeft] +
            (phase[twoUp] - 2 * phase[index] + phase[twoDown]))) /
        (4 * spacing ** 2);

      // The colder the cell is below equilibrium, the more the reaction favors ice.
      // p(1 − p) is zero in pure ice and water, so only the interface moves.
      const driving =
        (parameters.alpha / Math.PI) *
        Math.atan(parameters.gamma * (parameters.equilibrium - temperature[index]));
      const value = phase[index];
      const reaction =
        value * (1 - value) * (value - 0.5 + driving) +
        parameters.noise * value * (1 - value) * (sampleNoise(index, steps) - 0.5);
      const change =
        (timestep / parameters.tau) *
        (isotropic + derivativeX + derivativeY - centralIsotropic + reaction);
      nextPhase[index] = Math.min(1, Math.max(0, value + change));

      // Heat diffuses, and new ice releases latent heat.
      const laplacian =
        (temperature[left] +
          temperature[right] +
          temperature[down] +
          temperature[up] -
          4 * temperature[index]) /
        spacing ** 2;
      nextTemperature[index] =
        temperature[index] +
        timestep * laplacian +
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
