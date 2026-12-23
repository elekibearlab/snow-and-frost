import {
  createFrost,
  type FrostMode,
  type FrostParameters,
  type FrostState,
} from '../../src/core/frost';

const vertexSource = `#version 300 es
void main(){ vec2 position=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(position*2.-1.,0.,1.); }`;
const commonSource = `
precision highp float;
precision highp int;
uniform sampler2D stateTexture;
uniform sampler2D fluxTexture;
uniform float spacing, timestep, tau, epsilonMean, delta, symmetry, alpha, gamma, equilibrium, latentHeat, noiseAmplitude;
uniform uint stepNumber;
out vec4 result;
ivec2 bounded(ivec2 point){return clamp(point,ivec2(0),textureSize(stateTexture,0)-1);}
vec4 sampleState(ivec2 point){return texelFetch(stateTexture,bounded(point),0);}
vec2 gradient(ivec2 point){return vec2(sampleState(point+ivec2(1,0)).r-sampleState(point-ivec2(1,0)).r,sampleState(point+ivec2(0,1)).r-sampleState(point-ivec2(0,1)).r)/(2.*spacing);}
float noiseAt(uint index){uint value=index^((stepNumber+1u)*747796405u);value=(value^(value>>16u))*2246822519u;value=(value^(value>>13u))*3266489917u;return float(value^(value>>16u))/4294967296.;}
`;
const fluxSource = `#version 300 es
${commonSource}
void main(){
 ivec2 point=ivec2(gl_FragCoord.xy);vec4 state=sampleState(point);vec2 derivative=gradient(point);
 float angle=(length(derivative)==0.)?0.:atan(derivative.y,derivative.x);
 float argument=symmetry*(angle-state.b);
 float epsilon=epsilonMean*(1.+delta*cos(argument));
 float angularDerivative=-epsilonMean*delta*symmetry*sin(argument);
 vec2 flux=epsilon*epsilon*derivative+epsilon*angularDerivative*vec2(-derivative.y,derivative.x);
 result=vec4(flux,0.,1.);
}`;
const stepSource = `#version 300 es
${commonSource}
vec2 sampleFlux(ivec2 point){return texelFetch(fluxTexture,bounded(point),0).rg;}
void main(){
 ivec2 point=ivec2(gl_FragCoord.xy);vec4 state=sampleState(point);
 vec4 left=sampleState(point-ivec2(1,0)),right=sampleState(point+ivec2(1,0)),down=sampleState(point-ivec2(0,1)),up=sampleState(point+ivec2(0,1));
 vec2 derivative=gradient(point);
 float angle=(length(derivative)==0.)?0.:atan(derivative.y,derivative.x);
 float epsilon=epsilonMean*(1.+delta*cos(symmetry*(angle-state.b)));
 float isotropic=epsilon*epsilon*(left.r+right.r+up.r+down.r-4.*state.r)/(spacing*spacing);
 float divergence=(sampleFlux(point+ivec2(1,0)).r-sampleFlux(point-ivec2(1,0)).r+sampleFlux(point+ivec2(0,1)).g-sampleFlux(point-ivec2(0,1)).g)/(2.*spacing);
 float centralIsotropic=epsilon*epsilon*(sampleState(point+ivec2(2,0)).r+sampleState(point-ivec2(2,0)).r+sampleState(point+ivec2(0,2)).r+sampleState(point-ivec2(0,2)).r-4.*state.r)/(4.*spacing*spacing);
 float driving=(alpha/3.141592653589793)*atan(gamma*(equilibrium-state.g));
 uint index=uint(point.y*textureSize(stateTexture,0).x+point.x);
 float reaction=state.r*(1.-state.r)*(state.r-.5+driving)+noiseAmplitude*state.r*(1.-state.r)*(noiseAt(index)-.5);
 float nextPhase=clamp(state.r+timestep/tau*(isotropic+divergence-centralIsotropic+reaction),0.,1.);
 float nextTemperature=state.g+timestep*(left.g+right.g+up.g+down.g-4.*state.g)/(spacing*spacing)+latentHeat*(nextPhase-state.r);
 result=vec4(nextPhase,nextTemperature,state.b,1.);
}`;
const displaySource = `#version 300 es
precision highp float;
uniform sampler2D stateTexture;
uniform int temperatureView;
uniform int winterView;
out vec4 result;
void main(){
 vec2 uv=gl_FragCoord.xy/vec2(textureSize(stateTexture,0));
 vec4 state=texture(stateTexture,uv);
 if(temperatureView==1){float heat=clamp(state.g/1.25,0.,1.);result=vec4(mix(vec3(.025,.10,.24),vec3(1.,.57,.24),heat),1.);}
 else{float ice=smoothstep(.02,.98,state.r);vec2 gradient=vec2(dFdx(state.r),dFdy(state.r));float rim=clamp(length(gradient)*1.4,0.,.18);result=vec4(vec3(.92,.975,1.)+rim*.2,(winterView==1 ? ice*(.16+.42*pow(state.r,12.))+rim*.12 : ice*(.52+.40*state.r)+rim*.22));}
}`;

