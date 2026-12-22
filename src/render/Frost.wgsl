struct Params { dimensions: vec3f, spacing: f32, timestep: f32, tau: f32, epsilon: f32, delta: f32, symmetry: f32, alpha: f32, gamma: f32, equilibrium: f32, latentHeat: f32, noise: f32 }
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage,read> input: array<vec4f>;
@group(0) @binding(2) var<storage,read_write> output: array<vec4f>;
@group(0) @binding(3) var<storage,read_write> fluxes: array<vec4f>;
fn indexAt(point: vec2i)->u32 {let bounded=vec2u(clamp(point,vec2i(0),vec2i(params.dimensions.xy)-1));return bounded.y*u32(params.dimensions.x)+bounded.x;}
fn sampleAt(point:vec2i)->vec4f{return input[indexAt(point)];}
fn gradient(point:vec2i)->vec2f{return vec2f(sampleAt(point+vec2i(1,0)).x-sampleAt(point-vec2i(1,0)).x,sampleAt(point+vec2i(0,1)).x-sampleAt(point-vec2i(0,1)).x)/(2.*params.spacing);}
fn noiseAt(index:u32)->f32 {var value=index^((u32(params.dimensions.z)+1u)*747796405u);value=(value^(value>>16u))*2246822519u;value=(value^(value>>13u))*3266489917u;return f32(value^(value>>16u))/4294967296.;}
fn angleAt(derivative:vec2f)->f32 {if(all(derivative==vec2f(0.))){return 0.;}return atan2(derivative.y,derivative.x);}
@compute @workgroup_size(8,8) fn flux(@builtin(global_invocation_id) id:vec3u){
 if(any(id.xy>=vec2u(params.dimensions.xy))){return;}let point=vec2i(id.xy);let index=indexAt(point);let state=input[index];let derivative=gradient(point);
 let argument=params.symmetry*(angleAt(derivative)-state.z);let epsilon=params.epsilon*(1.+params.delta*cos(argument));let angular=-params.epsilon*params.delta*params.symmetry*sin(argument);
 fluxes[index]=vec4f(epsilon*epsilon*derivative+epsilon*angular*vec2f(-derivative.y,derivative.x),0.,0.);
}
@compute @workgroup_size(8,8) fn evolve(@builtin(global_invocation_id) id:vec3u){
 if(any(id.xy>=vec2u(params.dimensions.xy))){return;}let point=vec2i(id.xy);let index=indexAt(point);let state=input[index];
 let left=sampleAt(point-vec2i(1,0));let right=sampleAt(point+vec2i(1,0));let down=sampleAt(point-vec2i(0,1));let up=sampleAt(point+vec2i(0,1));
 let epsilon=params.epsilon*(1.+params.delta*cos(params.symmetry*(angleAt(gradient(point))-state.z)));
 let spacingSquared=params.spacing*params.spacing;
 let isotropic=epsilon*epsilon*(left.x+right.x+up.x+down.x-4.*state.x)/spacingSquared;
 let divergence=(fluxes[indexAt(point+vec2i(1,0))].x-fluxes[indexAt(point-vec2i(1,0))].x+fluxes[indexAt(point+vec2i(0,1))].y-fluxes[indexAt(point-vec2i(0,1))].y)/(2.*params.spacing);
 let central=epsilon*epsilon*(sampleAt(point+vec2i(2,0)).x+sampleAt(point-vec2i(2,0)).x+sampleAt(point+vec2i(0,2)).x+sampleAt(point-vec2i(0,2)).x-4.*state.x)/(4.*spacingSquared);
 let driving=params.alpha/3.141592653589793*atan(params.gamma*(params.equilibrium-state.y));
 let reaction=state.x*(1.-state.x)*(state.x-.5+driving)+params.noise*state.x*(1.-state.x)*(noiseAt(index)-.5);
 let phase=clamp(state.x+params.timestep/params.tau*(isotropic+divergence-central+reaction),0.,1.);
 let temperature=state.y+params.timestep*(left.y+right.y+down.y+up.y-4.*state.y)/spacingSquared+params.latentHeat*(phase-state.x);
 output[index]=vec4f(phase,temperature,state.z,1.);
}
