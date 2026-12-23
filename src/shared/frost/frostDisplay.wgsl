@fragment fn frostFragment(vertex:Vertex)->@location(0) vec4f {
 var uv=vertex.uv;if(display.screen<1.5 && display.grid.x==display.grid.y){uv=(uv-.5)*display.resolution/min(display.resolution.x,display.resolution.y)+.5;}
 let point=uv*display.grid;let cell=field(point);let phase=cell.x;let derivative=vec2f(field(point+vec2f(1,0)).x-field(point-vec2f(1,0)).x,field(point+vec2f(0,1)).x-field(point-vec2f(0,1)).x);
 var color=background(vertex.uv);if(display.vapor>0.){return vec4f(palette(clamp(cell.y/1.25,0.,1.)),1.);}
 let normal=normalize(vec3f(-derivative*3.,1.));let light=max(0.,dot(normal,normalize(vec3f(-.5,-.65,1.))));let rim=length(derivative);
 let ice=smoothstep(.02,.98,phase);let sparkle=pow(max(0.,sin(point.x*1.71+point.y*2.39)),38.)*rim*.25;
 let tint=mix(vec3f(.18,.56,.78),vec3f(.94,.985,1.),clamp(pow(phase,2.)+.07*cell.y,0.,1.))*(.55+.5*light)+vec3f(.22,.54,.8)*rim+sparkle;
 var alpha=ice*(.52+.4*phase);if(display.screen>1.5){
  // Keep the bright filaments on the frame and let the scenery show through inward.
  let fromEdge = min(min(uv.x, 1. - uv.x) * display.resolution.x / display.resolution.y, min(uv.y, 1. - uv.y));
  let edgeLight = 1. - smoothstep(.06, .31, fromEdge);
  alpha = ice * (.11 + .32 * pow(phase, 10.)) * (.24 + .76 * edgeLight);
  return vec4f(tint, alpha);
 }
 if(any(uv<vec2f(0.))||any(uv>vec2f(1.))){return vec4f(color,1.);}return vec4f(mix(color,tint,alpha),1.);
}
