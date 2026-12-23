export type Crystal3Parameters = {
  rho: number;
  drift: number;
  beta: number[];
  kappa: number[];
  mu: number[];
};
// Configuration order is 01,10,11,20,21,30,31 (horizontal count, vertical presence).
export function configuration(horizontal: number, vertical: number) {
  return horizontal === 0 ? 0 : 1 + (Math.min(horizontal, 3) - 1) * 2 + Number(vertical > 0);
}
export function createCrystal3(size: number, depth: number, parameters: Crystal3Parameters) {
  const data = new Float32Array(size * size * depth * 4),
    center = Math.floor(size / 2),
    middle = Math.floor(depth / 2);
  for (let z = 0; z < depth; z++) {
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const index = ((z * size + row) * size + column) * 4;
        const q = column - center,
          r = row - center;
        const attached = z === middle && Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 2;
        data[index] = Number(attached);
        data[index + 1] = Number(attached);
        data[index + 3] = attached ? 0 : parameters.rho;
      }
    }
  }
  return data;
}
export function stepCrystal3(
  data: Float32Array,
  size: number,
  depth: number,
  parameters: Crystal3Parameters,
) {
  const plane = size * size,
    offsets = [-1, 1, -size, size, 1 - size, size - 1];
  const count = data.length / 4,
    counts = new Uint8Array(count),
    horizontal = new Float32Array(data.length),
    vertical = new Float32Array(data.length),
    drifted = new Float32Array(data.length);
  const outside = (index: number) => {
    const x = index % size,
      y = Math.floor(index / size) % size,
      z = Math.floor(index / plane);
    const q = x - Math.floor(size / 2),
      r = y - Math.floor(size / 2);
    return (
      Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) >= Math.floor(size / 2) - 1 ||
      z === 0 ||
      z === depth - 1
    );
  };
  for (let index = 0; index < count; index++) {
    const base = index * 4;
    horizontal.set(data.subarray(base, base + 4), base);
    if (outside(index)) {
      horizontal[base + 3] = parameters.rho;
      continue;
    }
    if (data[base] > 0.5) {
      continue;
    }
    let total = data[base + 3],
      neighbors = 0;
    for (const offset of offsets) {
      const neighbor = (index + offset) * 4;
      total += data[neighbor] > 0.5 ? data[base + 3] : data[neighbor + 3];
      neighbors += Number(data[neighbor] > 0.5);
    }
    const above = Number(data[(index + plane) * 4] > 0.5),
      below = Number(data[(index - plane) * 4] > 0.5);
    counts[index] = neighbors + (above + below > 0 ? 8 : 0);
    horizontal[base + 3] = total / 7;
  }
  for (let index = 0; index < count; index++) {
    const base = index * 4;
    vertical.set(horizontal.subarray(base, base + 4), base);
    if (outside(index) || data[base] > 0.5) {
      continue;
    }
    let total = 0;
    for (const offset of [-plane, plane]) {
      const neighbor = (index + offset) * 4;
      total += data[neighbor] > 0.5 ? horizontal[base + 3] : horizontal[neighbor + 3];
    }
    vertical[base + 3] = (4 / 7) * horizontal[base + 3] + (3 / 14) * total;
  }
  for (let index = 0; index < count; index++) {
    const base = index * 4;
    drifted.set(vertical.subarray(base, base + 4), base);
    if (outside(index) || data[base] > 0.5) {
      continue;
    }
    drifted[base + 3] =
      (1 - parameters.drift * (1 - data[(index - plane) * 4])) * vertical[base + 3] +
      parameters.drift * (1 - data[(index + plane) * 4]) * vertical[(index + plane) * 4 + 3];
  }
  for (let index = 0; index < count; index++) {
    if (counts[index] === 0) {
      continue;
    }
    const base = index * 4,
      horizontalCount = counts[index] % 8,
      verticalCount = Number(counts[index] >= 8),
      config = configuration(horizontalCount, verticalCount);
    const vapor = drifted[base + 3];
    drifted[base + 1] += (1 - parameters.kappa[config]) * vapor;
    drifted[base + 3] = parameters.kappa[config] * vapor;
    if (
      drifted[base + 1] >= parameters.beta[config] ||
      (horizontalCount >= 4 && verticalCount > 0)
    ) {
      drifted[base] = 1;
      drifted[base + 1] += drifted[base + 3];
      drifted[base + 3] = 0;
    } else {
      const mass = drifted[base + 1];
      drifted[base + 1] *= 1 - parameters.mu[config];
      drifted[base + 3] += parameters.mu[config] * mass;
    }
  }
  return drifted;
}
