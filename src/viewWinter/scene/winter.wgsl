@group(0) @binding(2) var<storage,read> sprites: array<vec2f>;
@group(0) @binding(3) var landscapeImage: texture_2d<f32>;
@group(0) @binding(4) var landscapeSampler: sampler;
fn hash(value:f32)->f32{return fract(sin(value*127.1)*43758.5453);}
// The night view is drawn once with Canvas2D (landscape.ts) and sampled here
@fragment fn landscapeFragment(vertex:Vertex)->@location(0) vec4f {
 let view=textureSample(landscapeImage,landscapeSampler,vertex.uv).rgb;
 return vec4f(select(background(vertex.uv),view,display.landscape>.5),1.);
}
@vertex fn snowVertex(@builtin(vertex_index) index:u32,@builtin(instance_index) instance:u32)->Vertex {
 let corners=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(-1,1),vec2f(1,-1),vec2f(1,1));let corner=corners[index];let seed=f32(instance);let depth=hash(seed+4.);var size = .009 + depth * depth * .035; if (instance < 5u) { size = .075 + seed * .004; }
 let angle=hash(seed+8.)*6.28+display.time*(.06+depth*.12);let rotated=vec2f(corner.x*cos(angle)-corner.y*sin(angle),corner.x*sin(angle)+corner.y*cos(angle));let center=vec2f(fract(hash(seed+1.)+sin(display.time*.12+seed)*.018),fract(hash(seed+2.)+display.time*(.008+depth*.018)));
 let point=(center-.5)*2.+rotated*size*vec2f(display.resolution.y/display.resolution.x,1.);return Vertex(vec4f(point.x,-point.y,0.,1.),corner*.5+.5,instance);
}
@fragment fn snowFragment(vertex:Vertex)->@location(0) vec4f {

 // Dendrites and stars read at small sizes. Keep the plate in the middle distance.
 let shapes = array<u32, 7>(0u, 3u, 1u, 4u, 0u, 2u, 1u);
 let sprite = select(shapes[vertex.instance % 5u], shapes[vertex.instance % 7u], vertex.instance >= 5u);
 let size=401u;let point=vertex.uv*400.;let cell=vec2u(clamp(point,vec2f(0.),vec2f(400.)));let mass=sprites[sprite*size*size+cell.y*size+cell.x];let opacity=smoothstep(.16,.70,mass.x)*display.snow;
 let shade=clamp(.35+log(1.+mass.y)*.25,0.,1.);return vec4f(mix(vec3f(.62,.76,.9),vec3f(.97,.99,1.),shade),opacity*(.55+.45*hash(f32(vertex.instance)+4.)));
}
@fragment fn frameFragment(vertex:Vertex)->@location(0) vec4f {
 let uv=vertex.uv;let border=min(min(uv.x,1.-uv.x)*display.resolution.x,min(uv.y,1.-uv.y)*display.resolution.y);let cross=min(abs(uv.x-.5)*display.resolution.x,abs(uv.y-.47)*display.resolution.y);let wood=1.-smoothstep(8.,12.,min(border,cross));let warm=exp(-(1.-uv.y)*18.);return vec4f(mix(vec3f(.035,.055,.075),vec3f(.26,.16,.09),warm),wood*display.frost);
}
