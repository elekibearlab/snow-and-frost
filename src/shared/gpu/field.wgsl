// Shared part of every 2D view: the display settings, a full-screen triangle and
// smooth sampling of the simulation grid. FieldRenderer puts this in front of each view's shader.

// Filled by FieldRenderer.draw from DisplayOptions, in this order.
struct Display {
  resolution: vec2f, // canvas size in pixels
  grid: vec2f, // field size in cells
  time: f32, // crystal: steps so far / winter: seconds of animation
  rho: f32, // crystal: vapor density of the reservoir
  fieldView: f32, // 1 shows the vapor (crystal) or the temperature (frost) instead of the ice
  enlarged: f32, // crystal: 1 zooms in on the cells around the seed
  screen: f32, // 0 crystal, 1 frost, 2 winter
  landscape: f32, // winter: layer switches
  snow: f32,
  frost: f32,
  framing: f32, // crystal: radius in cells that fills the short side of the view
  crystalPalette: f32, // crystal: index into crystalPalettes
}

const SCREEN_WINTER = 2.;

@group(0) @binding(0) var<uniform> display: Display;
@group(0) @binding(1) var<storage, read> state: array<vec4f>;

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) @interpolate(flat) instance: u32,
}

// One triangle that covers the screen; uv runs from (0, 0) at the top left to (1, 1).
@vertex
fn fullscreen(@builtin(vertex_index) index: u32) -> Vertex {
  let point = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Vertex(vec4f(point * 2. - 1., 0., 1.), vec2f(point.x, 1. - point.y), 0u);
}

fn isWinter() -> bool {
  return display.screen > SCREEN_WINTER - .5;
}

fn sampleAt(point: vec2i) -> vec4f {
  let bounded = vec2u(clamp(point, vec2i(0), vec2i(display.grid) - 1));
  return state[bounded.y * u32(display.grid.x) + bounded.x];
}

// Bilinear interpolation between the four cells around a point given in cells.
fn field(point: vec2f) -> vec4f {
  let cell = vec2i(floor(point));
  let blend = fract(point);
  let bottom = mix(sampleAt(cell), sampleAt(cell + vec2i(1, 0)), blend.x);
  let top = mix(sampleAt(cell + vec2i(0, 1)), sampleAt(cell + vec2i(1, 1)), blend.x);
  return mix(bottom, top, blend.y);
}

// Night-blue gradient behind the ice, slightly darker towards the sides.
fn background(uv: vec2f) -> vec3f {
  let gradient = mix(vec3f(.009, .022, .055), vec3f(.035, .095, .17), uv.y);
  return gradient * (.85 + .15 * cos((uv.x - .5) * 3.));
}
