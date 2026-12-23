struct Display { resolution: vec2f, grid: vec2f, time: f32, rho: f32, vapor: f32, enlarged: f32, screen: f32, landscape: f32, snow: f32, frost: f32, framing: f32 }
@group(0) @binding(0) var<uniform> display: Display;
@group(0) @binding(1) var<storage,read> state: array<vec4f>;
@group(0) @binding(2) var<storage,read> sprites: array<vec4f>;
@group(0) @binding(3) var landscapeImage: texture_2d<f32>;
@group(0) @binding(4) var landscapeSampler: sampler;
struct Vertex { @builtin(position) position: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) instance: u32 }
@vertex fn fullscreen(@builtin(vertex_index) index:u32)->Vertex{let point=vec2f(f32((index<<1u)&2u),f32(index&2u));return Vertex(vec4f(point*2.-1.,0.,1.),vec2f(point.x,1.-point.y),0u);}
fn sampleAt(point:vec2i)->vec4f {let bounded=vec2u(clamp(point,vec2i(0),vec2i(display.grid)-1));return state[bounded.y*u32(display.grid.x)+bounded.x];}
fn field(point:vec2f)->vec4f {let cell=vec2i(floor(point));let blend=fract(point);return mix(mix(sampleAt(cell),sampleAt(cell+vec2i(1,0)),blend.x),mix(sampleAt(cell+vec2i(0,1)),sampleAt(cell+vec2i(1,1)),blend.x),blend.y);}
fn palette(value:f32)->vec3f{let amount=clamp(value,0.,1.);if(amount<.35){return mix(vec3f(.008,.025,.09),vec3f(.025,.22,.55),amount/.35);}if(amount<.72){return mix(vec3f(.025,.22,.55),vec3f(.24,.73,.92),(amount-.35)/.37);}return mix(vec3f(.24,.73,.92),vec3f(.94,.99,1.),(amount-.72)/.28);}
fn background(uv:vec2f)->vec3f{return mix(vec3f(.009,.022,.055),vec3f(.035,.095,.17),uv.y)*(.85+.15*cos((uv.x-.5)*3.));}
fn crystalColor(point:vec2f)->vec4f {
 let cell=field(point);let gradient=vec2f(field(point+vec2f(1,0)).z-field(point-vec2f(1,0)).z,field(point+vec2f(0,1)).z-field(point-vec2f(0,1)).z);
 let normal=normalize(vec3f(-gradient*.8,1.));let light=max(0.,dot(normal,normalize(vec3f(-.45,-.65,1.))));
 let mass=clamp(.48+.30*log(1.+cell.z)+.12*cell.y,0.,.98);let rim=clamp(length(gradient)*.18,0.,.25);
 var coverage=cell.x*2.;for(var direction=0u;direction<6u;direction++){let angle=f32(direction)*1.04719755;coverage+=field(point+vec2f(cos(angle),sin(angle))*.55).x;}let alpha=smoothstep(.15,.85,coverage/8.);return vec4f(palette(mass)*(.5+.65*light)+vec3f(.2,.45,.65)*rim,alpha);
}
@fragment fn crystalFragment(vertex:Vertex)->@location(0) vec4f {
 let short=min(display.resolution.x,display.resolution.y);let scale=short*.85/(2.*display.framing);var pixel=(vertex.uv-.5)*display.resolution/scale;
 if(display.enlarged>0.){pixel=(vertex.uv-.5)*display.resolution/(short/40.);}
 let point=vec2f(pixel.x-pixel.y/1.7320508,pixel.y/.8660254)+floor(display.grid*.5);
 let crystal=crystalColor(point);var color=background(vertex.uv);let cell=field(point);
 if(display.vapor>0.){let fraction=clamp(cell.w/max(.001,display.rho),0.,1.);let mapped=select(.5*sqrt(fraction/.7),.5+.5*(fraction-.7)/.3,fraction>=.7);color=palette(mapped)*.75;}
 var glow=0.;for(var direction=0u;direction<6u;direction++){let angle=f32(direction)*1.04719755;glow+=field(point+vec2f(cos(angle),sin(angle))*1.2).x/6.;}
 color+=vec3f(.03,.14,.22)*glow*(1.-crystal.a);color=mix(color,crystal.rgb,crystal.a);
 if(display.enlarged>0.){let rounded=round(point);let center=sampleAt(vec2i(rounded));let distance=length(vec2f(point.x-rounded.x+(point.y-rounded.y)*.5,(point.y-rounded.y)*.866));if(distance>.46){color*=.3;}if(center.x<.5 && center.y>0.001){color=mix(color,vec3f(.9,.65,.15),.7);}}
 return vec4f(color,1.);
}
@fragment fn frostFragment(vertex:Vertex)->@location(0) vec4f {
 var uv=vertex.uv;if(display.screen<1.5 && display.grid.x==display.grid.y){uv=(uv-.5)*display.resolution/min(display.resolution.x,display.resolution.y)+.5;}
 let point=uv*display.grid;let cell=field(point);let phase=cell.x;let derivative=vec2f(field(point+vec2f(1,0)).x-field(point-vec2f(1,0)).x,field(point+vec2f(0,1)).x-field(point-vec2f(0,1)).x);
 var color=background(vertex.uv);if(display.vapor>0.){return vec4f(palette(clamp(cell.y/1.25,0.,1.)),1.);}
 let normal=normalize(vec3f(-derivative*3.,1.));let light=max(0.,dot(normal,normalize(vec3f(-.5,-.65,1.))));let rim=length(derivative);
 let ice=smoothstep(.02,.98,phase);let sparkle=pow(max(0.,sin(point.x*1.71+point.y*2.39)),38.)*rim*.25;
 let tint=mix(vec3f(.18,.56,.78),vec3f(.94,.985,1.),clamp(pow(phase,2.)+.07*cell.y,0.,1.))*(.55+.5*light)+vec3f(.22,.54,.8)*rim+sparkle;
 var alpha=ice*(.52+.4*phase);if(display.screen>1.5){alpha=ice*(.16+.42*pow(phase,12.));return vec4f(tint,alpha*.92*display.frost);}
 if(any(uv<vec2f(0.))||any(uv>vec2f(1.))){return vec4f(color,1.);}return vec4f(mix(color,tint,alpha),1.);
}
fn hash(value:f32)->f32{return fract(sin(value*127.1)*43758.5453);}
// The night view is drawn once with Canvas2D (WinterView.ts drawLandscape) and sampled here
@fragment fn landscapeFragment(vertex:Vertex)->@location(0) vec4f {
 let view=textureSample(landscapeImage,landscapeSampler,vertex.uv).rgb;
 return vec4f(select(background(vertex.uv),view,display.landscape>.5),1.);
}
@vertex fn snowVertex(@builtin(vertex_index) index:u32,@builtin(instance_index) instance:u32)->Vertex {
 let corners=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(-1,1),vec2f(1,-1),vec2f(1,1));let corner=corners[index];let seed=f32(instance);let depth=hash(seed+4.);var size=.008+depth*depth*.06;if(instance<6u){size=.065+seed*.003;}
 let angle=hash(seed+8.)*6.28+display.time*(.06+depth*.12);let rotated=vec2f(corner.x*cos(angle)-corner.y*sin(angle),corner.x*sin(angle)+corner.y*cos(angle));let center=vec2f(fract(hash(seed+1.)+sin(display.time*.12+seed)*.018),fract(hash(seed+2.)+display.time*(.008+depth*.018)));
 let point=(center-.5)*2.+rotated*size*vec2f(display.resolution.y/display.resolution.x,1.);return Vertex(vec4f(point.x,-point.y,0.,1.),corner*.5+.5,instance);
}
@fragment fn snowFragment(vertex:Vertex)->@location(0) vec4f {
 let sprite=vertex.instance%5u;let size=401u;let point=vertex.uv*400.;let cell=vec2u(clamp(point,vec2f(0.),vec2f(400.)));let mass=sprites[sprite*size*size+cell.y*size+cell.x];let opacity=smoothstep(.08,.8,mass.x)*display.snow;
 let shade=clamp(.35+log(1.+mass.z)*.25,0.,1.);return vec4f(mix(vec3f(.62,.76,.9),vec3f(.97,.99,1.),shade),opacity*(.55+.45*hash(f32(vertex.instance)+4.)));
}
@fragment fn frameFragment(vertex:Vertex)->@location(0) vec4f {
 let uv=vertex.uv;let border=min(min(uv.x,1.-uv.x)*display.resolution.x,min(uv.y,1.-uv.y)*display.resolution.y);let cross=min(abs(uv.x-.5)*display.resolution.x,abs(uv.y-.47)*display.resolution.y);let wood=1.-smoothstep(8.,12.,min(border,cross));let warm=exp(-(1.-uv.y)*18.);return vec4f(mix(vec3f(.035,.055,.075),vec3f(.26,.16,.09),warm),wood*display.frost);
}
