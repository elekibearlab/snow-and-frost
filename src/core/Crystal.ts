export type CrystalParameters = {
  rho: number;
  beta: number;
  alpha: number;
  theta: number;
  kappa: number;
  mu: number;
  gamma: number;
  sigma: number;
};

export class Crystal {
  readonly attached: Uint8Array;
  readonly boundaryMass: Float64Array;
  readonly iceMass: Float64Array;
  vapor: Float64Array;
  private nextVapor: Float64Array;
  private readonly neighbors: number[];
  private readonly boundary: Int32Array;
  private readonly neighborCounts: Uint8Array;
  steps = 0;
  radius = 0;
  constructor(
    readonly size: number,
    public parameters: CrystalParameters,
  ) {
    if (size < 7 || size % 2 === 0) {
      throw new Error('Use an odd grid size >= 7');
    }
    this.attached = new Uint8Array(size * size);
    this.boundaryMass = new Float64Array(size * size);
    this.iceMass = new Float64Array(size * size);
    this.vapor = new Float64Array(size * size).fill(parameters.rho);
    this.nextVapor = this.vapor.slice();
    this.boundary = new Int32Array(size * size);
    this.neighborCounts = new Uint8Array(size * size);
    this.neighbors = [-1, 1, -size, size, 1 - size, size - 1];
    const center = Math.floor(size / 2) * (size + 1);
    this.attached[center] = 1;
    this.iceMass[center] = 1;
    this.vapor[center] = 0;
  }
  step(count = 1) {
    for (let iteration = 0; iteration < count; iteration++) {
      this.advance();
    }
  }
  private advance() {
    const { size, attached, vapor, nextVapor, boundaryMass, iceMass, parameters, neighbors } = this;
    const { rho, beta, alpha, theta, kappa, mu, gamma, sigma } = parameters;
    let boundaryLength = 0;
    for (let row = 1; row < size - 1; row++) {
      for (let column = 1; column < size - 1; column++) {
        const index = row * size + column;
        const center = Math.floor(size / 2);
        if (
          Math.max(
            Math.abs(column - center),
            Math.abs(row - center),
            Math.abs(column + row - 2 * center),
          ) >=
          center - 1
        ) {
          nextVapor[index] = rho;
          continue;
        }
        if (attached[index]) {
          nextVapor[index] = 0;
          continue;
        }
        let sum = vapor[index];
        let frozenNeighbors = 0;
        for (const offset of neighbors) {
          if (attached[index + offset]) {
            sum += vapor[index];
            frozenNeighbors++;
          } else {
            sum += vapor[index + offset];
          }
        }
        nextVapor[index] = sum / 7;
        if (frozenNeighbors > 0) {
          this.boundary[boundaryLength++] = index;
          this.neighborCounts[index] = frozenNeighbors;
        }
      }
    }
    // All boundary sites freeze before any attachment test reads their vapor.
    for (let position = 0; position < boundaryLength; position++) {
      const index = this.boundary[position];
      boundaryMass[index] += (1 - kappa) * nextVapor[index];
      iceMass[index] += kappa * nextVapor[index];
      nextVapor[index] = 0;
    }
    for (let position = 0; position < boundaryLength; position++) {
      const index = this.boundary[position];
      const frozenNeighbors = this.neighborCounts[index];
      let surroundingVapor = nextVapor[index];
      for (const offset of neighbors) {
        surroundingVapor += nextVapor[index + offset];
      }
      if (
        frozenNeighbors >= 4 ||
        (frozenNeighbors <= 2 && boundaryMass[index] >= beta) ||
        (frozenNeighbors === 3 &&
          (boundaryMass[index] >= 1 || (boundaryMass[index] >= alpha && surroundingVapor < theta)))
      ) {
        attached[index] = 1;
        iceMass[index] += boundaryMass[index];
        boundaryMass[index] = 0;
        const axialColumn = (index % size) - Math.floor(size / 2);
        const axialRow = Math.floor(index / size) - Math.floor(size / 2);
        this.radius = Math.max(
          this.radius,
          Math.abs(axialColumn),
          Math.abs(axialRow),
          Math.abs(axialColumn + axialRow),
        );
      }
    }
    // Permanently attached sites no longer melt, including this step's attachments.
    for (let position = 0; position < boundaryLength; position++) {
      const index = this.boundary[position];
      if (!attached[index]) {
        nextVapor[index] += mu * boundaryMass[index] + gamma * iceMass[index];
        boundaryMass[index] *= 1 - mu;
        iceMass[index] *= 1 - gamma;
      }
    }
    if (sigma > 0) {
      for (let index = 0; index < nextVapor.length; index++) {
        nextVapor[index] *= 1 + (sampleNoise(index, this.steps) < 0.5 ? -sigma : sigma);
      }
    }
    // A fixed reservoir is explicit, rather than a periodic rectangle that biases long arms.
    for (let index = 0; index < size; index++) {
      nextVapor[index] = rho;
      nextVapor[(size - 1) * size + index] = rho;
      nextVapor[index * size] = rho;
      nextVapor[index * size + size - 1] = rho;
    }
    this.vapor = nextVapor;
    this.nextVapor = vapor;
    this.steps++;
  }
}

/** Integer noise is reproducible in CPU and GLSL uint arithmetic. Not for cryptographic use. */
export function sampleNoise(index: number, step: number): number {
  let value = (index ^ Math.imul(step + 1, 747796405)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 2246822519) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 3266489917) >>> 0;
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}
