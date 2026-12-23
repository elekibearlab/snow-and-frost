struct Display { resolution: vec2f, grid: vec2f, time: f32, rho: f32, vapor: f32, enlarged: f32, screen: f32, landscape: f32, snow: f32, frost: f32, framing: f32, crystalPalette: f32 }
@group(0) @binding(0) var<uniform> display: Display;
@group(0) @binding(1) var<storage,read> state: array<vec4f>;
struct Vertex { @builtin(position) position: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) instance: u32 }
@vertex fn fullscreen(@builtin(vertex_index) index:u32)->Vertex{let point=vec2f(f32((index<<1u)&2u),f32(index&2u));return Vertex(vec4f(point*2.-1.,0.,1.),vec2f(point.x,1.-point.y),0u);}
fn sampleAt(point:vec2i)->vec4f {let bounded=vec2u(clamp(point,vec2i(0),vec2i(display.grid)-1));return state[bounded.y*u32(display.grid.x)+bounded.x];}
fn field(point:vec2f)->vec4f {let cell=vec2i(floor(point));let blend=fract(point);return mix(mix(sampleAt(cell),sampleAt(cell+vec2i(1,0)),blend.x),mix(sampleAt(cell+vec2i(0,1)),sampleAt(cell+vec2i(1,1)),blend.x),blend.y);}
fn background(uv:vec2f)->vec3f{return mix(vec3f(.009,.022,.055),vec3f(.035,.095,.17),uv.y)*(.85+.15*cos((uv.x-.5)*3.));}
