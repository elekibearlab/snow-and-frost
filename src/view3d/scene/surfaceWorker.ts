import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { MeshBasicMaterial } from 'three';

export type Surface = {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array | Uint32Array;
  count: number;
  minimum: number[];
  maximum: number[];
};

let surface: MarchingCubes | undefined;
const material = new MeshBasicMaterial();

self.onmessage = (event: MessageEvent<{ data: Float32Array; size: number; depth: number }>) => {
  const { data, size, depth } = event.data;
  let count = 0;
  const minimum = [size, size, depth];
  const maximum = [0, 0, 0];
  let index = 0;
  for (let z = 0; z < depth; z++) {
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++, index++) {
        if (data[index] === 0) {
          continue;
        }
        count++;
        minimum[0] = Math.min(minimum[0], column);
        minimum[1] = Math.min(minimum[1], row);
        minimum[2] = Math.min(minimum[2], z);
        maximum[0] = Math.max(maximum[0], column);
        maximum[1] = Math.max(maximum[1], row);
        maximum[2] = Math.max(maximum[2], z);
      }
    }
  }

  // MarchingCubes needs a cube and its central differences need empty cells past the surface.
  const span = Math.max(...maximum.map((value, axis) => value - minimum[axis])) + 7;
  const resolution = Math.ceil(span / 16) * 16;
  if (!surface || surface.resolution < resolution) {
    surface?.geometry.dispose();
    surface = new MarchingCubes(resolution, material, false, false, 500000);
    surface.isolation = 0.5;
  }
  const side = surface.resolution;
  surface.field.fill(0);
  for (let z = minimum[2]; z <= maximum[2]; z++) {
    for (let row = minimum[1]; row <= maximum[1]; row++) {
      const from = (z * size + row) * size + minimum[0];
      const to = ((z - minimum[2] + 3) * side + row - minimum[1] + 3) * side + 3;
      surface.field.set(data.subarray(from, from + maximum[0] - minimum[0] + 1), to);
    }
  }
  surface.update();

  const indices = surface.indexArray.slice(0, surface.geometry.drawRange.count);
  let vertices = 0;
  for (const index of indices) {
    vertices = Math.max(vertices, index + 1);
  }
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const center = Math.floor(size / 2);
  const centerZ = Math.floor(depth / 2);
  for (let vertex = 0; vertex < vertices; vertex++) {
    const source = vertex * 3;
    const q = (surface.positionArray[source] * side) / 2 + side / 2 - 3 + minimum[0] - center;
    const r = (surface.positionArray[source + 1] * side) / 2 + side / 2 - 3 + minimum[1] - center;
    const z = (surface.positionArray[source + 2] * side) / 2 + side / 2 - 3 + minimum[2] - centerZ;
    positions[source] = q + r * 0.5;
    positions[source + 1] = z;
    positions[source + 2] = (r * Math.sqrt(3)) / 2;
    // Transform the interpolated field gradient by the inverse transpose of the axial basis.
    const horizontal = surface.normalArray[source];
    const up = surface.normalArray[source + 2];
    const axial = ((surface.normalArray[source + 1] - 0.5 * horizontal) * 2) / Math.sqrt(3);
    const length = Math.hypot(horizontal, up, axial) || 1;
    normals[source] = horizontal / length;
    normals[source + 1] = up / length;
    normals[source + 2] = axial / length;
  }
  // Average nearby gradients on the indexed mesh. The vertices and silhouettes stay at the
  // original isosurface, while step edges in the sampled grid give softer highlights.
  const averaged = normals.slice();
  for (let index = 0; index < indices.length; index += 3) {
    const a = indices[index] * 3;
    const b = indices[index + 1] * 3;
    const c = indices[index + 2] * 3;
    for (let axis = 0; axis < 3; axis++) {
      const direction = (normals[a + axis] + normals[b + axis] + normals[c + axis]) / 3;
      averaged[a + axis] += direction;
      averaged[b + axis] += direction;
      averaged[c + axis] += direction;
    }
  }
  for (let axis = 0; axis < averaged.length; axis += 3) {
    const length = Math.hypot(averaged[axis], averaged[axis + 1], averaged[axis + 2]) || 1;
    for (let component = 0; component < 3; component++) {
      averaged[axis + component] /= length;
    }
  }
  self.postMessage(
    { positions, normals: averaged, indices, count, minimum, maximum } satisfies Surface,
    { transfer: [positions.buffer, averaged.buffer, indices.buffer] },
  );
};
