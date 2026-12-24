// Gravner–Griffeath snow crystal on a hexagonal grid: the GPU version of crystal.ts.
// One step runs four passes in the same order as the CPU:
//   diffuse → freeze → attach → melt (melt also adds the noise and refills the edge)
//
// Each cell is a vec4f:
//   x  attached   1 once the cell belongs to the crystal
//   y  boundary   quasi-liquid layer b, the mass that is about to freeze on
//   z  ice        crystal mass c
//   w  vapor      diffusive mass d
// The grid is stored in axial (q, r) coordinates, row by row.

struct Params {
  width: f32,
  height: f32,
  step: f32,
  rho: f32, // vapor density in the reservoir around the grid
  beta: f32, // boundary mass needed to attach with 1–2 attached neighbors (tips)
  alpha: f32, // boundary mass needed with 3 neighbors (concave spots) ...
  theta: f32, // ... while the vapor around the cell is below theta
  kappa: f32, // share of the arriving vapor that freezes directly into ice
  mu: f32, // share of the boundary layer that melts back into vapor
  gamma: f32, // share of the ice that melts back into vapor
  sigma: f32, // amplitude of the noise on the vapor
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> input: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> output: array<vec4f>;
// x: number of attached neighbors, counted in diffuse and read by the later passes
// y: step at which the cell attached (the 2D view colors the ice by its age)
@group(0) @binding(3) var<storage, read_write> cellInfo: array<vec2f>;

fn gridSize() -> u32 {
  return u32(params.width);
}

fn outsideGrid(id: vec3u) -> bool {
  return any(id.xy >= vec2u(gridSize()));
}

fn cellIndex(id: vec3u) -> u32 {
  return id.y * gridSize() + id.x;
}

// The six hexagonal neighbors in axial storage: (±1, 0), (0, ±1), (+1, −1), (−1, +1).
fn neighborIndex(index: u32, direction: u32) -> u32 {
  let size = i32(gridSize());
  var offsets = array<i32, 6>(-1, 1, -size, size, 1 - size, size - 1);
  return u32(i32(index) + offsets[direction]);
}

fn onSquareBorder(id: vec3u) -> bool {
  let last = gridSize() - 1u;
  return id.x == 0u || id.y == 0u || id.x == last || id.y == last;
}

// Cells on the edge of the large hexagon hold the vapor at rho. A hexagonal reservoir
// feeds all six arms alike, where the corners of a square would favor two of them.
fn inReservoir(id: vec3u) -> bool {
  let center = i32(gridSize()) / 2;
  let axial = vec2i(id.xy) - vec2i(center);
  let distance = max(max(abs(axial.x), abs(axial.y)), abs(axial.x + axial.y));
  return onSquareBorder(id) || distance >= center - 1;
}

fn isBoundary(index: u32) -> bool {
  return cellInfo[index].x > 0.;
}

// The same integer hash as sampleNoise in crystal.ts, so the CPU and GPU draw the same noise.
fn noise(index: u32) -> f32 {
  var value = index ^ ((u32(params.step) + 1u) * 747796405u);
  value = (value ^ (value >> 16u)) * 2246822519u;
  value = (value ^ (value >> 13u)) * 3266489917u;
  return f32(value ^ (value >> 16u)) / 4294967296.;
}

// 1. Diffusion: a free cell takes the average vapor of itself and its six neighbors.
// An attached neighbor counts as this cell's own vapor, so no vapor flows into the ice.
@compute @workgroup_size(8, 8)
fn diffuse(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  var attachedNeighbors = 0.;
  if (inReservoir(id)) {
    cell.w = params.rho;
  } else if (cell.x > 0.) {
    cell.w = 0.;
  } else {
    var total = cell.w;
    for (var direction = 0u; direction < 6u; direction++) {
      let neighbor = input[neighborIndex(index, direction)];
      let neighborAttached = neighbor.x > 0.;
      total += select(neighbor.w, cell.w, neighborAttached);
      attachedNeighbors += select(0., 1., neighborAttached);
    }
    cell.w = total / 7.;
  }
  cellInfo[index].x = attachedNeighbors;
  output[index] = cell;
}

// 2. Freezing: on boundary cells (free cells next to the crystal) the vapor splits into
// the boundary layer (1 − kappa) and ice (kappa).
@compute @workgroup_size(8, 8)
fn freeze(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  if (isBoundary(index)) {
    cell.y += (1. - params.kappa) * cell.w;
    cell.z += params.kappa * cell.w;
    cell.w = 0.;
  }
  output[index] = cell;
}

// 3. Attachment: a boundary cell joins the crystal when it has
//   4 or more attached neighbors, or
//   1–2 neighbors and a boundary layer of beta, or
//   3 neighbors and a layer of 1, or of alpha while little vapor (< theta) is around.
// Its boundary layer then turns into ice.
@compute @workgroup_size(8, 8)
fn attach(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  let neighbors = cellInfo[index].x;
  if (neighbors > 0.) {
    var nearbyVapor = cell.w;
    for (var direction = 0u; direction < 6u; direction++) {
      nearbyVapor += input[neighborIndex(index, direction)].w;
    }
    let attaches =
      neighbors >= 4. ||
      (neighbors <= 2. && cell.y >= params.beta) ||
      (neighbors == 3. && (cell.y >= 1. || (cell.y >= params.alpha && nearbyVapor < params.theta)));
    if (attaches) {
      if (cell.x == 0.) {
        cellInfo[index].y = params.step + 1.;
      }
      cell.x = 1.;
      cell.z += cell.y;
      cell.y = 0.;
    }
  }
  output[index] = cell;
}

// 4. Melting: boundary cells that did not attach give part of their layer and ice back
// as vapor. Then the noise sigma is applied, and the square border is refilled with rho.
@compute @workgroup_size(8, 8)
fn melt(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let index = cellIndex(id);
  var cell = input[index];
  if (isBoundary(index) && cell.x == 0.) {
    cell.w += params.mu * cell.y + params.gamma * cell.z;
    cell.y *= 1. - params.mu;
    cell.z *= 1. - params.gamma;
  }
  cell.w *= 1. + select(-params.sigma, params.sigma, noise(index) >= .5);
  if (onSquareBorder(id)) {
    cell.w = params.rho;
  }
  output[index] = cell;
}
