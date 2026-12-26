/**
 * WebGL2 renderer. Three passes at low internal resolution, then a pixel-exact upscale:
 *   1. surfaces: colour + height, and normals (sprites today are shapes; later, pixel art)
 *   2. light:    flashlight with ray-marched shadows, point lights, moonlight, layered fog
 *   3. present:  nearest-neighbour upscale to the screen
 */
export interface Light { x: number; y: number; radius: number; r: number; g: number; b: number }
export interface Flashlight { x: number; y: number; angle: number }

const FLOATS = 12;
const MAX_SHAPES = 1500;
const MAX_LIGHTS = 8;

const VS_FULL = `#version 300 es
out vec2 uv;
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0,1); }`;

const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;

const FS_GROUND = `#version 300 es
precision highp float; in vec2 uv;
layout(location=0) out vec4 surf; layout(location=1) out vec4 norm;
uniform vec2 uRes,uCam,uWorld; uniform sampler2D uDecals;
${NOISE}
float h(vec2 w){ return noise(w*.09)*.6+noise(w*.31)*.4; }
void main(){
  vec2 w=uCam+vec2(uv.x,1.-uv.y)*uRes; w=floor(w);
  float a=h(w), m=smoothstep(.42,.6,noise(w*.012));
  vec3 c=mix(vec3(.21,.17,.13),vec3(.13,.17,.11),m)*(.6+.8*a);
  vec4 d=texture(uDecals,w/uWorld); c=mix(c,d.rgb/max(d.a,.01),d.a);
  vec2 n=vec2(h(w+vec2(1,0))-a,h(w+vec2(0,1))-a)*-2.2;
  surf=vec4(c,0.); norm=vec4(n*.5+.5,d.a*.8,1.);
}`;

const VS_SHAPE = `#version 300 es
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aMisc; layout(location=2) in vec4 aCol;
uniform vec2 uRes; out vec2 q; out vec4 col; flat out vec4 misc;
void main(){
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c; col=aCol; misc=aMisc;
  float s=sin(aMisc.x),k=cos(aMisc.x); vec2 p=c*aPos.zw; p=vec2(p.x*k-p.y*s,p.x*s+p.y*k)+aPos.xy;
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0,1);
}`;

const FS_SHAPE = `#version 300 es
precision highp float; in vec2 q; in vec4 col; flat in vec4 misc;
layout(location=0) out vec4 surf; layout(location=1) out vec4 norm;
void main(){
  vec2 n; float e;
  if(misc.y<.5){ float r=length(q); if(r>1.) discard; n=q*r; e=r; }
  else { vec2 a=abs(q); n=sign(q)*smoothstep(.7,1.,a); e=max(a.x,a.y); }
  float s=sin(misc.x),k=cos(misc.x); n=vec2(n.x*k-n.y*s,n.x*s+n.y*k)*.9;
  float g=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9,78.2)))*43758.5);
  surf=vec4(col.rgb*(.88+.2*g)*(e>.88?.55:1.),misc.z); norm=vec4(n*.5+.5,col.a,1.);
}`;

const FS_DECAL = `#version 300 es
precision highp float; in vec2 q; in vec4 col; flat in vec4 misc; out vec4 o;
void main(){ if(length(q)>1.) discard; o=vec4(col.rgb*.85,.85); }`;

