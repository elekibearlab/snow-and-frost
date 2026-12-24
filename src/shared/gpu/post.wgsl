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

const GLOW_THRESHOLD = .45;
const GLOW_STRENGTH = .9;
// Rings sampled for the glow, in pixels, and their weights: a tight core and a wide halo.
const GLOW_RADII = array<f32, 4>(2., 5., 10., 18.);
const GLOW_WEIGHTS = array<f32, 4>(.5, .3, .2, .14);

@fragment
fn fragment(vertex: Vertex) -> @location(0) vec4f {
  let pixel = 1. / vec2f(textureDimensions(image));
  var color = textureSample(image, filtering, vertex.uv).rgb;

  // Gather what is brighter than the threshold on rings around the pixel. The rings are
  // turned a little each so the 8 directions do not show as a star.
  var glow = vec3f(0.);
  for (var ring = 0u; ring < 4u; ring++) {
    for (var direction = 0u; direction < 8u; direction++) {
      let angle = (f32(direction) + f32(ring) * .5) * .78539816;
      let offset = vec2f(cos(angle), sin(angle)) * pixel * GLOW_RADII[ring];
      let neighbor = textureSample(image, filtering, vertex.uv + offset).rgb;
      glow += max(vec3f(0.), neighbor - GLOW_THRESHOLD) * GLOW_WEIGHTS[ring] / 8.;
    }
  }

  let vignette = 1. - .3 * pow(length((vertex.uv - .5) * 1.35), 2.);
  color = (color + glow * GLOW_STRENGTH) * vignette;
  return vec4f(color, 1.);
}
