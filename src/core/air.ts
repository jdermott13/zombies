/**
 * Everything you can see through: smoke, spores, fire, sparks, beams and the blur of a blade. It is laid over the
 * finished light pass at the same low resolution, and rounded to the same number of shades, so it sits with the pixel art.
 * Each piece takes its light from the flashlight and the lamps at its corners, which keeps it cheap however many there are.
 */
import type { Flashlight, Light } from './renderer';

/** What a piece looks like. `ribbon` kinds run along their length without ends, so a bent line can be laid in lengths. */
export const AIR = {
  /** A lump of smoke, mist or spores. */
  puff: 0,
  /** One tongue of fire, with its foot at the back and its tip at the front. */
  flame: 1,
  /** A thin streak: a spark or a flying drop, brightest at the front. */
  streak: 2,
  /** A length of burning light. `shift` is how far along the whole line it starts. */
  beam: 3,
  /** A soft round shine. */
  shine: 4,
  /** Where a blade has just been: sharp along the outer side, thinning toward the inner. */
  smear: 5,
  /** Fire leaving a barrel. */
  blast: 6,
  /** A length of thin smoke left by a shot. `shift` as for a beam. */
  wisp: 7,
  /** A length of something wet and solid, such as sinew. */
  cord: 8,
  /** Fog standing round the outside of a place: thickest at the rim of the piece, and gone `shift` pixels in from it. */
  bank: 9,
} as const;
export type AirKind = keyof typeof AIR;
export interface Piece {
  x: number; y: number;
  /** Half its length and half its width. */
  hw: number; hh: number;
  rot?: number;
  /** How high it hangs. Anything standing much higher hides it. */
  z?: number;
  c: readonly [number, number, number];
  /** 0 to 1: how much it covers what is behind it. */
  alpha: number;
  /** 0 when new, 1 when gone. */
  age?: number;
  /** 0 is lit by what is around it, 1 shines by itself. */
  own?: number;
  seed?: number;
  shift?: number;
  /** 0 is drawn first and 2 last. */
  layer?: 0 | 1 | 2;
}

const FLOATS = 16;
export const MAX_AIR = 640;
/** The most ground all the pieces together may cover in one frame, in game pixels. A phone screen holds about 350,000. */
export const MAX_COVER = 420_000;
const MAX_LIGHTS = 12;

const VS = `#version 300 es
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aMisc; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aMore;
uniform vec2 uRes; uniform vec3 uFlash; uniform sampler2D uSurf; uniform int uCount; uniform vec4 uL[${MAX_LIGHTS}]; uniform vec3 uLC[${MAX_LIGHTS}];
out vec2 q; out vec3 lit; flat out vec4 col; flat out vec4 misc; flat out vec4 more; flat out vec2 size;
void main(){
  q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; col=aCol; misc=aMisc; more=aMore; size=aPos.zw;
  float s=sin(aMisc.x),k=cos(aMisc.x); vec2 p=q*aPos.zw; p=vec2(p.x*k-p.y*s,p.x*s+p.y*k)+aPos.xy;
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0,1);
  lit=vec3(1.);
  if(aMore.y<.99){
    // The same light as in the main pass, without the surface: how much reaches this corner of the piece.
    lit=vec3(.016,.022,.028); vec2 d=uFlash.xy-p; float dist=length(d)+.001; vec2 aim=vec2(cos(uFlash.z),sin(uFlash.z)),from=-d+aim*14.; float ahead=dot(-d,aim);
    if(ahead>-3.&&dist<580.){
      float cone=smoothstep(.56,.3,acos(clamp(dot(from/(length(from)+.001),aim),-1.,1.)))*smoothstep(580.,90.,dist)*smoothstep(-3.,5.,ahead);
      if(cone>.002) for(int i=0;i<6;i++){ vec2 b=p+d*(float(i)+.5)/6.*max(0.,1.-36./dist); if(textureLod(uSurf,vec2(b.x/uRes.x,1.-b.y/uRes.y),0.).a*128.>42.) cone*=.35; }
      lit+=cone*vec3(1.,.88,.66)*1.05;
    }
    lit+=exp(-dist*dist/4600.)*.3*vec3(1.,.85,.65);
    for(int i=0;i<uCount;i++){ float a=max(0.,1.-length(uL[i].xy-p)/uL[i].z); lit+=a*a*uLC[i]*.8; }
  }
}`;

