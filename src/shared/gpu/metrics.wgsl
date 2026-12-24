// Counts the attached cells of a 2D crystal and finds its radius (the farthest attached
// cell in hexagonal distance from the center). Only these two integers are read back.

@group(0) @binding(0) var<storage, read> field: array<vec4f>;
// 0: attached cells, 1: radius
@group(0) @binding(1) var<storage, read_write> result: array<atomic<u32>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&field)) {
    return;
  }
  if (field[id.x].x <= .5) {
    return;
  }
  atomicAdd(&result[0], 1u);
  let size = u32(sqrt(f32(arrayLength(&field))));
  let q = i32(id.x % size) - i32(size / 2u);
  let r = i32(id.x / size) - i32(size / 2u);
  atomicMax(&result[1], u32(max(max(abs(q), abs(r)), abs(q + r))));
}
