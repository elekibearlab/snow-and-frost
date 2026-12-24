// Final pass for the 2D views: a soft glow around bright pixels and a vignette.

@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var filtering: sampler;

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
  let point = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Vertex(vec4f(point * 2. - 1., 0., 1.), vec2f(point.x, 1. - point.y));
}

const GLOW_THRESHOLD = .52;
const GLOW_STRENGTH = .32;

@fragment
fn fragment(vertex: Vertex) -> @location(0) vec4f {
  let pixel = 1. / vec2f(textureDimensions(image));
  var color = textureSample(image, filtering, vertex.uv).rgb;

  // Average what is brighter than the threshold over 8 directions × 3 distances.
  var glow = vec3f(0.);
  for (var direction = 0u; direction < 8u; direction++) {
    let angle = f32(direction) * .78539816;
    for (var radius = 1u; radius <= 3u; radius++) {
      let offset = vec2f(cos(angle), sin(angle)) * pixel * f32(radius) * 2.;
      let neighbor = textureSample(image, filtering, vertex.uv + offset).rgb;
      glow += max(vec3f(0.), neighbor - GLOW_THRESHOLD) / 24.;
    }
  }

  let vignette = 1. - .3 * pow(length((vertex.uv - .5) * 1.35), 2.);
  color = (color + glow * GLOW_STRENGTH) * vignette;
  return vec4f(color, 1.);
}
