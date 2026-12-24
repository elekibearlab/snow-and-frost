// Kobayashi's phase-field model of dendritic growth: the GPU version of stepFrost in frost.ts.
// One step runs two passes:
//   flux   → the anisotropic flux, which needs the gradient of every cell first
//   evolve → the new ice fraction p and temperature T
//
// Each cell is a vec4f:
//   x  phase        ice fraction p (0 = water, 1 = ice)
//   y  temperature  T (1 = the freezing point the growth is driven towards)
//   z  orientation  crystal axis of the cell, in radians
//   w  unused (1)

struct Params {
  width: f32,
  height: f32,
  step: f32,
  spacing: f32, // grid spacing
  timestep: f32,
  tau: f32, // relaxation time of p
  epsilon: f32, // interface width
  delta: f32, // strength of the anisotropy
  symmetry: f32, // number of preferred growth directions (6)
  alpha: f32, // how strongly undercooling drives freezing ...
  gamma: f32, // ... and how sharply
  equilibrium: f32, // equilibrium temperature
  latentHeat: f32, // heat released per unit of new ice
  noise: f32, // amplitude of the noise at the interface
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> input: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> output: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> fluxes: array<vec2f>;

const PI = 3.141592653589793;

fn outsideGrid(id: vec3u) -> bool {
  return any(id.xy >= vec2u(vec2f(params.width, params.height)));
}

// Points outside the grid read the nearest edge cell (zero-flux boundary).
fn indexAt(point: vec2i) -> u32 {
  let size = vec2i(vec2f(params.width, params.height));
  let bounded = vec2u(clamp(point, vec2i(0), size - 1));
  return bounded.y * u32(params.width) + bounded.x;
}

fn cellAt(point: vec2i) -> vec4f {
  return input[indexAt(point)];
}

fn phaseGradient(point: vec2i) -> vec2f {
  let dx = cellAt(point + vec2i(1, 0)).x - cellAt(point - vec2i(1, 0)).x;
  let dy = cellAt(point + vec2i(0, 1)).x - cellAt(point - vec2i(0, 1)).x;
  return vec2f(dx, dy) / (2. * params.spacing);
}

// Direction of the interface normal. A flat field has no direction.
fn angleOf(gradient: vec2f) -> f32 {
  if (all(gradient == vec2f(0.))) {
    return 0.;
  }
  return atan2(gradient.y, gradient.x);
}

// symmetry × (normal angle − crystal axis): epsilon peaks along the six axes.
fn anisotropyAngle(gradient: vec2f, orientation: f32) -> f32 {
  return params.symmetry * (angleOf(gradient) - orientation);
}

fn anisotropicEpsilon(angle: f32) -> f32 {
  return params.epsilon * (1. + params.delta * cos(angle));
}

// The same integer hash as sampleNoise in crystal.ts, so the CPU and GPU draw the same noise.
fn noise(index: u32) -> f32 {
  var value = index ^ ((u32(params.step) + 1u) * 747796405u);
  value = (value ^ (value >> 16u)) * 2246822519u;
  value = (value ^ (value >> 13u)) * 3266489917u;
  return f32(value ^ (value >> 16u)) / 4294967296.;
}

// 1. Flux: ε² ∇p plus the term that turns the interface towards the preferred axes.
@compute @workgroup_size(8, 8)
fn flux(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let point = vec2i(id.xy);
  let index = indexAt(point);
  let gradient = phaseGradient(point);
  let angle = anisotropyAngle(gradient, input[index].z);
  let epsilon = anisotropicEpsilon(angle);
  let epsilonDerivative = -params.epsilon * params.delta * params.symmetry * sin(angle);
  let rotated = vec2f(-gradient.y, gradient.x);
  fluxes[index] = epsilon * epsilon * gradient + epsilon * epsilonDerivative * rotated;
}

// 2. Evolution of p and T.
@compute @workgroup_size(8, 8)
fn evolve(@builtin(global_invocation_id) id: vec3u) {
  if (outsideGrid(id)) {
    return;
  }
  let point = vec2i(id.xy);
  let index = indexAt(point);
  let cell = input[index];
  let left = cellAt(point - vec2i(1, 0));
  let right = cellAt(point + vec2i(1, 0));
  let down = cellAt(point - vec2i(0, 1));
  let up = cellAt(point + vec2i(0, 1));
  let spacingSquared = params.spacing * params.spacing;
  let epsilon = anisotropicEpsilon(anisotropyAngle(phaseGradient(point), cell.z));

  // The divergence of the flux uses central differences, whose ε²∇p part only couples
  // cells two apart (a checkerboard would never smooth out). Swap that part for the
  // nearest-neighbor Laplacian: add `isotropic`, subtract the wide `central` one.
  let isotropic = epsilon * epsilon * (left.x + right.x + up.x + down.x - 4. * cell.x) / spacingSquared;
  let east = fluxes[indexAt(point + vec2i(1, 0))].x;
  let west = fluxes[indexAt(point - vec2i(1, 0))].x;
  let north = fluxes[indexAt(point + vec2i(0, 1))].y;
  let south = fluxes[indexAt(point - vec2i(0, 1))].y;
  let divergence = (east - west + north - south) / (2. * params.spacing);
  let wide =
    cellAt(point + vec2i(2, 0)).x + cellAt(point - vec2i(2, 0)).x +
    cellAt(point + vec2i(0, 2)).x + cellAt(point - vec2i(0, 2)).x;
  let central = epsilon * epsilon * (wide - 4. * cell.x) / (4. * spacingSquared);

  // The colder the cell is below equilibrium, the more the reaction favors ice.
  let driving = params.alpha / PI * atan(params.gamma * (params.equilibrium - cell.y));
  // p(1 − p) is zero in pure ice and water, so only the interface moves.
  let reaction =
    cell.x * (1. - cell.x) * (cell.x - .5 + driving) +
    params.noise * cell.x * (1. - cell.x) * (noise(index) - .5);
  let phase = clamp(
    cell.x + params.timestep / params.tau * (isotropic + divergence - central + reaction),
    0.,
    1.,
  );

  // Heat diffuses, and new ice releases latent heat.
  let laplacian = (left.y + right.y + down.y + up.y - 4. * cell.y) / spacingSquared;
  let temperature = cell.y + params.timestep * laplacian + params.latentHeat * (phase - cell.x);
  output[index] = vec4f(phase, temperature, cell.z, 1.);
}
