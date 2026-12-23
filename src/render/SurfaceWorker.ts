import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { MeshBasicMaterial } from 'three';
let surface: MarchingCubes | null = null;
self.onmessage = (event: MessageEvent<{ data: Float32Array; size: number; depth: number }>) => {
  const { data, size, depth } = event.data;
  if (!surface || surface.resolution !== size) {
    surface = new MarchingCubes(size, new MeshBasicMaterial(), false, false, 500000);
    surface.isolation = 0.5;
  }
  surface.field.fill(0);
  const offset = Math.floor((size - depth) / 2);
  let count = 0;
  let minimum = [size, size, depth],
    maximum = [0, 0, 0];
  for (let z = 0; z < depth; z++) {
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const index = ((z * size + row) * size + column) * 4;
        surface.field[((z + offset) * size + row) * size + column] =
          data[index] * (0.8 + 0.2 * Math.min(1, data[index + 1]));
        if (data[index] > 0.5) {
          count++;
          minimum = minimum.map((v, axis) => Math.min(v, [column, row, z][axis]));
          maximum = maximum.map((v, axis) => Math.max(v, [column, row, z][axis]));
        }
      }
    }
  }
  surface.update();
  const indices = surface.geometry.getIndex()!.array;
  const vertices = surface.geometry.drawRange.count;
  const positions = new Float32Array(vertices * 3),
    normals = new Float32Array(vertices * 3);
  for (let vertex = 0; vertex < vertices; vertex++) {
    const source = indices[vertex] * 3;
    positions.set(surface.positionArray.subarray(source, source + 3), vertex * 3);
    normals.set(surface.normalArray.subarray(source, source + 3), vertex * 3);
  }
  for (let index = 0; index < positions.length; index += 3) {
    const q = (positions[index] * size) / 2 + 0.5,
      r = (positions[index + 1] * size) / 2 + 0.5,
      vertical = (positions[index + 2] * size) / 2 + 0.5;
    positions[index] = q + r * 0.5;
    positions[index + 1] = vertical;
    positions[index + 2] = r * 0.8660254;
    const horizontal = normals[index],
      axial = normals[index + 1],
      up = normals[index + 2];
    const transformed = (axial - 0.5 * horizontal) / 0.8660254;
    const length = Math.hypot(horizontal, up, transformed) || 1;
    normals[index] = horizontal / length;
    normals[index + 1] = up / length;
    normals[index + 2] = transformed / length;
  }
  self.postMessage(
    { positions, normals, count, minimum, maximum },
    { transfer: [positions.buffer, normals.buffer] },
  );
};
