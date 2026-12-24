/**
 * Gravner–Griffeath snow crystal on a hexagonal grid (Physica D 237, 2008).
 * Each cell holds four values; one step runs diffuse → freeze → attach → melt.
 * crystal.wgsl runs the same stages on the GPU.
 */
export type CrystalParameters = {
  /** Vapor density in the reservoir around the grid */
  rho: number;
  /** Boundary mass needed to attach with 1–2 attached neighbors (tips) */
  beta: number;
  /** Boundary mass needed with 3 neighbors (concave spots) ... */
  alpha: number;
  /** ... while the vapor around the cell is below theta */
  theta: number;
  /** Share of the arriving vapor that freezes directly into ice */
  kappa: number;
  /** Share of the boundary layer that melts back into vapor */
  mu: number;
  /** Share of the ice that melts back into vapor */
  gamma: number;
  /** Amplitude of the noise on the vapor */
  sigma: number;
};

/**
 * The grid is stored in axial (q, r) coordinates, row by row, so the six neighbors of
 * a cell are at fixed index offsets.
 */
export class Crystal {
  /** 1 once the cell belongs to the crystal */
  readonly attached: Uint8Array;
  /** Quasi-liquid layer b: mass waiting to freeze on */
  readonly boundaryMass: Float64Array;
  /** Crystal mass c */
  readonly iceMass: Float64Array;
  /** Diffusive mass d */
  vapor: Float64Array;
  private nextVapor: Float64Array;
  private readonly neighbors: number[];
  /** Free cells next to the crystal in this step, and their attached-neighbor counts */
  private readonly boundary: Int32Array;
  private boundaryLength = 0;
  private readonly neighborCounts: Uint8Array;
  private readonly center: number;
  steps = 0;
  /** Farthest attached cell from the center, in hexagonal distance */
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
    // (±1, 0), (0, ±1), (+1, −1), (−1, +1) in axial coordinates
    this.neighbors = [-1, 1, -size, size, 1 - size, size - 1];
    this.center = Math.floor(size / 2);
    const seed = this.center * (size + 1);
    this.attached[seed] = 1;
    this.iceMass[seed] = 1;
    this.vapor[seed] = 0;
  }

  step(count = 1) {
    for (let iteration = 0; iteration < count; iteration++) {
      this.diffuse();
      this.freeze();
      this.attach();
      this.melt();
      this.addNoise();
      this.refillSquareBorder();
      [this.vapor, this.nextVapor] = [this.nextVapor, this.vapor];
      this.steps++;
    }
  }

  /** Hexagonal distance of a cell from the center */
  private distance(index: number) {
    const q = (index % this.size) - this.center;
    const r = Math.floor(index / this.size) - this.center;
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
  }

  /**
   * 1. Diffusion: a free cell takes the average vapor of itself and its six neighbors.
   * An attached neighbor counts as this cell's own vapor, so no vapor flows into the ice.
   * Free cells that touch the crystal are collected as the boundary for the next stages.
   */
  private diffuse() {
    const { size, attached, vapor, nextVapor, neighbors } = this;
    this.boundaryLength = 0;
    for (let row = 1; row < size - 1; row++) {
      for (let column = 1; column < size - 1; column++) {
        const index = row * size + column;
        // A hexagonal reservoir feeds all six arms alike
        if (this.distance(index) >= this.center - 1) {
          nextVapor[index] = this.parameters.rho;
          continue;
        }
        if (attached[index]) {
          nextVapor[index] = 0;
          continue;
        }
        let sum = vapor[index];
        let attachedNeighbors = 0;
        for (const offset of neighbors) {
          if (attached[index + offset]) {
            sum += vapor[index];
            attachedNeighbors++;
          } else {
            sum += vapor[index + offset];
          }
        }
        nextVapor[index] = sum / 7;
        if (attachedNeighbors > 0) {
          this.boundary[this.boundaryLength++] = index;
          this.neighborCounts[index] = attachedNeighbors;
        }
      }
    }
  }

  /**
   * 2. Freezing: on the boundary the vapor splits into the boundary layer (1 − κ) and ice (κ).
   * All boundary cells freeze before any attachment test reads their vapor.
   */
  private freeze() {
    const { kappa } = this.parameters;
    for (let position = 0; position < this.boundaryLength; position++) {
      const index = this.boundary[position];
      this.boundaryMass[index] += (1 - kappa) * this.nextVapor[index];
      this.iceMass[index] += kappa * this.nextVapor[index];
      this.nextVapor[index] = 0;
    }
  }

  /**
   * 3. Attachment: a boundary cell joins the crystal when it has
   * 4 or more attached neighbors, or 1–2 neighbors and a layer of β,
   * or 3 neighbors and a layer of 1, or of α while little vapor (< θ) is around.
   */
  private attach() {
    const { beta, alpha, theta } = this.parameters;
    const { attached, boundaryMass, nextVapor, neighbors } = this;
    for (let position = 0; position < this.boundaryLength; position++) {
      const index = this.boundary[position];
      const attachedNeighbors = this.neighborCounts[index];
      const layer = boundaryMass[index];
      let nearbyVapor = nextVapor[index];
      for (const offset of neighbors) {
        nearbyVapor += nextVapor[index + offset];
      }
      const attaches =
        attachedNeighbors >= 4 ||
        (attachedNeighbors <= 2 && layer >= beta) ||
        (attachedNeighbors === 3 && (layer >= 1 || (layer >= alpha && nearbyVapor < theta)));
      if (attaches) {
        attached[index] = 1;
        this.iceMass[index] += layer;
        boundaryMass[index] = 0;
        this.radius = Math.max(this.radius, this.distance(index));
      }
    }
  }

  /**
   * 4. Melting: boundary cells that did not attach give part of their layer (μ) and
   * ice (γ) back as vapor. Attached cells never melt, including this step's attachments.
   */
  private melt() {
    const { mu, gamma } = this.parameters;
    for (let position = 0; position < this.boundaryLength; position++) {
      const index = this.boundary[position];
      if (!this.attached[index]) {
        this.nextVapor[index] += mu * this.boundaryMass[index] + gamma * this.iceMass[index];
        this.boundaryMass[index] *= 1 - mu;
        this.iceMass[index] *= 1 - gamma;
      }
    }
  }

  /** Multiplies the vapor by 1 ± σ, chosen by a hash of the cell and step */
  private addNoise() {
    const { sigma } = this.parameters;
    if (sigma <= 0) {
      return;
    }
    for (let index = 0; index < this.nextVapor.length; index++) {
      this.nextVapor[index] *= 1 + (sampleNoise(index, this.steps) < 0.5 ? -sigma : sigma);
    }
  }

  /** The square border is a fixed reservoir at ρ, rather than wrapping around */
  private refillSquareBorder() {
    const { size, nextVapor } = this;
    const { rho } = this.parameters;
    for (let index = 0; index < size; index++) {
      nextVapor[index] = rho;
      nextVapor[(size - 1) * size + index] = rho;
      nextVapor[index * size] = rho;
      nextVapor[index * size + size - 1] = rho;
    }
  }
}

/**
 * A hash in [0, 1) of a cell and a step. Integer-only, so the WGSL version gives
 * exactly the same numbers. Not for cryptographic use.
 */
export function sampleNoise(index: number, step: number): number {
  let value = (index ^ Math.imul(step + 1, 747796405)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 2246822519) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 3266489917) >>> 0;
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}
