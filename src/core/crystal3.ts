/**
 * 3D Gravner–Griffeath crystal (Physical Review E 79, 2009): hexagonal layers stacked
 * along z. One step runs planar diffusion → vertical diffusion → drift → freeze, attach, melt.
 * crystal3.wgsl runs the same stages on the GPU.
 *
 * The state is a Float32Array with 4 values per cell, layer by layer:
 * attached, boundary mass b, unused, vapor d.
 */
export type Crystal3Parameters = {
  /** Vapor density in the reservoir */
  rho: number;
  /** Share of the vapor that moves down one layer per step */
  drift: number;
  /** Boundary mass needed to attach, one value per neighbor configuration */
  beta: number[];
  /** Share of the vapor that stays vapor when freezing, per configuration */
  kappa: number[];
  /** Share of the boundary mass that melts back, per configuration */
  mu: number[];
};

const ATTACHED = 0;
const BOUNDARY = 1;
const VAPOR = 3;
/** Vertical neighbors are stored as +8 on the planar neighbor count */
const VERTICAL_FLAG = 8;

/**
 * Index into beta, kappa and mu for a boundary cell.
 * Order: 01, 10, 11, 20, 21, 30, 31 (planar neighbors 0–3+, vertical neighbor 0/1).
 */
export function configuration(horizontal: number, vertical: number) {
  return horizontal === 0 ? 0 : 1 + (Math.min(horizontal, 3) - 1) * 2 + Number(vertical > 0);
}

/** A grid of vapor at ρ with a small hexagonal seed (radius 2) in the middle layer */
export function createCrystal3(size: number, depth: number, parameters: Crystal3Parameters) {
  const data = new Float32Array(size * size * depth * 4);
  const center = Math.floor(size / 2);
  const middle = Math.floor(depth / 2);
  for (let z = 0; z < depth; z++) {
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const index = ((z * size + row) * size + column) * 4;
        const q = column - center;
        const r = row - center;
        const seed = z === middle && Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 2;
        data[index + ATTACHED] = Number(seed);
        data[index + BOUNDARY] = Number(seed);
        data[index + VAPOR] = seed ? 0 : parameters.rho;
      }
    }
  }
  return data;
}

type Grid = {
  size: number;
  depth: number;
  /** Cells per layer */
  plane: number;
  /** Index offsets of the six neighbors in a layer */
  offsets: number[];
};

/** The edge of the large hexagon and the top and bottom layers hold the vapor at ρ */
function inReservoir(grid: Grid, index: number) {
  const { size, depth, plane } = grid;
  const x = index % size;
  const y = Math.floor(index / size) % size;
  const z = Math.floor(index / plane);
  const q = x - Math.floor(size / 2);
  const r = y - Math.floor(size / 2);
  const distance = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
  return distance >= Math.floor(size / 2) - 1 || z === 0 || z === depth - 1;
}

const isIce = (data: Float32Array, index: number) => data[index * 4 + ATTACHED] > 0.5;

/**
 * 1. Diffusion in the layer: the average of the cell and its six neighbors.
 * An attached neighbor counts as this cell's own vapor. Also counts the neighbors.
 */
function diffusePlanar(data: Float32Array, grid: Grid, rho: number, counts: Uint8Array) {
  const next = new Float32Array(data.length);
  for (let index = 0; index < data.length / 4; index++) {
    const base = index * 4;
    next.set(data.subarray(base, base + 4), base);
    if (inReservoir(grid, index)) {
      next[base + VAPOR] = rho;
      continue;
    }
    if (isIce(data, index)) {
      continue;
    }
    let total = data[base + VAPOR];
    let neighbors = 0;
    for (const offset of grid.offsets) {
      const neighbor = index + offset;
      total += isIce(data, neighbor) ? data[base + VAPOR] : data[neighbor * 4 + VAPOR];
      neighbors += Number(isIce(data, neighbor));
    }
    const above = Number(isIce(data, index + grid.plane));
    const below = Number(isIce(data, index - grid.plane));
    counts[index] = neighbors + (above + below > 0 ? VERTICAL_FLAG : 0);
    next[base + VAPOR] = total / 7;
  }
  return next;
}

