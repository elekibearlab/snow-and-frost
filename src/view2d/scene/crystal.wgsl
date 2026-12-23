fn crystalColor(point:vec2f)->vec4f {
 let cell=field(point);let gradient=vec2f(field(point+vec2f(1,0)).z-field(point-vec2f(1,0)).z,field(point+vec2f(0,1)).z-field(point-vec2f(0,1)).z);
 let normal=normalize(vec3f(-gradient*.8,1.));let light=max(0.,dot(normal,normalize(vec3f(-.45,-.65,1.))));

 // Log compression exposes thicker inner ridges without clipping thinner branches to white.
 let thickness = clamp(.19 + .38 * log(1. + cell.z) + .05 * cell.y, 0., 1.);
 let rim = clamp(length(gradient) * .26, 0., .28);
 let specular = pow(max(0., dot(normal, normalize(vec3f(-.24, -.34, 1.)))), 14.) * thickness * .19;

 var coverage=cell.x*2.;for(var direction=0u;direction<6u;direction++){let angle=f32(direction)*1.04719755;coverage+=field(point+vec2f(cos(angle),sin(angle))*.55).x;}let alpha=smoothstep(.15,.85,coverage/8.);return vec4f(palette(thickness) * (.64 + .62 * light) + vec3f(.16, .52, .85) * rim + vec3f(.7, .91, 1.) * specular,alpha);
}
@fragment fn crystalFragment(vertex:Vertex)->@location(0) vec4f {
 let short=min(display.resolution.x,display.resolution.y);let scale=short*.85/(2.*display.framing);var pixel=(vertex.uv-.5)*display.resolution/scale;
 if(display.enlarged>0.){pixel=(vertex.uv-.5)*display.resolution/(short/40.);}
 let point=vec2f(pixel.x-pixel.y/1.7320508,pixel.y/.8660254)+floor(display.grid*.5);
 let crystal=crystalColor(point);var color=background(vertex.uv);let cell=field(point);
 if(display.vapor>0.){let fraction=clamp(cell.w/max(.001,display.rho),0.,1.);let mapped=select(.5*sqrt(fraction/.7),.5+.5*(fraction-.7)/.3,fraction>=.7);color=palette(mapped)*.75;}
 var glow=0.;for(var direction=0u;direction<6u;direction++){let angle=f32(direction)*1.04719755;glow+=field(point+vec2f(cos(angle),sin(angle))*1.2).x/6.;}
 color+=vec3f(.035,.18,.34)*glow*(1.-crystal.a);color=mix(color,crystal.rgb,crystal.a);
 if(display.enlarged>0.){let rounded=round(point);let center=sampleAt(vec2i(rounded));let distance=length(vec2f(point.x-rounded.x+(point.y-rounded.y)*.5,(point.y-rounded.y)*.866));if(distance>.46){color*=.3;}if(center.x<.5 && center.y>0.001){color=mix(color,vec3f(.9,.65,.15),.7);}}
 return vec4f(color,1.);
}