const FS_LIGHT = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D uSurf,uNorm; uniform vec2 uRes,uCam; uniform vec3 uFlash; uniform float uTime;
uniform int uCount; uniform vec4 uL[${MAX_LIGHTS}]; uniform vec3 uLC[${MAX_LIGHTS}];
${NOISE}
void main(){
  vec2 p=vec2(uv.x,1.-uv.y)*uRes; p=floor(p)+.5;
  vec4 s=texture(uSurf,uv); vec3 nm=texture(uNorm,uv).xyz; float h=s.a*128.;
  vec3 N=vec3(nm.xy*2.-1.,0.); N.z=sqrt(max(.05,1.-dot(N.xy,N.xy)));
  vec2 w=p+uCam; float t=uTime;
  float fog=noise(w*.007+vec2(t*.05,t*.02))*.6+noise(w*.021-vec2(t*.07,0))*.4; fog=smoothstep(.28,.8,fog);
  vec3 c=s.rgb*vec3(.22,.31,.40)*(.35+.65*max(0.,dot(N,normalize(vec3(-.5,-.6,.6)))));
  // flashlight
  vec2 d=uFlash.xy-p; float dist=length(d)+.001; vec2 dir=d/dist;
  float off=acos(clamp(dot(-dir,vec2(cos(uFlash.z),sin(uFlash.z))),-1.,1.));
  float cone=smoothstep(.52,.34,off)*smoothstep(560.,60.,dist);
  float lit=0., air=0.;
  if(cone>.002){
    lit=1.; air=1.; const float LZ=34.;
    float j=hash(p)*.8;
    for(int i=0;i<30;i++){
      float k=(float(i)+j)/30.; if(dist*(1.-k)<22.) break;
      vec2 sp=p+d*k; float oh=texture(uSurf,vec2(sp.x/uRes.x,1.-sp.y/uRes.y)).a*128.;
      if(dist*k>5. && oh>mix(h,LZ,k)+3.) lit=min(lit,.0);
      if(oh>30.) air=min(air,.15);
    }
    float nl=max(0.,dot(N,normalize(vec3(d,30.))));
    float spec=pow(max(0.,dot(N,normalize(vec3(dir,1.6)))),30.)*nm.z;
    c+=cone*lit*(s.rgb*nl*4.2+spec*.7)*vec3(1.,.88,.66);
  }
  float spill=exp(-dist*dist/2600.); c+=s.rgb*spill*.9*vec3(1.,.85,.65);
  for(int i=0;i<uCount;i++){
    vec2 e=uL[i].xy-p; float a=max(0.,1.-length(e)/uL[i].z); 
    c+=s.rgb*a*a*max(0.,dot(N,normalize(vec3(e,40.))))*uLC[i]*2.4+uLC[i]*a*a*fog*.10;
  }
  c=c*(1.-.35*fog)+fog*vec3(.026,.034,.040);
  c+=cone*air*(.03+.13*fog)*vec3(1.,.92,.76);
  c=c/(c+.62)*1.5; c=pow(max(c,0.),vec3(.78));
  float v=length((uv-.5)*vec2(1.,.8)); o=vec4(c*(1.-v*v*.9),1.);
}`;

const FS_COPY = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D uSurf; void main(){ o=vec4(texture(uSurf,uv).rgb,1.); }`;

export class Renderer {
  width = 0;
  height = 0;
  lost = false;
  private gl: WebGL2RenderingContext;
  private prog!: Record<'ground' | 'shape' | 'decal' | 'light' | 'copy', { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }>;
  private data = new Float32Array(MAX_SHAPES * FLOATS);
  private count = 0;
  private stamps: number[] = [];
  private buf!: WebGLBuffer;
  private vaoShapes!: WebGLVertexArrayObject;
  private vaoEmpty!: WebGLVertexArrayObject;
  private surf!: WebGLTexture;
  private norm!: WebGLTexture;
  private lit!: WebGLTexture;
  private decals!: WebGLTexture;
  private fbSurf!: WebGLFramebuffer;
  private fbLit!: WebGLFramebuffer;
  private fbDecals!: WebGLFramebuffer;
  private lp = new Float32Array(MAX_LIGHTS * 4);
  private lc = new Float32Array(MAX_LIGHTS * 3);