/** 2. Diffusion between layers: 4/7 of its own vapor and 3/14 from each layer above and below */
function diffuseVertical(data: Float32Array, horizontal: Float32Array, grid: Grid) {
  const next = new Float32Array(data.length);
  for (let index = 0; index < data.length / 4; index++) {
    const base = index * 4;
    next.set(horizontal.subarray(base, base + 4), base);
    if (inReservoir(grid, index) || isIce(data, index)) {
      continue;
    }
    let total = 0;
    for (const offset of [-grid.plane, grid.plane]) {
      const neighbor = index + offset;
      total += isIce(data, neighbor) ? horizontal[base + VAPOR] : horizontal[neighbor * 4 + VAPOR];
    }
    next[base + VAPOR] = (4 / 7) * horizontal[base + VAPOR] + (3 / 14) * total;
  }
  return next;
}

/** 3. Drift: a share of the vapor moves down one layer, unless ice blocks the way */
function drift(data: Float32Array, vertical: Float32Array, grid: Grid, share: number) {
  const next = new Float32Array(data.length);
  for (let index = 0; index < data.length / 4; index++) {
    const base = index * 4;
    next.set(vertical.subarray(base, base + 4), base);
    if (inReservoir(grid, index) || isIce(data, index)) {
      continue;
    }
    const below = (index - grid.plane) * 4;
    const above = (index + grid.plane) * 4;
    next[base + VAPOR] =
      (1 - share * (1 - data[below + ATTACHED])) * vertical[base + VAPOR] +
      share * (1 - data[above + ATTACHED]) * vertical[above + VAPOR];
  }
  return next;
}

/**
 * 4–6. On boundary cells: freeze (1 − κ of the vapor joins the boundary mass),
 * attach when the mass reaches β or the cell is enclosed, otherwise melt μ back.
 */
function freezeAttachMelt(data: Float32Array, counts: Uint8Array, parameters: Crystal3Parameters) {
  for (let index = 0; index < counts.length; index++) {
    if (counts[index] === 0) {
      continue;
    }
    const base = index * 4;
    const horizontal = counts[index] % VERTICAL_FLAG;
    const vertical = Number(counts[index] >= VERTICAL_FLAG);
    const config = configuration(horizontal, vertical);
    const vapor = data[base + VAPOR];
    data[base + BOUNDARY] += (1 - parameters.kappa[config]) * vapor;
    data[base + VAPOR] = parameters.kappa[config] * vapor;
    const enclosed = horizontal >= 4 && vertical > 0;
    if (data[base + BOUNDARY] >= parameters.beta[config] || enclosed) {
      data[base + ATTACHED] = 1;
      data[base + BOUNDARY] += data[base + VAPOR];
      data[base + VAPOR] = 0;
    } else {
      const mass = data[base + BOUNDARY];
      data[base + BOUNDARY] *= 1 - parameters.mu[config];
      data[base + VAPOR] += parameters.mu[config] * mass;
    }
  }
}

/** One step. Returns a new array and leaves `data` as it was */
export function stepCrystal3(
  data: Float32Array,
  size: number,
  depth: number,
  parameters: Crystal3Parameters,
) {
  const grid: Grid = {
    size,
    depth,
    plane: size * size,
    offsets: [-1, 1, -size, size, 1 - size, size - 1],
  };
  const counts = new Uint8Array(data.length / 4);
  const horizontal = diffusePlanar(data, grid, parameters.rho, counts);
  const vertical = diffuseVertical(data, horizontal, grid);
  const drifted = drift(data, vertical, grid, parameters.drift);
  freezeAttachMelt(drifted, counts, parameters);
  return drifted;
}