const FS = `#version 300 es
precision highp float; in vec2 q; in vec3 lit; flat in vec4 col; flat in vec4 misc; flat in vec4 more; flat in vec2 size; out vec4 o;
uniform sampler2D uSurf,uNorm; uniform float uTime; uniform vec2 uRes; uniform vec3 uFlash;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
/** Fire by how hot it is: soot, dull orange, orange, straw, and nearly white. */
vec3 fire(float h){ return h<.3?mix(vec3(.16,.05,.02),vec3(.62,.2,.035),h/.3):h<.62?mix(vec3(.62,.2,.035),vec3(1.,.55,.13),(h-.3)/.32):mix(vec3(1.,.55,.13),vec3(1.,.93,.68),min(1.,(h-.62)/.38)); }
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy); float seed=misc.w,age=more.x,own=more.y,shift=more.z; int kind=int(misc.y+.5);
  // Taller things hide it, and what shines by itself, such as eyes, is seen through it.
  float high=texelFetch(uSurf,at,0).a*128., behind=1.-smoothstep(misc.z+10.,misc.z+22.,high); if(behind<=.01) discard;
  vec2 l=q*size; vec3 c=col.rgb; float a=0.,over=1.;
  if(kind==0){
    float d=length(q); if(d>1.) discard;
    float n=noise(l*.13+seed*17.+vec2(uTime*.35,-uTime*.2))*.62+noise(l*.33+seed*9.-uTime*.5)*.38;
    a=clamp((1.-d)*1.7+(n-.5)*1.9-.12-age*.75,0.,1.); a*=1.-age*age;
    c*=.62+.75*n; c*=mix(lit,vec3(1.),own); float glowing=texelFetch(uNorm,at,0).a; a*=1.-.75*smoothstep(.04,.2,glowing);
  } else if(kind==1){
    // Narrow at the tip, and licking faster than it moves.
    float u=q.x*.5+.5, n=noise(vec2(l.x*.2-uTime*7.+seed*13.,l.y*.34+seed*5.))-.5, m=noise(vec2(l.x*.45-uTime*11.,l.y*.6+seed*31.))-.5;
    float wide=sqrt(max(0.,u*1.15+.02))*(1.-u)*1.95*(.8+.5*m); float e=1.-abs(q.y+n*.7*u)/max(wide,.04);
    float h=e*(1.12-u*.75)+m*.55+n*.3-age*.8; if(h<.1) discard;
    c=fire(h*col.r); a=smoothstep(.1,.26,h); over=.72;
  } else if(kind==2){
    float u=q.x*.5+.5, e=1.-abs(q.y)/max(.35,u); if(e<=0.) discard; a=u*u*min(1.,.45+e); c*=mix(lit,vec3(1.),own); c=mix(c,min(vec3(1.),c*1.6),step(.72,u)*own); over=mix(1.,.45,own);
  } else if(kind==3){
    float s=shift+l.x, w=(noise(vec2(s*.07-uTime*14.,seed*7.))-.5)*1.5+(noise(vec2(s*.25-uTime*23.,seed*3.))-.5)*.8, y=abs(l.y-w);
    float core=smoothstep(2.1,.7,y), sheath=exp(-y*y/7.)*(.55+.65*noise(vec2(s*.16-uTime*19.,l.y*.5+seed*11.))), haze=exp(-abs(l.y)/(size.y*.3))*.2;
    float lick=smoothstep(.62,.8,noise(vec2(s*.12-uTime*9.,l.y*.33+seed*4.)))*smoothstep(size.y,1.,y)*.5;
    c=c*(sheath+haze+lick)+vec3(1.,.96,.84)*core; a=max(core,sheath*.6)*col.a; o=vec4(c*col.a*behind,a*behind*.8); 
  } else if(kind==4){ float d=length(q); if(d>1.) discard; a=(1.-d)*(1.-d); over=0.; }
  else if(kind==5){
    float v=q.y*.5+.5, u=mix(age,shift,q.x*.5+.5), n=noise(vec2(v*size.y*1.1+seed*9.,u*3.));
    float edge=smoothstep(.8,.94,v)*smoothstep(1.,.97,v), body=v*v*(.25+.75*n)*.5; a=(edge+body)*pow(max(0.,1.-u),1.4); c*=mix(lit,vec3(1.),own); c=mix(c*.8,c*1.15,edge);
  } else if(kind==6){
    // Tongues of different lengths thrown forward from the muzzle, which sits at the back edge.
    vec2 p=vec2(q.x*.5+.5,q.y*.5); float r=length(p), t=atan(p.y,p.x); float n=noise(vec2(t*5.6+seed*19.,seed*7.)), f=noise(vec2(t*9.+seed*5.,r*5.-seed*3.));
    float far=min(.93,(.2+.7*smoothstep(.35,.9,n)*(.75+.5*f))*pow(max(0.,cos(t)),.7)+.42*exp(-t*t*30.)+.12); float h=(1.-r/max(far,.02))*1.25+f*.3-age*.7; if(h<.08) discard;
    c=fire(h); a=smoothstep(.08,.3,h); over=.6;
  } else if(kind==9){
    vec2 e=max(abs(l)-size+shift,0.); float k=length(e)/shift; if(k<=.01) discard;
    // Wide, slow folds, with a finer one laid over them.
    float t=uTime*.012, n=noise(l*.0058+vec2(t,-t*.6))*.55+noise(l*.0135+vec2(-t*.9,t*.7)+7.)*.3+noise(l*.031+vec2(t*1.3,t)+3.)*.15;
    a=smoothstep(.02,.95,k*(.62+.9*n))*smoothstep(.0,.3,k); if(a<.02) discard;
    // Lit for itself, because its corners are far too wide apart to light it from.
    vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y), v=p-uFlash.xy; float far=length(v)+.001;
    vec3 glow=vec3(own)*(.25+1.5*n); glow+=smoothstep(.5,.12,acos(clamp(dot(v/far,vec2(cos(uFlash.z),sin(uFlash.z))),-1.,1.)))*smoothstep(420.,40.,far)*.5*vec3(1.,.9,.7);
    c*=glow;
  } else if(kind==8){ float y=abs(q.y); if(y>.85) discard; a=1.; c*=mix(lit,vec3(1.),own)*(1.25-y*.9)*(.75+.6*step(.6,noise(vec2(shift+l.x,seed*9.)*.5))); }
  else {
    float s=shift+l.x, n=noise(vec2(s*.055+seed*5.,seed*9.+uTime*.4)), m=noise(vec2(s*.17+seed*3.,l.y*.35-uTime*.8)); float y=abs(q.y+(n-.5)*1.1);
    a=smoothstep(.75,.1,y)*clamp(m*1.7-.25-age*.6,0.,1.)*(1.-age); c*=mix(lit,vec3(1.),own);
  }
  // Rounded to the same shades as the light pass, with the same trace of dithering.
  ivec2 b=ivec2(at.x,at.y)&3; float dither=float(((b.x^b.y)&1)*8+(b.y&1)*4+(((b.x^b.y)>>1)&1)*2+((b.y>>1)&1))/16.-.47;
  if(kind!=3){
    if(own<.99&&kind!=1&&kind!=6&&kind!=9){ c=c/(c+.62)*1.5; c=pow(max(c,0.),vec3(.86)); }
    a=clamp(a*col.a*behind,0.,1.); float steps=kind==9?40.:14.; a=floor(a*steps+.5+dither*.8)/steps; if(a<=0.) discard; o=vec4(c*a,a*over);
  }
  o=vec4(floor(o.rgb*48.+.5+dither*.6)/48.,o.a);
}`;

