struct Params { values:array<vec4f,8> }
@group(0) @binding(0) var<uniform> params:Params;
@group(0) @binding(1) var<storage,read> input:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> output:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> configurations:array<vec4f>;
fn value(index:u32)->f32{return params.values[index/4u][index%4u];}
fn plane()->u32{return u32(value(0u));}
fn size()->u32{return u32(sqrt(value(0u)));}
fn indexOf(id:vec3u)->u32{return id.y*plane()+id.x;}
fn valid(id:vec3u)->bool{return id.x<plane()&&id.y<u32(value(1u));}
fn edge(id:vec3u)->bool{let column=id.x%size();let row=id.x/size();let q=i32(column)-i32(size()/2u);let r=i32(row)-i32(size()/2u);return max(max(abs(q),abs(r)),abs(q+r))>=i32(size()/2u)-1||id.y==0u||id.y==u32(value(1u))-1u;}
fn offsets()->array<i32,6>{let width=i32(size());return array<i32,6>(-1,1,-width,width,1-width,width-1);}
@compute @workgroup_size(8,8) fn planar(@builtin(global_invocation_id) id:vec3u){
 if(!valid(id)){return;}let index=indexOf(id);var state=input[index];var horizontal=0u;var vertical=0u;
 if(edge(id)){state.w=value(3u);}else if(state.x<.5){
 var pairs=array<f32,3>();
 for(var pair=0u;pair<3u;pair++){let first=input[u32(i32(index)+offsets()[pair*2u])];let second=input[u32(i32(index)+offsets()[pair*2u+1u])];pairs[pair]=select(first.w,state.w,first.x>.5)+select(second.w,state.w,second.x>.5);horizontal+=select(0u,1u,first.x>.5)+select(0u,1u,second.x>.5);}
 // Sorting opposite pairs makes roundoff invariant under all six rotations.
 if(pairs[0]>pairs[1]){let temporary=pairs[0];pairs[0]=pairs[1];pairs[1]=temporary;}
 if(pairs[1]>pairs[2]){let temporary=pairs[1];pairs[1]=pairs[2];pairs[2]=temporary;}
 if(pairs[0]>pairs[1]){let temporary=pairs[0];pairs[0]=pairs[1];pairs[1]=temporary;}
 vertical=select(0u,1u,input[index-plane()].x>.5||input[index+plane()].x>.5);state.w=((state.w+pairs[0])+pairs[1]+pairs[2])/7.;}
 configurations[index]=vec4f(f32(horizontal),f32(vertical),0.,0.);output[index]=state;
}
@compute @workgroup_size(8,8) fn vertical(@builtin(global_invocation_id) id:vec3u){
 if(!valid(id)){return;}let index=indexOf(id);var state=input[index];if(!edge(id)&&state.x<.5){let below=input[index-plane()];let above=input[index+plane()];state.w=4./7.*state.w+3./14.*(select(below.w,state.w,below.x>.5)+select(above.w,state.w,above.x>.5));}output[index]=state;
}
@compute @workgroup_size(8,8) fn drift(@builtin(global_invocation_id) id:vec3u){
 if(!valid(id)){return;}let index=indexOf(id);var state=input[index];if(!edge(id)&&state.x<.5){let below=input[index-plane()];let above=input[index+plane()];let strength=value(4u);state.w=(1.-strength*(1.-below.x))*state.w+strength*(1.-above.x)*above.w;}output[index]=state;
}
fn config(index:u32)->u32{let counts=vec2u(configurations[index].xy);if(counts.x==0u){return 0u;}return 1u+(min(counts.x,3u)-1u)*2u+counts.y;}
@compute @workgroup_size(8,8) fn freeze(@builtin(global_invocation_id) id:vec3u){
 if(!valid(id)){return;}let index=indexOf(id);var state=input[index];if(any(configurations[index].xy>vec2f(0.))){let kappa=value(12u+config(index));state.y+=(1.-kappa)*state.w;state.w*=kappa;}output[index]=state;
}
@compute @workgroup_size(8,8) fn attach(@builtin(global_invocation_id) id:vec3u){
 if(!valid(id)){return;}let index=indexOf(id);var state=input[index];let counts=configurations[index].xy;
 if(any(counts>vec2f(0.))&&(state.y>=value(5u+config(index))||(counts.x>=4.&&counts.y>0.))){state.x=1.;state.y+=state.w;state.w=0.;}output[index]=state;
}
@compute @workgroup_size(8,8) fn melt(@builtin(global_invocation_id) id:vec3u){
 if(!valid(id)){return;}let index=indexOf(id);var state=input[index];if(state.x<.5&&any(configurations[index].xy>vec2f(0.))){let mu=value(19u+config(index));state.w+=mu*state.y;state.y*=1.-mu;}output[index]=state;
}
