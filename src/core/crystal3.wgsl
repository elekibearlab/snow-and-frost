// 3D Gravner–Griffeath crystal: hexagonal layers stacked along z. The GPU version of crystal3.ts.
// One step runs six passes:
//   diffusePlanar → diffuseVertical → drift → freeze → attach → melt
//
// Each cell is a vec4f:
//   x  attached   1 once the cell belongs to the crystal
//   y  boundary   boundary mass b (it stays in the cell as ice after attaching)
//   z  unused
//   w  vapor      diffusive mass d
// The dispatch is 2D: id.x is the cell inside a layer (axial q, r row by row), id.y the layer.

// Uniform arrays need 16-byte elements, so the floats are packed four to a vec4f:
//   0 cells per layer, 1 layers, 2 step, 3 rho, 4 drift, 5–11 beta, 12–18 kappa, 19–25 mu
struct Params {
  values: array<vec4f, 8>,
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> input: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> output: array<vec4f>;
// x: attached neighbors in the same layer, y: 1 if a cell above or below is attached
@group(0) @binding(3) var<storage, read_write> neighborCounts: array<vec2f>;

fn parameter(index: u32) -> f32 {
  return params.values[index / 4u][index % 4u];
}

fn layerCells() -> u32 {
  return u32(parameter(0u));
}

fn layerCount() -> u32 {
  return u32(parameter(1u));
}

fn gridSize() -> u32 {
  return u32(sqrt(parameter(0u)));
}

fn rho() -> f32 {
  return parameter(3u);
}

fn driftShare() -> f32 {
  return parameter(4u);
}

// beta, kappa and mu have one value for each neighbor configuration (configuration below).
fn beta(config: u32) -> f32 {
  return parameter(5u + config);
}

fn kappa(config: u32) -> f32 {
  return parameter(12u + config);
}

fn mu(config: u32) -> f32 {
  return parameter(19u + config);
}

fn outsideGrid(id: vec3u) -> bool {
  return id.x >= layerCells() || id.y >= layerCount();
}

fn cellIndex(id: vec3u) -> u32 {
  return id.y * layerCells() + id.x;
}

// The six neighbors in the same layer: (±1, 0), (0, ±1), (+1, −1), (−1, +1).
// Directions 2k and 2k + 1 are opposite each other.
fn neighborIndex(index: u32, direction: u32) -> u32 {
  let width = i32(gridSize());
  var offsets = array<i32, 6>(-1, 1, -width, width, 1 - width, width - 1);
  return u32(i32(index) + offsets[direction]);
}

// The edge of the large hexagon and the top and bottom layers hold the vapor at rho.
fn inReservoir(id: vec3u) -> bool {
  let size = gridSize();
  let center = i32(size / 2u);
  let q = i32(id.x % size) - center;
  let r = i32(id.x / size) - center;
  let distance = max(max(abs(q), abs(r)), abs(q + r));
  return distance >= center - 1 || id.y == 0u || id.y == layerCount() - 1u;
}

fn isIce(cell: vec4f) -> bool {
  return cell.x > .5;
}

// An attached neighbor counts as this cell's own vapor, so no vapor flows into the ice.
fn vaporFrom(neighbor: vec4f, cell: vec4f) -> f32 {
  return select(neighbor.w, cell.w, isIce(neighbor));
}

fn isBoundary(index: u32) -> bool {
  return any(neighborCounts[index] > vec2f(0.));
}

// Neighbor configurations in the order of beta, kappa and mu in the presets:
//   0: only a vertical neighbor
//   1–6: 1, 2, 3+ neighbors in the layer, each without and with a vertical neighbor
fn configuration(index: u32) -> u32 {
  let counts = vec2u(neighborCounts[index]);
  if (counts.x == 0u) {
    return 0u;
  }
  return 1u + (min(counts.x, 3u) - 1u) * 2u + counts.y;
}

// Sums are added smallest first, so the rounding is the same under all six rotations
// and the six arms stay identical.
fn sortAscending(values: array<f32, 3>) -> array<f32, 3> {
  var sorted = values;
  if (sorted[0] > sorted[1]) {
    let swap = sorted[0];
    sorted[0] = sorted[1];
    sorted[1] = swap;
  }
  if (sorted[1] > sorted[2]) {
    let swap = sorted[1];
    sorted[1] = sorted[2];
    sorted[2] = swap;
  }
  if (sorted[0] > sorted[1]) {
    let swap = sorted[0];
    sorted[0] = sorted[1];
    sorted[1] = swap;
  }
  return sorted;
}

// 1. Diffusion in the layer: the average of the cell and its six neighbors, as in 2D.
// The neighbor counts for the later passes are saved here.
@compute @workgroup_size(8, 8)
fn diffusePlanar(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  var planarNeighbors = 0u;
  var verticalNeighbor = 0u;
  if (inReservoir(id)) {
    cell.w = rho();
  } else if (!isIce(cell)) {
    var pairs = array<f32, 3>();
    for (var pair = 0u; pair < 3u; pair++) {
      let first = input[neighborIndex(index, pair * 2u)];
      let second = input[neighborIndex(index, pair * 2u + 1u)];
      pairs[pair] = vaporFrom(first, cell) + vaporFrom(second, cell);
      planarNeighbors += select(0u, 1u, isIce(first)) + select(0u, 1u, isIce(second));
    }
    let sorted = sortAscending(pairs);
    let below = input[index - layerCells()];
    let above = input[index + layerCells()];
    verticalNeighbor = select(0u, 1u, isIce(below) || isIce(above));
    cell.w = ((cell.w + sorted[0]) + sorted[1] + sorted[2]) / 7.;
  }
  neighborCounts[index] = vec2f(f32(planarNeighbors), f32(verticalNeighbor));
  output[index] = cell;
}

// 2. Diffusion between layers: 4/7 of the cell's own vapor and 3/14 from each layer
// above and below.
@compute @workgroup_size(8, 8)
fn diffuseVertical(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  if (!inReservoir(id) && !isIce(cell)) {
    let below = input[index - layerCells()];
    let above = input[index + layerCells()];
    cell.w = 4. / 7. * cell.w + 3. / 14. * (vaporFrom(below, cell) + vaporFrom(above, cell));
  }
  output[index] = cell;
}

// 3. Drift: a share of the vapor moves down one layer, unless ice blocks the way.
@compute @workgroup_size(8, 8)
fn drift(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  if (!inReservoir(id) && !isIce(cell)) {
    let below = input[index - layerCells()];
    let above = input[index + layerCells()];
    let strength = driftShare();
    cell.w = (1. - strength * (1. - below.x)) * cell.w + strength * (1. - above.x) * above.w;
  }
  output[index] = cell;
}

// 4. Freezing: 1 − kappa of the vapor moves into the boundary mass; kappa stays as vapor.
@compute @workgroup_size(8, 8)
fn freeze(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  if (isBoundary(index)) {
    let share = kappa(configuration(index));
    cell.y += (1. - share) * cell.w;
    cell.w *= share;
  }
  output[index] = cell;
}

// 5. Attachment: a boundary cell joins when its mass reaches beta for its configuration,
// or when it is enclosed (4+ neighbors in the layer and one above or below).
@compute @workgroup_size(8, 8)
fn attach(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  let counts = neighborCounts[index];
  let enclosed = counts.x >= 4. && counts.y > 0.;
  if (isBoundary(index) && (cell.y >= beta(configuration(index)) || enclosed)) {
    cell.x = 1.;
    cell.y += cell.w;
    cell.w = 0.;
  }
  output[index] = cell;
}

// 6. Melting: boundary cells that did not attach return mu of their mass to the vapor.
@compute @workgroup_size(8, 8)
fn melt(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  if (!isIce(cell) && isBoundary(index)) {
    let share = mu(configuration(index));
    cell.w += share * cell.y;
    cell.y *= 1. - share;
  }
  output[index] = cell;
}