export class Air {
  /** Pieces waiting in each layer. */
  private rows: number[][] = [[], [], []];
  private data = new Float32Array(MAX_AIR * FLOATS);
  private prog!: WebGLProgram;
  private vao!: WebGLVertexArrayObject;
  private buf!: WebGLBuffer;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private w = 0;
  private h = 0;
  count = 0;
  /** How many game pixels this frame's pieces cover so far, counting overlaps. */
  cover = 0;

  /** Builds everything on the graphics chip. Runs again whenever a phone has thrown it away. */
  setup(gl: WebGL2RenderingContext, program: (vs: string, fs: string) => WebGLProgram) {
    this.prog = program(VS, FS);
    for (const n of ['uRes', 'uFlash', 'uTime', 'uCount', 'uL', 'uLC', 'uSurf', 'uNorm']) this.u[n] = gl.getUniformLocation(this.prog, n);
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }
  begin(w: number, h: number) { this.w = w; this.h = h; this.count = this.cover = 0; for (const r of this.rows) r.length = 0; }
  /** Queues a piece at a place on the screen. Returns whether there was room for it. */
  add(kind: AirKind, p: Piece) {
    const m = Math.max(p.hw, p.hh) * 1.5, across = (at: number, half: number, end: number) => Math.max(0, Math.min(end, at + half) - Math.max(0, at - half));
    // A bank is far larger than the screen, so only what shows of it counts.
    const area = kind === 'bank' ? across(p.x, p.hw, this.w) * across(p.y, p.hh, this.h) : 4 * p.hw * p.hh;
    if (p.alpha <= 0.01 || p.x < -m || p.y < -m || p.x > this.w + m || p.y > this.h + m) return true;
    if (this.count >= MAX_AIR || this.cover + area > MAX_COVER) return false;
    this.count++;
    this.cover += area;
    this.rows[p.layer ?? 0].push(p.x, p.y, p.hw, p.hh, p.rot ?? 0, AIR[kind], p.z ?? 30, p.seed ?? 0, p.c[0], p.c[1], p.c[2], p.alpha, p.age ?? 0, p.own ?? 0, p.shift ?? 0, 0);
    return true;
  }
  /** Draws onto whatever is bound, reading height and shine from the surfaces already drawn. */
  draw(gl: WebGL2RenderingContext, surf: WebGLTexture, norm: WebGLTexture, time: number, flash: Flashlight, lights: Light[]) {
    if (!this.count) return;
    let n = 0;
    for (const r of this.rows) { this.data.set(r, n); n += r.length; }
    const { u } = this, few = lights.slice(0, MAX_LIGHTS);
    gl.useProgram(this.prog);
    [surf, norm].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform1i(u.uSurf, 0);
    gl.uniform1i(u.uNorm, 1);
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform3f(u.uFlash, flash.x, flash.y, flash.angle);
    gl.uniform1f(u.uTime, time % 600);
    gl.uniform1i(u.uCount, few.length);
    if (few.length) {
      gl.uniform4fv(u.uL, few.flatMap((q) => [q.x, q.y, q.radius, 0]));
      gl.uniform3fv(u.uLC, few.flatMap((q) => [q.r, q.g, q.b]));
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, n);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.disable(gl.BLEND);
  }
}
