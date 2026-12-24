// Draws the frost field: lit ice over the night background, or the temperature.
// In the winter view it is a layer: bright on the window frame, faint towards the center.

const ICE_SHADOW = vec3f(.18, .56, .78);
const ICE_LIGHT = vec3f(.94, .985, 1.);
const ICE_RIM = vec3f(.22, .54, .8);
const LIGHT_DIRECTION = vec3f(-.5, -.65, 1.);
// The freezing front and the latent heat it leaves in the water around the ice.
const FRONT_GLOW = vec3f(.35, .85, 1.);
const HEAT_GLOW = vec3f(.04, .16, .36);

@fragment
fn frostFragment(vertex: Vertex) -> @location(0) vec4f {
  // The square single-crystal field is fitted to the short side instead of stretched.
  var uv = vertex.uv;
  if (!isWinter() && display.grid.x == display.grid.y) {
    uv = (uv - .5) * display.resolution / min(display.resolution.x, display.resolution.y) + .5;
  }
  let point = uv * display.grid;
  let cell = field(point);
  let phase = cell.x;
  let slope = vec2f(
    field(point + vec2f(1, 0)).x - field(point - vec2f(1, 0)).x,
    field(point + vec2f(0, 1)).x - field(point - vec2f(0, 1)).x,
  );
  let color = background(vertex.uv);
  if (display.fieldView > 0.) {
    // Temperature: dark navy is cold, white is warm (1.25 maps to white).
    return vec4f(palette(clamp(cell.y / 1.25, 0., 1.)), 1.);
  }

  // The steep sides of the ice catch the light like a relief.
  let normal = normalize(vec3f(-slope * 3., 1.));
  let light = max(0., dot(normal, normalize(LIGHT_DIRECTION)));
  let rim = length(slope);
  let ice = smoothstep(.02, .98, phase);
  let sparkle = pow(max(0., sin(point.x * 1.71 + point.y * 2.39)), 38.) * rim * .25;
  let shade = clamp(pow(phase, 2.) + .07 * cell.y, 0., 1.);
  // p(1 − p) is nonzero only where the ice is still forming, so the growing edge lights up.
  let front = 4. * phase * (1. - phase);
  let tint =
    mix(ICE_SHADOW, ICE_LIGHT, shade) * (.55 + .5 * light) + ICE_RIM * rim + sparkle + FRONT_GLOW * front * .7;

  if (isWinter()) {
    // Keep the bright filaments on the frame and let the scenery show through inward.
    let aspect = display.resolution.x / display.resolution.y;
    let fromEdge = min(min(uv.x, 1. - uv.x) * aspect, min(uv.y, 1. - uv.y));
    let edgeLight = 1. - smoothstep(.06, .31, fromEdge);
    let alpha = ice * (.11 + .32 * pow(phase, 10.)) * (.24 + .76 * edgeLight);
    return vec4f(tint, alpha);
  }
  if (any(uv < vec2f(0.)) || any(uv > vec2f(1.))) {
    return vec4f(color, 1.);
  }
  let heat = HEAT_GLOW * clamp(cell.y, 0., 1.) * (1. - ice);
  let alpha = ice * (.52 + .4 * phase);
  return vec4f(mix(color + heat, tint, alpha), 1.);
}
