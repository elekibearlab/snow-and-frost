// Draws the 2D crystal: glowing ice colored by age, the vapor around it, or the enlarged cells.
// field.wgsl and the palette functions are prepended by FieldRenderer.

// cellInfo from crystal.wgsl: y is the step at which each cell attached.
@group(0) @binding(2) var<storage, read> growth: array<vec2f>;

const hexDirections = array<vec2f, 6>(
  vec2f(1, 0), vec2f(0, 1), vec2f(-1, 1),
  vec2f(-1, 0), vec2f(0, -1), vec2f(1, -1),
);

fn attachmentStep(point: vec2f) -> f32 {
  let origin = vec2i(floor(point));
  let blend = fract(point);
  var sum = 0.;
  var weightSum = 0.;
  // Ignore unattached neighbors so the edge keeps its own age after interpolation.
  for (var y = 0; y < 2; y++) {
    for (var x = 0; x < 2; x++) {
      let cell = clamp(origin + vec2i(x, y), vec2i(0), vec2i(display.grid) - 1);
      let weight = mix(1. - blend.x, blend.x, f32(x)) *
                   mix(1. - blend.y, blend.y, f32(y)) * sampleAt(cell).x;
      sum += weight * growth[u32(cell.y * i32(display.grid.x) + cell.x)].y;
      weightSum += weight;
    }
  }
  return sum / max(weightSum, .001);
}

fn iceColor(point: vec2f, cell: vec4f, colors: CrystalColors) -> vec3f {
  let gradient = vec2f(
    field(point + vec2f(1, 0)).z - field(point - vec2f(1, 0)).z,
    field(point + vec2f(0, 1)).z - field(point - vec2f(0, 1)).z,
  );
  let normal = normalize(vec3f(-gradient * .65, 1.));
  let light = max(0., dot(normal, normalize(vec3f(-.35, -.6, 1.))));
  let thickness = clamp(log(1. + cell.z) * .5, 0., 1.);
  let step = attachmentStep(point);
  let lifetime = max(display.time, 1.);
  let age = clamp(1. - step / lifetime, 0., 1.);
  let bandPhase = fract(step / max(18., lifetime / 13.));
  let band = smoothstep(.09, .23, bandPhase) * (1. - smoothstep(.44, .76, bandPhase));

  var color = mix(colors.young, colors.tip, 1. - smoothstep(0., .15, age));
  color = mix(color, colors.mature, smoothstep(.14, .78, age));
  color = mix(color, colors.core, smoothstep(.72, 1., age));
  color *= .67 + .18 * light + .15 * thickness;
  return mix(color, colors.core, band * .21 + thickness * .10);
}

@fragment fn crystalFragment(vertex: Vertex) -> @location(0) vec4f {
  let short = min(display.resolution.x, display.resolution.y);
  let scale = select(short * .85 / (2. * display.framing), short / 40., display.enlarged > 0.);
  let pixel = (vertex.uv - .5) * display.resolution / scale;
  let point = vec2f(pixel.x - pixel.y / 1.7320508, pixel.y / .8660254) + floor(display.grid * .5);
  let cell = field(point);
  let colors = crystalColors(u32(display.crystalPalette));
  var color = vec3f(.009, .017, .039);
  if (display.fieldView > 0.) {
    let vapor = clamp(cell.w / max(.001, display.rho), 0., 1.);
    // The depletion field darkens the gaps between branches and the ring around the ice.
    color += vec3f(.021, .045, .092) * (.3 * vapor + .7 * smoothstep(.40, 1., vapor));
  }

  var glowNear = 0.;
  var glowFar = 0.;
  for (var i = 0u; i < 6u; i++) {
    glowNear += field(point + hexDirections[i] * .95).x;
    glowFar += field(point + hexDirections[i] * 2.3).x;
  }
  let coverage = smoothstep(.09, .88, (cell.x * 6. + glowNear) / 12.);
  color += colors.glow * (.42 * glowNear + .24 * glowFar) / 6.;
  if (coverage > 0.) {
    let rim = smoothstep(.30, .83, coverage) * (1. - smoothstep(.83, 1., coverage));
    color = mix(color, iceColor(point, cell, colors) + colors.glow * rim * .35, coverage);
  }

  if (display.enlarged > 0.) {
    let rounded = round(point);
    let center = sampleAt(vec2i(rounded));
    let delta = point - rounded;
    let distance = length(vec2f(delta.x + delta.y * .5, delta.y * .866));
    if (distance > .46) {
      color *= .3;
    }
    if (center.x < .5 && center.y > .001) {
      color = mix(color, vec3f(.9, .65, .15), .7);
    }
  }
  return vec4f(color, 1.);
}