  constructor(private canvas: HTMLCanvasElement, private world: { w: number; h: number }) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This device does not support WebGL 2.');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.setup(); this.resize(true); this.lost = false; });
    this.setup();
    this.resize(true);
  }

  private setup() {
    const gl = this.gl;
    const make = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader error');
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'link error');
      const cache = new Map<string, WebGLUniformLocation | null>();
      return { p, u: (n: string) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)!; } };
    };
    this.prog = {
      ground: make(VS_FULL, FS_GROUND), shape: make(VS_SHAPE, FS_SHAPE), decal: make(VS_SHAPE, FS_DECAL),
      light: make(VS_FULL, FS_LIGHT), copy: make(VS_FULL, FS_COPY),
    };
    this.vaoEmpty = gl.createVertexArray()!;
    this.vaoShapes = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoShapes);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    this.decals = this.texture(this.world.w, this.world.h, gl.LINEAR);
    this.fbDecals = this.target(this.decals);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  private texture(w: number, h: number, filter: number) {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  private target(...tex: WebGLTexture[]) {
    const gl = this.gl, fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return fb;
  }

  /** One game pixel per CSS pixel: 874 x 402 on an iPhone 17, shown at exactly 3x. */
  resize(force = false) {
    const w = Math.max(2, Math.round(innerWidth)), h = Math.max(2, Math.round(innerHeight));
    if (!force && w === this.width && h === this.height) return;
    const gl = this.gl;
    if (this.surf) {
      for (const t of [this.surf, this.norm, this.lit]) gl.deleteTexture(t);
      for (const f of [this.fbSurf, this.fbLit]) gl.deleteFramebuffer(f);
    }
    this.width = w;
    this.height = h;
    const scale = Math.max(1, Math.min(3, Math.round(devicePixelRatio)));
    this.canvas.width = w * scale;
    this.canvas.height = h * scale;
    this.surf = this.texture(w, h, gl.NEAREST);
    this.norm = this.texture(w, h, gl.NEAREST);
    this.lit = this.texture(w, h, gl.NEAREST);
    this.fbSurf = this.target(this.surf, this.norm);
    this.fbLit = this.target(this.lit);
  }

  begin() { this.count = 0; }
  /** Queue a shape in screen space. kind 0 = ellipse, 1 = box. z is its height, which decides the shadow it throws. */
  shape(kind: 0 | 1, x: number, y: number, hw: number, hh: number, rot: number, z: number, r: number, g: number, b: number, gloss = 0) {
    const m = Math.max(hw, hh);
    if (this.count >= MAX_SHAPES || x < -m * 1.5 || y < -m * 1.5 || x > this.width + m * 1.5 || y > this.height + m * 1.5) return;
    this.data.set([x, y, hw, hh, rot, kind, z / 128, 0, r, g, b, gloss], this.count++ * FLOATS);
  }
  /** Paint a permanent mark on the ground, in world space. */
  stamp(x: number, y: number, hw: number, hh: number, rot: number, r: number, g: number, b: number) {
    this.stamps.push(x, this.world.h - y, hw, hh, -rot, 0, 0, 0, r, g, b, 0);
  }

  /** Wipe every permanent mark, for a new run. */
  clearStamps() {
    this.stamps.length = 0;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbDecals);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  draw(camX: number, camY: number, time: number, flash: Flashlight, lights: Light[]) {
    if (this.lost) return;
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);

    if (this.stamps.length) {
      const batch = new Float32Array(this.stamps.splice(0, MAX_SHAPES * FLOATS));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbDecals);
      gl.viewport(0, 0, this.world.w, this.world.h);
      gl.useProgram(this.prog.decal.p);
      gl.uniform2f(this.prog.decal.u('uRes'), this.world.w, this.world.h);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch);
      gl.bindVertexArray(this.vaoShapes);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, batch.length / FLOATS);
      gl.disable(gl.BLEND);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbSurf);
    gl.viewport(0, 0, this.width, this.height);
    const g = this.prog.ground;
    gl.useProgram(g.p);
    gl.uniform2f(g.u('uRes'), this.width, this.height);
    gl.uniform2f(g.u('uCam'), camX, camY);
    gl.uniform2f(g.u('uWorld'), this.world.w, this.world.h);
    this.bind(0, this.decals, g.u('uDecals'));
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(this.prog.shape.p);
    gl.uniform2f(this.prog.shape.u('uRes'), this.width, this.height);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * FLOATS);
    gl.bindVertexArray(this.vaoShapes);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbLit);
    const l = this.prog.light;
    gl.useProgram(l.p);
    this.bind(0, this.surf, l.u('uSurf'));
    this.bind(1, this.norm, l.u('uNorm'));
    gl.uniform2f(l.u('uRes'), this.width, this.height);
    gl.uniform2f(l.u('uCam'), camX, camY);
    gl.uniform3f(l.u('uFlash'), flash.x, flash.y, flash.angle);
    gl.uniform1f(l.u('uTime'), time % 3600);
    const n = Math.min(lights.length, MAX_LIGHTS);
    for (let i = 0; i < n; i++) {
      const q = lights[i];
      this.lp.set([q.x, q.y, q.radius, 0], i * 4);
      this.lc.set([q.r, q.g, q.b], i * 3);
    }
    gl.uniform1i(l.u('uCount'), n);
    gl.uniform4fv(l.u('uL'), this.lp);
    gl.uniform3fv(l.u('uLC'), this.lc);
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.prog.copy.p);
    this.bind(0, this.lit, this.prog.copy.u('uSurf'));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  private bind(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation | null) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }
}
