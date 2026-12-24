// Packs the 3D crystal into one density per cell for the marching cubes in surfaceWorker.ts:
// 0 outside the ice, 0.8–1.0 inside (thicker ice is a little denser, which rounds the surface).

override layerCells: u32;

@group(0) @binding(0) var<storage, read> state: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> density: array<f32>;

// id.x is the cell inside a layer, id.y the layer.
@compute @workgroup_size(64)
fn pack(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= layerCells) {
    return;
  }
  let index = id.y * layerCells + id.x;
  let cell = state[index];
  density[index] = select(0.0, 0.8 + 0.2 * min(1.0, cell.y), cell.x > 0.5);
}