export class FrostGpu {
  readonly canvas: HTMLCanvasElement;
  private readonly context: WebGL2RenderingContext;
  private readonly textures: WebGLTexture[] = [];
  private readonly framebuffer: WebGLFramebuffer;
  private readonly fluxProgram: WebGLProgram;
  private readonly stepProgram: WebGLProgram;
  private readonly displayProgram: WebGLProgram;
  private current = 0;
  steps = 0;
  constructor(
    readonly size: number,
    mode: FrostMode,
    public parameters: FrostParameters,
    initial?: FrostState,
    readonly height = size,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = height;
    const context = this.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
    });
    if (!context || !context.getExtension('EXT_color_buffer_float')) {
      throw new Error('WebGL2 + EXT_color_buffer_float required');
    }
    this.context = context;
    this.framebuffer = context.createFramebuffer()!;
    this.fluxProgram = this.program(fluxSource);
    this.stepProgram = this.program(stepSource);
    this.displayProgram = this.program(displaySource);
    const state = initial ?? createFrost(size, mode, 19, height);
    this.steps = state.steps;
    const data = new Float32Array(size * height * 4);
    for (let index = 0; index < size * height; index++) {
      data[index * 4] = state.phase[index];
      data[index * 4 + 1] = state.temperature[index];
      data[index * 4 + 2] = state.orientation[index];
      data[index * 4 + 3] = 1;
    }
    for (let index = 0; index < 3; index++) {
      const texture = context.createTexture()!;
      this.textures.push(texture);
      context.bindTexture(context.TEXTURE_2D, texture);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
      context.texImage2D(
        context.TEXTURE_2D,
        0,
        context.RGBA32F,
        size,
        height,
        0,
        context.RGBA,
        context.FLOAT,
        index < 2 ? data : null,
      );
    }
    context.disable(context.BLEND);
    context.viewport(0, 0, size, height);
  }
  private program(fragmentSource: string) {
    const context = this.context;
    const program = context.createProgram()!;
    for (const [type, source] of [
      [context.VERTEX_SHADER, vertexSource],
      [context.FRAGMENT_SHADER, fragmentSource],
    ] as const) {
      const shader = context.createShader(type)!;
      context.shaderSource(shader, source);
      context.compileShader(shader);
      if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
        throw new Error(context.getShaderInfoLog(shader) ?? 'Shader compilation failed');
      }
      context.attachShader(program, shader);
      context.deleteShader(shader);
    }
    context.linkProgram(program);
    if (!context.getProgramParameter(program, context.LINK_STATUS)) {
      throw new Error(context.getProgramInfoLog(program) ?? 'Shader link failed');
    }
    return program;
  }
  private draw(program: WebGLProgram, target: WebGLTexture | null) {
    const context = this.context;
    context.useProgram(program);
    context.bindFramebuffer(context.FRAMEBUFFER, target ? this.framebuffer : null);
    if (target) {
      context.framebufferTexture2D(
        context.FRAMEBUFFER,
        context.COLOR_ATTACHMENT0,
        context.TEXTURE_2D,
        target,
        0,
      );
      if (context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE) {
        throw new Error('Incomplete float framebuffer');
      }
    }
    context.activeTexture(context.TEXTURE0);
    context.bindTexture(context.TEXTURE_2D, this.textures[this.current]);
    context.uniform1i(context.getUniformLocation(program, 'stateTexture'), 0);
    context.activeTexture(context.TEXTURE1);
    context.bindTexture(context.TEXTURE_2D, this.textures[2]);
    context.uniform1i(context.getUniformLocation(program, 'fluxTexture'), 1);
    const parameters = {
      ...this.parameters,
      epsilonMean: this.parameters.epsilon,
      noiseAmplitude: this.parameters.noise,
    };
    for (const [name, value] of Object.entries(parameters)) {
      context.uniform1f(context.getUniformLocation(program, name), value);
    }
    context.uniform1ui(context.getUniformLocation(program, 'stepNumber'), this.steps);
    context.drawArrays(context.TRIANGLES, 0, 3);
  }
  step(count = 1) {
    for (let iteration = 0; iteration < count; iteration++) {
      this.draw(this.fluxProgram, this.textures[2]);
      this.draw(this.stepProgram, this.textures[1 - this.current]);
      this.current = 1 - this.current;
      this.steps++;
    }
  }
  render(temperature = false, winter = false) {
    const context = this.context;
    context.useProgram(this.displayProgram);
    context.uniform1i(
      context.getUniformLocation(this.displayProgram, 'temperatureView'),
      temperature ? 1 : 0,
    );
    context.uniform1i(
      context.getUniformLocation(this.displayProgram, 'winterView'),
      winter ? 1 : 0,
    );
    this.draw(this.displayProgram, null);
    return this.canvas;
  }
  read(): FrostState {
    const context = this.context;
    context.bindFramebuffer(context.FRAMEBUFFER, this.framebuffer);
    context.framebufferTexture2D(
      context.FRAMEBUFFER,
      context.COLOR_ATTACHMENT0,
      context.TEXTURE_2D,
      this.textures[this.current],
      0,
    );
    const data = new Float32Array(this.size * this.height * 4);
    context.readPixels(0, 0, this.size, this.height, context.RGBA, context.FLOAT, data);
    const phase = new Float32Array(this.size * this.height),
      temperature = phase.slice(),
      orientation = phase.slice();
    for (let index = 0; index < phase.length; index++) {
      phase[index] = data[4 * index];
      temperature[index] = data[4 * index + 1];
      orientation[index] = data[4 * index + 2];
    }
    return {
      size: this.size,
      height: this.height,
      phase,
      temperature,
      orientation,
      steps: this.steps,
    };
  }
  dispose() {
    const context = this.context;
    for (const texture of this.textures) {
      context.deleteTexture(texture);
    }
    for (const program of [this.fluxProgram, this.stepProgram, this.displayProgram]) {
      context.deleteProgram(program);
    }
    context.deleteFramebuffer(this.framebuffer);
    context.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
