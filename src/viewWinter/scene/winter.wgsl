// Layers of the winter view, drawn back to front by WinterScene:
//   landscape → snow (falling crystals) → frost (frostDisplay.wgsl) → frame (window bars)

// Grown crystals from public/crystals.json, resampled by snowSprites.ts to SPRITE_SIZE²
// cells each: x = ice coverage, y = ice mass.
@group(0) @binding(2) var<storage, read> sprites: array<vec2f>;
// The night view is drawn once with Canvas2D (landscape.ts) and sampled here.
@group(0) @binding(3) var landscapeImage: texture_2d<f32>;
@group(0) @binding(4) var landscapeSampler: sampler;

const SPRITE_SIZE = 401u;
// The first few instances are large crystals close to the window.
const NEAR_CRYSTALS = 5u;

fn hash(value: f32) -> f32 {
  return fract(sin(value * 127.1) * 43758.5453);
}

@fragment
fn landscapeFragment(vertex: Vertex) -> @location(0) vec4f {
  let view = textureSample(landscapeImage, landscapeSampler, vertex.uv).rgb;
  return vec4f(select(background(vertex.uv), view, display.landscape > .5), 1.);
}

// One quad per falling crystal. Each instance gets its own depth, spin and drift from hashes.
@vertex
fn snowVertex(
  @builtin(vertex_index) index: u32,
  @builtin(instance_index) instance: u32,
) -> Vertex {
  let corners = array<vec2f, 6>(
    vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1),
    vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1),
  );
  let corner = corners[index];
  let seed = f32(instance);
  let depth = hash(seed + 4.);
  var size = .009 + depth * depth * .035;
  if (instance < NEAR_CRYSTALS) {
    size = .075 + seed * .004;
  }

  let angle = hash(seed + 8.) * 6.28 + display.time * (.06 + depth * .12);
  let rotated = vec2f(
    corner.x * cos(angle) - corner.y * sin(angle),
    corner.x * sin(angle) + corner.y * cos(angle),
  );
  // Sway sideways and fall; nearer crystals (larger depth) fall faster.
  let center = vec2f(
    fract(hash(seed + 1.) + sin(display.time * .12 + seed) * .018),
    fract(hash(seed + 2.) + display.time * (.008 + depth * .018)),
  );
  let aspect = vec2f(display.resolution.y / display.resolution.x, 1.);
  let point = (center - .5) * 2. + rotated * size * aspect;
  return Vertex(vec4f(point.x, -point.y, 0., 1.), corner * .5 + .5, instance);
}

@fragment
fn snowFragment(vertex: Vertex) -> @location(0) vec4f {
  // Sprite order: 0 fern, 1 stellar, 2 plate, 3 sectored, 4 needles.
  // Dendrites and stars read at small sizes. Keep the plate in the middle distance.
  let shapes = array<u32, 7>(0u, 3u, 1u, 4u, 0u, 2u, 1u);
  let sprite = select(shapes[vertex.instance % 5u], shapes[vertex.instance % 7u], vertex.instance >= 5u);

  let last = f32(SPRITE_SIZE - 1u);
  let cell = vec2u(clamp(vertex.uv * last, vec2f(0.), vec2f(last)));
  let mass = sprites[sprite * SPRITE_SIZE * SPRITE_SIZE + cell.y * SPRITE_SIZE + cell.x];
  let opacity = smoothstep(.16, .70, mass.x) * display.snow;
  let shade = clamp(.35 + log(1. + mass.y) * .25, 0., 1.);
  let color = mix(vec3f(.62, .76, .9), vec3f(.97, .99, 1.), shade);
  return vec4f(color, opacity * (.55 + .45 * hash(f32(vertex.instance) + 4.)));
}

// Dark window bars: the outer frame and a cross slightly above the middle,
// warmed by the light of the room at the bottom.
@fragment
fn frameFragment(vertex: Vertex) -> @location(0) vec4f {
  let uv = vertex.uv;
  let toBorder = min(min(uv.x, 1. - uv.x) * display.resolution.x, min(uv.y, 1. - uv.y) * display.resolution.y);
  let toCross = min(abs(uv.x - .5) * display.resolution.x, abs(uv.y - .47) * display.resolution.y);
  let wood = 1. - smoothstep(8., 12., min(toBorder, toCross));
  let warm = exp(-(1. - uv.y) * 18.);
  return vec4f(mix(vec3f(.035, .055, .075), vec3f(.26, .16, .09), warm), wood * display.frost);
}
