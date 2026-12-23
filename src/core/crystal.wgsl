struct Params { dimensions: vec3f, rho: f32, beta: f32, alpha: f32, theta: f32, kappa: f32, mu: f32, gamma: f32, sigma: f32 }
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage,read> input: array<vec4f>;
@group(0) @binding(2) var<storage,read_write> output: array<vec4f>;
@group(0) @binding(3) var<storage,read_write> cellInfo: array<vec2f>; // Neighbor count, first attachment step
fn noise(index: u32) -> f32 {
 var value = index ^ ((u32(params.dimensions.z)+1u)*747796405u);
 value=(value^(value>>16u))*2246822519u; value=(value^(value>>13u))*3266489917u;
 return f32(value^(value>>16u))/4294967296.;
}
fn offsets() -> array<i32,6> {let size=i32(params.dimensions.x);return array<i32,6>(-1,1,-size,size,1-size,size-1);}
fn edge(point: vec2u) -> bool {
 let size=i32(params.dimensions.x);let center=size/2;let axial=vec2i(point)-vec2i(center);
 return point.x==0u || point.y==0u || point.x==u32(size-1) || point.y==u32(size-1) || max(max(abs(axial.x),abs(axial.y)),abs(axial.x+axial.y))>=center-1;
}
@compute @workgroup_size(8,8) fn diffuse(@builtin(global_invocation_id) id: vec3u) {
 let point=id.xy;let size=u32(params.dimensions.x);if(any(point>=vec2u(size))){return;}
 let index=point.y*size+point.x;var state=input[index];var neighbors=0.;
 if(edge(point)){state.w=params.rho;}else if(state.x>0.){state.w=0.;}else{
 var total=state.w;for(var direction=0u;direction<6u;direction++) {let neighbor=input[u32(i32(index)+offsets()[direction])];total+=select(neighbor.w,state.w,neighbor.x>0.);neighbors+=select(0.,1.,neighbor.x>0.);}
 state.w=total/7.;}
 cellInfo[index].x=neighbors;output[index]=state;
}
@compute @workgroup_size(8,8) fn freeze(@builtin(global_invocation_id) id: vec3u) {
 let size=u32(params.dimensions.x);if(any(id.xy>=vec2u(size))){return;}let index=id.y*size+id.x;var state=input[index];
 if(cellInfo[index].x>0.){state.y+=(1.-params.kappa)*state.w;state.z+=params.kappa*state.w;state.w=0.;}output[index]=state;
}
@compute @workgroup_size(8,8) fn attach(@builtin(global_invocation_id) id: vec3u) {
 let size=u32(params.dimensions.x);if(any(id.xy>=vec2u(size))){return;}let index=id.y*size+id.x;var state=input[index];let neighbors=cellInfo[index].x;
 if(neighbors>0.){var total=state.w;for(var direction=0u;direction<6u;direction++){total+=input[u32(i32(index)+offsets()[direction])].w;}
 if(neighbors>=4. || (neighbors<=2. && state.y>=params.beta) || (neighbors==3. && (state.y>=1. || (state.y>=params.alpha && total<params.theta)))){
  if(state.x==0.){cellInfo[index].y=params.dimensions.z+1.;}
  state.x=1.;state.z+=state.y;state.y=0.;
 }}
 output[index]=state;
}
@compute @workgroup_size(8,8) fn melt(@builtin(global_invocation_id) id: vec3u) {
 let size=u32(params.dimensions.x);if(any(id.xy>=vec2u(size))){return;}let index=id.y*size+id.x;var state=input[index];
 if(cellInfo[index].x>0. && state.x==0.){state.w+=params.mu*state.y+params.gamma*state.z;state.y*=1.-params.mu;state.z*=1.-params.gamma;}
 state.w*=1.+select(-params.sigma,params.sigma,noise(index)>=.5);
 if(id.x==0u || id.y==0u || id.x==size-1u || id.y==size-1u){state.w=params.rho;}
 output[index]=state;
}
