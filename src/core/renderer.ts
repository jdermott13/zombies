/**
 * WebGL2 renderer. Three passes at low internal resolution, then a pixel-exact upscale:
 *   1. surfaces: colour + height, and facing + gloss + glow. Ground, then floors, then marks such as blood, then
 *                everything standing. Art comes from one baked sheet; plain shapes fill in for what isn't drawn yet
 *   2. light:    flashlight and lamps with ray-marched shadows, moonlight, layered fog
 *                then everything see-through on top of it: smoke, fire, beams (see air.ts)
 *   3. present:  nearest-neighbour upscale to the screen
 */
import { FORD, SURGE } from '../map/world';
import { Air } from './air';

export interface Light { x: number; y: number; radius: number; r: number; g: number; b: number; /** Throws shadows from everything further from it than this. */ clear?: number }
/** A map as the renderer needs it: its size, what is painted on the ground, and what the ground is made of. */
export interface Ground {
  w: number; h: number;
  paint: readonly { x: number; y: number; hw: number; hh: number; a: number; c: readonly [number, number, number]; round?: boolean; boards?: boolean; roof?: boolean }[];
  land?: { cols: number; rows: number; pixels: Uint8Array; tracks: Uint8Array; flood?: Float32Array };
  /** Which way quick water runs along x: 1 toward the left, which is usual, or -1. */
  flow?: number;
  /** It storms here. The light pass that can draw that is only built for a map that needs it. */
  stormy?: boolean;
  /** From this far down, everything is underground: bare rock with floors cut into it. */
  deep?: number;
  /** The sheet of art that only this map needs. */
  art?: string;
}
/** The baked art: one sheet that is always loaded, and one more at a time, `below` it on the same texture. */
export interface Book { w: number; h: number; below: number; files(sheet: string): string[] }
/** The weather over the yard, whose corner is `x`, `y`. Everything from 0 to 1, but for `slant`, how far rain leans as it falls, and `from`, the way lightning lies. */
export interface Weather { x: number; y: number; rain: number; slant: number; flash: number; from: number }
export interface Flashlight { x: number; y: number; angle: number; /** Off only when this is false. The faint light round whoever holds it stays. */ on?: boolean }

/** The size of one step of the map of roofs. */
const EAVES = 5;
/** How far out from a roof the rain begins to thin, and how far in from its edge the map of roofs still counts, in pixels. */
const LEE = 40, UNDERNEATH = 12;
/** Added to how low the ground lies, so that it fits in a byte. */
const UNDER = 100;
const FLOATS = 24;
const MAX_SHAPES = 4000;
export const MAX_LIGHTS = 12;
/** Most pixels the permanent layer of marks may hold. Bigger maps get a slightly coarser one. */
const MAX_MARKS = 15e6;

const VS_FULL = `#version 300 es
out vec2 uv;
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0,1); }`;

const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;

/** How many people can stir the water at once. */
export const MAX_WADES = 6;
const FS_GROUND = `#version 300 es
precision highp float; in vec2 uv;
layout(location=0) out vec4 surf; layout(location=1) out vec4 norm;
uniform vec2 uRes,uCam,uWorld; uniform float uTime,uDeep,uTide,uSwell,uFlow; uniform sampler2D uLand,uTracks,uFlood; uniform int uWades; uniform vec3 uWade[${MAX_WADES}];
${NOISE}
// The road as wheels leave it: how deep the rut is here, how far from the middle, and how much of this is road.
vec3 rut(vec2 w){
  vec2 t=textureLod(uTracks,w/uWorld,0.).rg; if(t.g<=0.) return vec3(0.);
  float s=(t.r*255.-128.)/1.4+(noise(w*.012)-.5)*16.+(noise(w*.075+5.)-.5)*7., gauge=36.+(noise(w*.021+70.)-.5)*9.;
  float d=abs(s)-gauge, deep=exp(-d*d/58.)*(.12+1.1*noise(w*.022+11.))*(.7+.6*noise(w*.16+80.));
  // An older pair, half filled in, that comes and goes beside the first.
  float o=abs(s+17.)-gauge, old=exp(-o*o/34.)*smoothstep(.42,.68,noise(w*.009+50.))*.55;
  float lip=exp(-(abs(d)-14.)*(abs(d)-14.)/22.)*.3;
  return vec3((max(deep,old)-lip)*t.g,s,t.g);
}
float h(vec2 w){ return noise(w*.09)*.6+noise(w*.31)*.4; }
void main(){
  vec2 w=uCam+vec2(uv.x,1.-uv.y)*uRes; w=floor(w);
  float a=h(w), m=smoothstep(.42,.6,noise(w*.012));
  // Worn earth, water, undergrowth and rock, with their edges broken up so nothing looks drawn with a ruler.
  vec2 j=vec2(noise(w*.13),noise(w*.13+40.))-.5; vec4 g=texture(uLand,(w+j*16.)/uWorld);
  // High water: a brown rim that can be waded, then black water that can't.
  float surge=-99.;
  if(uTide>0.){ float in_=(texture(uFlood,(w+j*16.)/uWorld).r*255.-${UNDER}.)-(1.-uTide)*${SURGE}.; g.g=max(g.g,.43*smoothstep(-26.,-4.,in_)+.43*smoothstep(${FORD}.,${FORD + 12}.,in_)); surge=in_; }
  vec3 c=mix(vec3(.21,.17,.13),vec3(.165,.15,.105),m*(1.-g.r));
  c=mix(c,vec3(.27,.22,.165),g.r*.85); c=mix(c,vec3(.24,.24,.235),smoothstep(.3,1.,g.a)*.8); c*=.6+.8*a;
  float z=0., amp=2.2, wetness=0.;
  bool deep=w.y>uDeep; float brush=deep?0.:smoothstep(.44,.6,g.b);
  if(brush>0.){ float q=noise(w*.11+3.)*.55+noise(w*.23)*.45; c=mix(c,mix(vec3(.05,.065,.045),vec3(.13,.165,.09),q*q*1.5),brush*.92); z=brush*(5.+15.*q)/128.; amp=mix(amp,4.,brush); }
  // Close up: crumbs of soil, needles and grit, down to single pixels.
  float grit=noise(w*.62+7.), bit=hash(w), strand=noise(vec2(w.x*.9+w.y*.35,w.y*.16-w.x*.05)+20.);
  c*=.84+.2*grit+.14*bit; c=mix(c,vec3(.25,.17,.09),smoothstep(.74,.82,strand)*(1.-g.r*.7)*.45); c=mix(c,vec3(.3,.29,.26),step(.988,bit)*(.3+.7*g.r));
  vec2 n=vec2(h(w+vec2(1,0))-a,h(w+vec2(0,1))-a)*-amp+vec2(noise((w+vec2(1,0))*.62+7.)-grit,noise((w+vec2(0,1))*.62+7.)-grit)*-.45;
  // The slope comes from the neighbouring pixels, so the road costs one texture read.
  vec3 road=rut(w); vec2 slope=vec2(dFdx(road.x),-dFdy(road.x));
  if(road.z>0.){
    float deep=max(road.x,0.), clod=noise(w*.19+60.);
    // Weeds hold on between the wheels and along the shoulders, in patches.
    float weed=(smoothstep(19.,8.,abs(road.y))+smoothstep(50.,62.,abs(road.y)))*smoothstep(.4,.66,noise(w*.028+15.)*.65+clod*.35)*road.z;
    c=mix(c,vec3(.1,.115,.06)*(.6+.9*grit),weed*.75);
    c*=1.-.5*deep*(.75+.5*clod); c*=1.+max(-road.x,0.)*.9;
    n+=slope*5.2;
    // Rain stands in the deepest stretches: brown and still, nothing like the creek.
    float pool=smoothstep(.5,.62,deep*(.35+noise(w*.014+33.)))*road.z;
    c=mix(c,vec3(.085,.07,.052),pool*.85); n=mix(n,vec2(0.),pool*.85); wetness=pool*.7;
  }
  if(deep){
    // Underground the third channel is how far into the rock this is. The floor is trodden clay, damp in patches, with grit worked into it.
    float in_=(g.b-.5)*70., b1=noise(w*.045+17.), damp=smoothstep(.5,.72,noise(w*.011+61.)*.7+b1*.3); mat2 turn=mat2(.8,.6,-.6,.8);
    vec2 r1=turn*w*.12+3., r2=turn*turn*w*.29+31.; float clod=noise(r1)*.6+noise(r2)*.4;
    vec3 clay=mix(vec3(.165,.135,.105),vec3(.215,.18,.14),g.r*(.4+.6*b1)); clay*=(.62+.42*b1+.2*clod)*(.88+.16*bit+.08*grit)*(1.-.42*damp);
    clay=mix(clay,vec3(.25,.24,.22)*(.7+.5*bit),step(.984,hash(floor(w*.5)+5.))*.55); clay*=mix(.5,1.,smoothstep(0.,-24.,in_));
    vec2 soft=vec2(noise(r1+turn*vec2(.24,0))*.6+noise(r2+turn*turn*vec2(.58,0))*.4-clod,noise(r1+turn*vec2(0,.24))*.6+noise(r2+turn*turn*vec2(0,.58))*.4-clod)*-.55+(vec2(bit,hash(w+9.))-.5)*.14;
    c=clay; n=soft; wetness=damp*.35;
    if(in_>-16.){
      // The rock breaks along its joints, so it is laid out in blocks: each has its own height, face and shade.
      vec2 q=vec2(w.x+w.y*.3,w.y-w.x*.18)/vec2(23.,17.), cell=floor(q), best=vec2(0.); float f1=9.,f2=9.;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=cell+vec2(x,y), e=o+.14+.72*vec2(hash(o+3.),hash(o+71.))-q; float l=max(abs(e.x)*.92+abs(e.y)*.3,abs(e.y)*.95+abs(e.x)*.25); if(l<f1){ f2=f1; f1=l; best=o; } else if(l<f2) f2=l; }
      float k1=hash(best+11.), k2=hash(best+29.), k3=hash(best+47.), crack=f2-f1;
      float at=in_+(k1-.5)*13., wall=step(0.,at), rubble=(1.-wall)*step(-9.,at)*step(.45,k2)*step(.1,crack);
      vec2 up=vec2(dFdx(g.b),-dFdy(g.b)); float bed=noise(vec2(w.x*.03+w.y*.05,w.y*.2-w.x*.04)+k3*20.);
      vec3 stone=mix(vec3(.13,.135,.14),vec3(.2,.185,.16),k3)*(.72+.5*bed)*(.86+.2*grit+.14*bit);
      stone*=.35+.65*smoothstep(.02,.16,crack); stone*=1.+.5*smoothstep(.28,.14,crack)*smoothstep(.06,.14,crack); stone*=mix(1.,.07,smoothstep(5.,34.,at));
      vec2 lean=-normalize(up+1e-5)*.55*smoothstep(16.,0.,at)+(vec2(k1,k2)-.5)*.8;
      if(wall+rubble>0.){ c=stone; n=lean+(vec2(grit,bit)-.5)*.3; wetness=.12*k2; z=(wall>0.?52.+14.*k2-9.*smoothstep(.12,.0,crack):3.+6.*k1)/128.; }
    }
  }
  // Mud darkens where the pond has soaked into it.
  c*=1.-.45*smoothstep(.0,.07,g.g);
  float water=smoothstep(.05,.1,g.g);
  if(water>0.){
    float swift=smoothstep(.55,.75,g.g), depth=clamp(g.g/.45,0.,1.);
    // Swift: black, broken and shining.
    vec2 f=w*.085+vec2(uTime*1.44*uFlow,uTime*.56); float r=noise(f)+.5*noise(f*2.3-uTime*.2);
    vec2 rn=vec2(noise(f+vec2(.12,0))+.5*noise(f*2.3-uTime*.2+vec2(.27,0))-r,noise(f+vec2(0,.12))+.5*noise(f*2.3-uTime*.2+vec2(0,.27))-r)*3.;
    // Shallow: brown pond water, clear enough at the rim to see sunk stones and leaves, then thick with silt that hangs in slow clouds.
    float cloud=noise(w*.013+vec2(uTime*.02,-uTime*.012))*.6+noise(w*.034-uTime*.016)*.4, thick=clamp(depth*1.15-.1+(cloud-.5)*.75,0.,1.);
    float stone=smoothstep(.66,.7,noise(w*.15+9.)), leaf=smoothstep(.76,.8,noise(vec2(w.x*.16+w.y*.1,w.y*.24-w.x*.09)+31.));
    vec3 bed=c*.62*vec3(.86,.95,.8); bed=mix(bed,vec3(.15,.145,.115)*(.7+.6*a),stone*.8); bed=mix(bed,vec3(.13,.075,.03),leaf*.8);
    vec3 silt=mix(vec3(.068,.076,.052),vec3(.118,.116,.074),smoothstep(.3,.72,cloud)); vec3 still=mix(bed,silt,.12+.82*thick);
    // The surface barely moves. Thin wrinkles catch the light, in drifting patches, and rings spread from whoever wades.
    vec2 q=vec2(w.x*.05+w.y*.012,w.y*.27-w.x*.05)+vec2(uTime*.12,(noise(w*.02+uTime*.07)-.5)*5.); float wr=noise(q), fine=smoothstep(.7,.86,wr)*smoothstep(.4,.7,noise(w*.016-uTime*.05));
    float ring=0.; vec2 tilt=vec2(0.);
    for(int i=0;i<uWades;i++){ vec2 e=w-uWade[i].xy; float l=length(e)+.01; if(l>95.) continue;
      float s=sin(l*.36-uTime*7.+(noise(e*.05+float(i))-.5)*2.5), k=uWade[i].z*smoothstep(10.,20.,l)*exp(-l*.026); ring+=pow(max(0.,s),5.)*k; tilt+=e/l*s*k; }
    // Scum, needles and pollen gather in rafts and stay on top.
    float raft=smoothstep(.6,.74,noise(w*.021+vec2(uTime*.008,3.))), speck=step(.9,hash(floor(w*.5)+17.))*raft+step(.9965,hash(floor(w*.5)+3.));
    still+=vec3(.12,.135,.125)*min(1.,fine*.55+ring*1.5); still=mix(still,vec3(.17,.15,.075),min(1.,speck)*.6);
    // A thin bright lip where the water meets the mud.
    still+=vec3(.075,.078,.066)*smoothstep(.07,.1,g.g)*smoothstep(.15,.11,g.g);
    vec3 flat_=mix(still,vec3(.012,.018,.022),swift);
    if(surge>-30.){
      // High water is on the move: thick with mud, torn into long streaks by the current, with dirty foam pushed along its edge.
      float on=smoothstep(-14.,4.,surge), go=uTime*uFlow, t1=noise(vec2(w.x*.021+go*1.5,w.y*.17+noise(w*.02)*3.)), t2=noise(vec2(w.x*.05+go*3.1,w.y*.42+7.));
      float streak=smoothstep(.62,.8,t1*.68+t2*.42), fleck=step(.93,hash(floor(vec2(w.x*.5+go*22.,w.y*.5))+9.))*smoothstep(.5,.66,t1);
      flat_=mix(flat_,vec3(.175,.14,.088)*(.65+.7*t1),on*.75*(1.-swift*.45)); flat_+=vec3(.27,.25,.2)*on*(streak*.85+fleck*.8);
      float lace=noise(w*.12+vec2(go*.5,-uTime*.25))*.6+noise(w*.31-uTime*.3)*.4, edge=smoothstep(-24.,-13.,surge)*smoothstep(7.,-9.,surge);
      flat_=mix(flat_,vec3(.46,.44,.37),edge*smoothstep(.4,.6,lace)*(.5+.5*uSwell));
    }
    c=mix(c,flat_,water*mix(.97,.92,swift)); n=mix(n,mix(vec2(wr-.5,cloud-.5)*.1+tilt*.3,rn,swift),water); z*=1.-water; wetness=mix(wetness,mix(.6,.95,swift),water);
  }
  surf=vec4(c,z); norm=vec4(clamp(n*.5+.5,0.,1.),wetness,0.);
}`;

/** One channel carries two kinds of glow. Up to .498 is what the art itself gives off, such as embers, at half strength.
 *  From .51 is a living body's own faint shine, which only applies where the art has no glow. */
const GLOW = `
float glows(float art,float body){ return art>.02||body<=0.?min(.498,art*.5):.51+.49*body; }`;

const VS_SHAPE = `#version 300 es
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aMisc; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aArt; layout(location=4) in vec4 aBend; layout(location=5) in vec4 aEnd;
uniform vec2 uRes; out vec2 q; out vec2 at; out vec4 col; flat out vec4 misc; flat out vec4 art; flat out vec2 mirror; flat out vec4 bend; flat out vec4 end;
void main(){
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c; col=aCol; misc=aMisc; art=aArt; mirror=sign(aPos.zw); bend=aBend; end=aEnd;
  float s=aMisc.y>2.5?0.:sin(aMisc.x),k=aMisc.y>2.5?1.:cos(aMisc.x); vec2 p=c*aPos.zw; p=vec2(p.x*k-p.y*s,p.x*s+p.y*k)+aPos.xy; at=p;
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0,1);
}`;

/** Reads a piece of baked art. Four samples a pixel keep edges crisp at any angle. */
const SHEET = `
uniform sampler2D uColor,uForm,uExtra;
float art4(vec2 q,vec4 r,out vec3 c,out vec3 f,out vec3 e){
  vec2 u=mix(r.xy,r.zw,q*.5+.5),dx=dFdx(u)*.25,dy=dFdy(u)*.25; c=f=e=vec3(0.); float n=0.;
  for(int i=0;i<4;i++){ vec2 p=u+dx*(i<2?-1.:1.)+dy*((i&1)==0?-1.:1.); vec3 x=textureLod(uExtra,p,0.).rgb; n+=x.b; c+=textureLod(uColor,p,0.).rgb*x.b; f+=textureLod(uForm,p,0.).rgb*x.b; e+=x*x.b; }
  if(n>0.){ c/=n; f/=n; e/=n; } return n*.25; }
/** Where a point lies along a limb: how far from its root, how far to one side, and which way the limb runs there.
 *  A limb is two straight bones with the joint between them rounded off, so one drawing bends without a seam. */
vec4 limb(vec2 p,vec2 a,vec2 e,vec2 c){
  vec2 m=mix(e,a,.42),n=mix(e,c,.42),u=normalize(m-a+1e-4),v=normalize(c-n+1e-4); float l1=length(m-a),l2=(2.*length(n-m)+length(e-m)+length(n-e))/3.;
  float t=min(dot(p-a,u),l1); vec2 o=p-a-u*t; float best=dot(o,o); vec4 g=vec4(t,u.x*o.y-u.y*o.x,u);
  t=max(dot(p-n,v),0.); o=p-n-v*t; float d=dot(o,o); if(d<best){ best=d; g=vec4(l1+l2+t,v.x*o.y-v.y*o.x,v); }
  float k=0.,w=1e9; for(int i=0;i<=8;i++){ float x=float(i)*.125; vec2 b=mix(mix(m,e,x),mix(e,n,x),x)-p; float y=dot(b,b); if(y<w){ w=y; k=x; } }
  for(int i=0;i<3;i++){ vec2 b=mix(mix(m,e,k),mix(e,n,k),k)-p,b1=2.*mix(e-m,n-e,k),b2=2.*(n-2.*e+m); k=clamp(k-dot(b,b1)/max(.01,dot(b1,b1)+max(0.,dot(b,b2))),0.,1.); }
  vec2 h=normalize(mix(e-m,n-e,k)+1e-4); o=p-mix(mix(m,e,k),mix(e,n,k),k); d=dot(o,o); if(d<best) g=vec4(l1+k*l2,h.x*o.y-h.y*o.x,h);
  g.x/=l1+l2+length(c-n); return g; }
/** The same as art4, for a drawing bent along a limb. end holds the far joint, half the width, and nothing else;
 *  span says where the two joints lie across the drawing, as fractions. */
float bent(vec2 p,vec4 b,vec4 end,vec2 span,vec4 r,out vec3 c,out vec3 f,out vec3 e,out vec2 way){
  c=f=e=vec3(0.); way=vec2(0.); float n=0.;
  for(int i=0;i<4;i++){
    vec4 g=limb(p+vec2(i<2?-.25:.25,(i&1)==0?-.25:.25),b.xy,b.zw,end.xy); vec2 q=vec2(mix(span.x,span.y,g.x),g.y/end.z*.5+.5); if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) continue;
    q=mix(r.xy,r.zw,q); vec3 x=textureLod(uExtra,q,0.).rgb; n+=x.b; c+=textureLod(uColor,q,0.).rgb*x.b; f+=textureLod(uForm,q,0.).rgb*x.b; e+=x*x.b; way+=g.zw*x.b; }
  if(n>0.){ c/=n; f/=n; e/=n; way=normalize(way+1e-4); } return n*.25; }`;

const FS_SHAPE = `#version 300 es
precision highp float; in vec2 q; in vec4 col; flat in vec4 misc; flat in vec4 art; flat in vec2 mirror;
in vec2 at; flat in vec4 bend; flat in vec4 end; layout(location=0) out vec4 surf; layout(location=1) out vec4 norm;
${SHEET}
${GLOW}
uniform float uFade;
void main(){
  // An upper floor comes and goes a few dots at a time.
  if(uFade<1.){ ivec2 b=ivec2(gl_FragCoord.xy)&3; if(float(((b.x^b.y)&1)*8+(b.y&1)*4+(((b.x^b.y)>>1)&1)*2+((b.y>>1)&1))/16.>=uFade) discard; }
  // The kind is a whole number; what follows the point is how brightly a living body shines.
  float body=min(1.,fract(misc.y)*2.5);
  vec2 n; float e; float s=sin(misc.x),k=cos(misc.x);
  if(misc.y>2.5){
    vec3 c,f,x; vec2 w; if(bent(at,bend,end,vec2(misc.x,end.w),art,c,f,x,w)<.5) discard;
    n=(f.xy*2.-1.)*vec2(1.,sign(end.z)); n=vec2(n.x*w.x-n.y*w.y,n.x*w.y+n.y*w.x);
    surf=vec4(c*col.rgb,misc.z+f.z*.5*misc.w); norm=vec4(n*.5+.5,x.r*col.a,glows(x.g,body)); return;
  }
  if(misc.y>1.5){
    vec3 c,f,x; if(art4(q,art,c,f,x)<.5) discard;
    n=(f.xy*2.-1.)*mirror; n=vec2(n.x*k-n.y*s,n.x*s+n.y*k);
    surf=vec4(c*col.rgb,misc.z+f.z*.5*misc.w); norm=vec4(n*.5+.5,x.r*col.a,glows(x.g,body)); return;
  }
  if(misc.y<.5){ float r=length(q); if(r>1.) discard; n=q*r; e=r; }
  else { vec2 a=abs(q); n=sign(q)*smoothstep(.7,1.,a); e=max(a.x,a.y); }
  n=vec2(n.x*k-n.y*s,n.x*s+n.y*k)*.9;
  float g=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9,78.2)))*43758.5), hot=max(1.,max(col.r,max(col.g,col.b)));
  surf=vec4(col.rgb/hot*(.88+.2*g)*(e>.88?.55:1.),misc.z); norm=vec4(n*.5+.5,col.a,min(1.,(hot-1.)*.5)*.498);
}`;

const FS_DECAL = `#version 300 es
precision highp float; in vec2 q; in vec4 col; flat in vec4 misc; flat in vec4 art; out vec4 o; in vec2 at; flat in vec4 bend; flat in vec4 end;
${SHEET}
void main(){
  if(misc.y>2.5){ vec3 c,f,x; vec2 w; if(bent(at,bend,end,vec2(misc.x,end.w),art,c,f,x,w)<.5) discard; o=vec4(c*col.rgb*.92,.92); return; }
  if(misc.y>1.5){ vec3 c,f,x; if(art4(q,art,c,f,x)<.5) discard; o=vec4(c*col.rgb*.92,.92); return; }
  if(misc.y<.5&&length(q)>1.) discard; o=vec4(col.rgb*.85,.85);
}`;

/** Lays the marks over the ground and floors, leaving their height alone. Fresh blood shines, and water thins it. */
const FS_MARKS = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 surf; layout(location=1) out vec4 norm;
uniform vec2 uRes,uCam,uWorld; uniform float uTide,uFade; uniform sampler2D uDecals,uLand,uFlood;
void main(){
  vec2 w=floor(uCam+vec2(uv.x,1.-uv.y)*uRes)+.5; vec4 d=texture(uDecals,w/uWorld); if(d.a<.02||w!=clamp(w,vec2(0.),uWorld)) discard;
  float g=texture(uLand,w/uWorld).g; if(uTide>0.){ float in_=texture(uFlood,w/uWorld).r*255.-${UNDER}.-(1.-uTide)*${SURGE}.; g=max(g,.43*smoothstep(-20.,8.,in_)+.4*smoothstep(${FORD}.,${FORD + 12}.,in_)); } float a=d.a*(1.-.35*smoothstep(.05,.15,g))*(1.-.9*smoothstep(.55,.75,g)); vec3 c=d.rgb/d.a;
  a*=uFade; surf=vec4(c,a); norm=vec4(.5,.5,c.r>c.g*2.2?.85:.15,a*.75);
}`;

const lightPass = (storm: boolean) => `#version 300 es
${storm ? '#define STORM' : ''}
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D uSurf,uNorm; uniform vec2 uRes,uCam; uniform vec3 uFlash; uniform float uTime,uFog,uThick,uBeam,uSky;
// How far from the flashlight its owner's own arms and weapon can reach. They throw no shadow into the beam.
const float OWN=36.;
uniform int uCount; uniform vec4 uL[${MAX_LIGHTS}]; uniform vec3 uLC[${MAX_LIGHTS}];
${NOISE}
float high(vec2 p){ return texture(uSurf,vec2(p.x/uRes.x,1.-p.y/uRes.y)).a*128.; }
/** How much of a light reaches a point past everything standing between them. Nothing closer to the light than 'clear'
 *  counts, nor does a weapon held out along the light: low, close, and less than a few pixels to the side, given by 'side'. */
float reach(vec2 p,float h,vec2 to,float lz,float clear,float side,int n,float j){
  vec2 d=to-p; float l=length(d),hid=0.,span=1.-clear/l; if(span<=0.) return 1.;
  // Out to where a held weapon can no longer be in the way, measured along the ray.
  float held=side<900.?max(1.-74./l,1.-7./max(side,.01)):2.;
  for(int i=0;i<n;i++){ float k=(float(i)+j)/float(n)*span, z=high(p+d*k); hid=max(hid,(l*k<2.5||(k>held&&z<50.))?0.:(z-mix(h,lz,k)-1.5)*.17); }
  return 1.-min(1.,hid);
}
#ifdef STORM
#define REACH uReach
uniform float uRain,uReach,uFlare,uSlant; uniform vec3 uSun,uHigh; uniform vec2 uWorld,uYard; uniform sampler2D uRoof;
/** How near this is to being under a roof: 0 out in the open, about .8 at the edge of the floor, and 1 well inside. */
float roofed(vec2 w){ return texture(uRoof,w/uWorld).r; }
/** Falling rain, near enough to pass in front of everything. Closer rain slides past faster as the view moves. */
float fall(vec2 p,float near,float seed,float hard){
  vec2 q=p+uYard*near; q.x+=q.y*uSlant; float col=floor(q.x/5.), k=hash(vec2(col,seed)), y=q.y-uTime*(620.+260.*k)*near+k*900., row=floor(y/110.);
  float drop=hash(vec2(col,row+seed)), len=(9.+15.*fract(drop*17.))*near, at=y-row*110.-fract(drop*7.)*70.;
  return step(drop,.62*hard)*step(abs(q.x-(col+.2+.6*fract(drop*31.))*5.),.55)*step(0.,at)*step(at,len)*(.35+.65*at/len);
}
/** Rings where drops land. */
float rings(vec2 w,float hard){
  vec2 cell=floor(w/19.); float k=hash(cell+3.), t=uTime*2.6+k*9., n=floor(t), age=t-n, r=hash(cell+n*1.7); if(r>.75*hard) return 0.;
  vec2 e=w-(cell+.25+.5*vec2(fract(r*13.),fract(r*29.)))*19.; float d=length(e)-age*5.; return (age<.16?step(length(e),1.1):step(abs(d),.6)*.6)*(1.-age);
}
#else
#define REACH 580.
#endif
void main(){
  vec2 p=vec2(uv.x,1.-uv.y)*uRes; p=floor(p)+.5;
  vec4 s=texture(uSurf,uv), nm=texture(uNorm,uv); float h=s.a*128.;
  vec3 N=vec3(nm.xy*2.-1.,0.); N.z=sqrt(max(.05,1.-dot(N.xy,N.xy)));
  vec2 w=p+uCam; float t=uTime, j=fract(52.98*fract(dot(floor(w),vec2(.0671,.00584))));
  float fog=noise(w*.007+vec2(t*.05,t*.02))*.6+noise(w*.021-vec2(t*.07,0))*.4; fog=min(1.35,smoothstep(.28,.8,fog)*uFog+max(0.,uFog-1.)*.35);
  // Anything standing close by darkens what lies at its foot.
  float near=0.; for(int i=0;i<8;i++){ float a=float(i)*.785+j; near+=clamp((high(p+vec2(cos(a),sin(a))*(3.+4.*fract(j*7.+float(i)*.37)))-h-1.)*.055,0.,1.); }
  float open=1.-.62*min(1.,near*.24);
  vec3 c=s.rgb*vec3(.075,.108,.145)*uSky*open*(.35+.65*max(0.,dot(N,normalize(vec3(-.5,-.6,.6)))));
#ifdef STORM
  vec3 lum=vec3(.016,.02,.026)*uSky; float roof=max(roofed(p+uYard),uHigh.z>0.?roofed(p+uHigh.xy):0.), dry=smoothstep(.5,.57,roof), wet=1.-dry;
  // Fewer drops fall the closer it is to a roof, so the rain has no edge.
  float hard=uRain*(1.-smoothstep(.04,.56,roof));
  nm.z=max(nm.z,.42*uRain*wet);
#endif
  // flashlight
  vec2 d=uFlash.xy-p; float dist=length(d)+.001; vec2 dir=d/dist;
  // The beam leaves the man already as wide as his chest, so its edges are measured from a point behind the light.
  vec2 aim=vec2(cos(uFlash.z),sin(uFlash.z)), from=-d+aim*14.; float ahead=dot(-d,aim);
  float cone=0., air=0.;
  if(ahead>-3.&&dist<REACH) cone=uBeam*smoothstep(.52,.34,acos(clamp(dot(from/(length(from)+.001),aim),-1.,1.)))*smoothstep(REACH,90.,dist)*smoothstep(-3.,5.,ahead);
  if(cone>.002){
    float lit=reach(p,h,uFlash.xy,34.,OWN,abs(d.x*aim.y-d.y*aim.x),28,j); air=1.;
    for(int i=0;i<8;i++) if(high(p+d*(float(i)+j)*.125*max(0.,1.-OWN/dist))>42.) air=.15;
    float nl=max(0.,dot(N,normalize(vec3(d,30.+dist*.12))));
    float spec=pow(max(0.,dot(N,normalize(vec3(dir,1.6)))),30.)*nm.z;
    c+=cone*mix(1.,exp(-dist/210.),uThick)*lit*open*(s.rgb*nl*3.3*mix(.6,1.,smoothstep(10.,110.,dist))+spec*.55)*vec3(1.,.88,.66);
  }
  float spill=exp(-dist*dist/4600.); if(spill>.002) c+=s.rgb*spill*open*(.12+1.35*pow(max(0.,dot(N,normalize(vec3(d,26.)))),1.5))*vec3(1.,.85,.65);
  for(int i=0;i<uCount;i++){
    vec2 e=uL[i].xy-p; float l=length(e),a=max(0.,1.-l/uL[i].z); if(a<=0.) continue; a*=a;
    float lit=uL[i].w>0.?reach(p,h,uL[i].xy,46.,uL[i].w,1e4,18,j):1.;
    vec3 L=normalize(vec3(e,40.)); float spec=pow(max(0.,dot(N,normalize(L+vec3(0,0,1)))),28.)*nm.z;
    c+=a*lit*open*(s.rgb*max(0.,dot(N,L))*1.75+spec*.45)*uLC[i]+uLC[i]*a*fog*.10;
#ifdef STORM
    lum+=a*lit*uLC[i]*.5;
#endif
  }
  // A thick bank hides what stands far off, and hangs in the beam like a wall.
  float bank=uThick*(.55+.45*fog); vec3 haze=vec3(.024,.031,.035);
  c=c*(1.-.35*min(fog,1.2))+fog*vec3(.008,.0108,.013);
  c=mix(c,haze,bank*.55*smoothstep(60.,260.,dist));
  c+=cone*air*(.03+.13*fog+.16*exp(-dist/45.)+bank*.13*smoothstep(30.,140.,dist)*exp(-dist/260.))*vec3(1.,.92,.76);
#ifdef STORM
  if(uFlare>.002){
    // One hard light from low in the sky, through the fog as if it weren't there. Indoors only what gets in at the gaps.
    float shut=0.; for(int i=0;i<9;i++){ float l=(float(i)+j)*8.; shut=max(shut,(high(p+uSun.xy*l)-h-l*uSun.z-2.)*.12); }
    float hit=(1.-.8*min(1.,shut))*mix(1.,.24,dry)*uFlare; vec3 S=normalize(uSun);
    c+=hit*open*(s.rgb*(.3+1.15*max(0.,dot(N,S)))*1.55+pow(max(0.,dot(N,normalize(S+vec3(0,0,1)))),24.)*nm.z*.1)*vec3(.78,.9,1.12)+uFlare*wet*vec3(.012,.016,.022);
    lum+=uFlare*.38*vec3(.8,.92,1.1);
  }
  if(hard>.01){
    lum+=(cone*air*.75*exp(-dist/330.)+spill*.12)*vec3(1.,.92,.78);
    c+=min(lum,vec3(.6))*((fall(p,1.12,1.,hard)+fall(p,1.45,5.,hard)*.8)*.62+(h<34.?rings(floor(w),hard)*.55:0.));
  }
#endif
  float v=length((uv-.5)*vec2(1.,.8)), rim=1.-v*v*.9;
  // What shines by itself is added last, so neither the dark, the fog nor the edge of the screen dims a living body.
  if(nm.a>.505) c+=vec3(.10,.17,.13)*((nm.a-.51)/.49)*(.12+4.2*dot(s.rgb,vec3(.333)))*(.25+.75*N.z*N.z)/rim; else c+=s.rgb*nm.a*4.4;
  c=c/(c+.62)*1.5; c=pow(max(c,0.),vec3(.86));
  c*=rim;
  // A limited number of shades with a trace of dithering, so light falls in steps the way the art is drawn.
  ivec2 b=ivec2(p)&3; float dither=float(((b.x^b.y)&1)*8+(b.y&1)*4+(((b.x^b.y)>>1)&1)*2+((b.y>>1)&1))/16.-.47;
  o=vec4(floor(c*48.+.5+dither*.6)/48.,1.);
}`;

const FS_COPY = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D uSurf; uniform float uBright; void main(){ o=vec4(texture(uSurf,uv).rgb*uBright,1.); }`;

/** How near each step of the map is to being under a roof, from 0 in the open to 255 well inside. */
export function eaves(paint: Ground['paint'], cols: number, rows: number) {
  const out = new Uint8Array(cols * rows);
  for (const p of paint) if (p.roof) {
    const c = Math.cos(p.a), s = Math.sin(p.a), hw = p.hw + LEE, hh = p.hh + LEE, rx = Math.abs(c) * hw + Math.abs(s) * hh, ry = Math.abs(s) * hw + Math.abs(c) * hh;
    for (let j = Math.max(0, Math.floor((p.y - ry) / EAVES)); j <= Math.min(rows - 1, (p.y + ry) / EAVES); j++) for (let i = Math.max(0, Math.floor((p.x - rx) / EAVES)); i <= Math.min(cols - 1, (p.x + rx) / EAVES); i++) {
      const dx = (i + 0.5) * EAVES - p.x, dy = (j + 0.5) * EAVES - p.y;
      const inside = Math.min(hw - Math.abs(dx * c + dy * s), hh - Math.abs(dy * c - dx * s)), at = j * cols + i;
      if (inside > 0) out[at] = Math.max(out[at], Math.min(255, inside * 255 / (LEE + UNDERNEATH)));
    }
  }
  return out;
}

export class Renderer {
  width = 0;
  height = 0;
  lost = false;
  /** Scales the finished picture. Black stays black. */
  brightness = 1;
  /** Rain and lightning, for this frame only. A map without storms ignores it. */
  storm?: Weather;
  private roofs?: WebGLTexture;
  private storming?: { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
  /** 0 to 1: how brightly art queued from now on shines by itself in the dark. It lights nothing around it. Set it back to 0 after. */
  glow = 0;
  /** Smoke, fire and light in the air. Queue pieces between begin() and draw(). */
  readonly air = new Air();
  private world: Ground = { w: 16, h: 16, paint: [] };
  private markScale = 1;
  private land!: WebGLTexture;
  private tracks!: WebGLTexture;
  private flood?: WebGLTexture;
  /** From 0 to 1, how high a flood stands. Set it before draw(). */
  tide = 0;
  /** From 0 to 1, how fast that flood is rising or falling. */
  swell = 0;
  private gl: WebGL2RenderingContext;
  /** Whoever stands in water on this frame: where, and how much they stir it. */
  wades: [number, number, number][] = [];
  private prog!: Record<'ground' | 'shape' | 'decal' | 'marks' | 'light' | 'copy', { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }>;
  private data = new Float32Array(MAX_SHAPES * FLOATS);
  private count = 0;
  /** Everything queued before this lies flat, under the marks. */
  private flat = 0;
  /** An upper floor drawn over the rest: where in the queue it starts, where its own marks go, where it ends, its corner of the world, and how much of it shows. */
  private storey?: { from: number; flat: number; to: number; x: number; y: number; k: number; dark: number };
  private painting = false;
  private book?: Book;
  /** The sheet that stays, and the one this map needs, which is missing while it loads. */
  private sheet: ImageBitmap[] = [];
  private own?: { name: string; pages: ImageBitmap[] };
  private art: WebGLTexture[] = [];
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

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This device does not support WebGL 2.');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.setup(); this.resize(true); this.lost = false; });
    this.setup();
    this.resize(true);
  }

  private make(vs: string, fs: string) {
    const gl = this.gl;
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
  }
  private setup() {
    const gl = this.gl, make = (vs: string, fs: string) => this.make(vs, fs);
    this.storming = undefined;
    this.prog = {
      ground: make(VS_FULL, FS_GROUND), shape: make(VS_SHAPE, FS_SHAPE), decal: make(VS_SHAPE, FS_DECAL), marks: make(VS_FULL, FS_MARKS),
      light: make(VS_FULL, lightPass(false)), copy: make(VS_FULL, FS_COPY),
    };
    this.air.setup(gl, (vs, fs) => make(vs, fs).p);
    this.vaoEmpty = gl.createVertexArray()!;
    this.vaoShapes = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoShapes);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 6; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    this.from(0);
    this.hang();
    this.ground();
  }
  /** Points the shape attributes at the nth queued shape. */
  private from(n: number) {
    const gl = this.gl;
    for (let i = 0; i < 6; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, n * FLOATS * 4 + i * 16);
  }
  /** Loads the baked art, with what the map on screen needs. */
  async load(book: Book) {
    this.sheet = await this.pages(book.files('all'));
    this.book = book;
    this.hang();
    await this.turn();
  }
  /** Whether everything this map is drawn with is there. Until then the last picture stays up, and nothing should move. */
  get ready() { return !!this.book && (this.world.art === undefined || this.own?.name === this.world.art); }
  /** One sheet's three layers: colour; facing and height; gloss, glow and coverage. */
  private pages(urls: string[]) {
    return Promise.all(urls.map(async (u) => {
      const got = await fetch(u);
      if (!got.ok) throw new Error(`missing art: ${u}`);
      return createImageBitmap(await got.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    }));
  }
  /** Turns to the sheet this map needs. */
  private async turn() {
    const { art: name } = this.world;
    if (!this.book || this.ready || !name) return;
    const pages = await this.pages(this.book.files(name));
    // Another map may have been picked in the meantime, or this one twice.
    if (this.world.art !== name || this.ready) { for (const p of pages) p.close(); return; }
    for (const p of this.own?.pages ?? []) p.close();
    this.own = { name, pages };
    if (!this.lost) this.lay(pages, this.book.below);
  }
  /** Copies a sheet onto the texture, from a row down. */
  private lay(pages: ImageBitmap[], y: number) {
    const gl = this.gl;
    pages.forEach((img, i) => {
      gl.bindTexture(gl.TEXTURE_2D, this.art[i]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, img);
    });
  }
  private hang() {
    const gl = this.gl;
    for (const t of this.art) gl.deleteTexture(t);
    this.art = [0, 1, 2].map(() => this.texture(this.book?.w ?? 1, this.book?.h ?? 1, gl.LINEAR));
    this.lay(this.sheet, 0);
    if (this.own && this.book) this.lay(this.own.pages, this.book.below);
  }
  /** Loads a map, with the ground clean of any earlier run. */
  setGround(world: Ground) {
    const gl = this.gl;
    this.world = world;
    this.stamps.length = 0;
    gl.deleteTexture(this.decals);
    gl.deleteTexture(this.land);
    gl.deleteTexture(this.tracks);
    if (this.flood) gl.deleteTexture(this.flood);
    if (this.roofs) gl.deleteTexture(this.roofs);
    this.tide = 0;
    gl.deleteFramebuffer(this.fbDecals);
    this.ground();
    void this.turn();
  }
  private ground() {
    const gl = this.gl, { w, h, paint, land } = this.world, most = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    this.markScale = Math.min(1, most / w, most / h, Math.sqrt(MAX_MARKS / (w * h)));
    this.decals = this.texture(Math.floor(w * this.markScale), Math.floor(h * this.markScale), gl.LINEAR);
    this.fbDecals = this.target(this.decals);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.land = this.texture(land?.cols ?? 1, land?.rows ?? 1, gl.LINEAR);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, land?.cols ?? 1, land?.rows ?? 1, gl.RGBA, gl.UNSIGNED_BYTE, land?.pixels ?? new Uint8Array(4));
    // Two bytes a cell, so rows need not end on a multiple of four.
    this.tracks = this.texture(land?.cols ?? 1, land?.rows ?? 1, gl.LINEAR, 1, gl.RG8);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, land?.cols ?? 1, land?.rows ?? 1, gl.RG, gl.UNSIGNED_BYTE, land?.tracks ?? new Uint8Array(2));
    this.flood = undefined;
    if (land?.flood) {
      this.flood = this.texture(land.cols, land.rows, gl.LINEAR, 1, gl.R8);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, land.cols, land.rows, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(land.flood, (f) => Math.max(0, f + UNDER)));
    }
    this.roofs = undefined;
    if (this.world.stormy) {
      const cols = Math.ceil(w / EAVES), rows = Math.ceil(h / EAVES);
      this.roofs = this.texture(cols, rows, gl.LINEAR, 1, gl.R8);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.UNSIGNED_BYTE, eaves(paint, cols, rows));
      // Without it the storm can still be heard, and everything else is drawn as on any map.
      try { this.storming ??= this.make(VS_FULL, lightPass(true)); } catch (e) { console.warn('no storm:', e); }
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const p of paint) if (!p.boards) this.stamp(p.x, p.y, p.hw, p.hh, p.a, p.c[0], p.c[1], p.c[2], p.round ? 0 : 1);
  }
  /** Puts some rows of the land back on screen after `land.pixels` has changed under them. */
  freshLand(from: number, rows: number) {
    const { gl, world: { land } } = this;
    if (!land || this.lost) return;
    gl.bindTexture(gl.TEXTURE_2D, this.land);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, land.cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, land.pixels, from * land.cols * 4);
  }
  private texture(w: number, h: number, filter: number, levels = 1, format: number = this.gl.RGBA8) {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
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

  begin() { this.storm = undefined; this.count = this.flat = this.glow = 0; this.storey = undefined; this.air.begin(this.width, this.height); }
  /** Marks go on top of everything queued so far, and under everything queued after. */
  marks() { if (this.storey) this.storey.flat = this.count; else this.flat = this.count; }
  /** Everything queued so far is on the ground. What follows, up to `level`, is a floor over it, and the ground is seen dimly past its edges. `k` from 0 to 1 is how much of it shows, and `dark` how much of its light the ground loses. */
  storeyFrom(x: number, y: number, k: number, dark = 0.62) { this.storey = { from: this.count, flat: this.count, to: Infinity, x, y, k, dark }; }
  /** What follows is never faded. */
  level() { if (this.storey) this.storey.to = this.count; }
  /** Queue a piece of baked art. `r` is where it sits on the sheet as fractions, and a negative half-size mirrors it. */
  sprite(r: readonly [number, number, number, number], x: number, y: number, hw: number, hh: number, rot: number, z: number, red = 1, green = 1, blue = 1, gloss = 1, tall = 1) {
    if (this.painting) { this.stamps.push(x, this.world.h - y, hw, -hh, -rot, 2, 0, 0, red, green, blue, 0, r[0], r[1], r[2], r[3], 0, 0, 0, 0, 0, 0, 0, 0); return; }
    const m = Math.max(Math.abs(hw), Math.abs(hh)) * 1.5;
    if (this.count >= MAX_SHAPES || x < -m || y < -m || x > this.width + m || y > this.height + m) return;
    this.data.set([x, y, hw, hh, rot, 2 + this.glow * 0.4, z / 128, tall, red, green, blue, gloss, r[0], r[1], r[2], r[3], 0, 0, 0, 0, 0, 0, 0, 0], this.count++ * FLOATS);
  }
  /**
   * Queue a limb: one drawing bent through three joints. `from` and `to` say where the first and last joints lie along
   * the drawing, as fractions, and a negative half-width mirrors it.
   */
  limb(r: readonly [number, number, number, number], ax: number, ay: number, bx: number, by: number, cx: number, cy: number, half: number, from: number, to: number, z: number, red = 1, green = 1, blue = 1, gloss = 1, tall = 1) {
    if (this.painting) { const h = this.world.h; ay = h - ay; by = h - by; cy = h - cy; half = -half; }
    // Hands and feet reach past the last joint.
    const len = Math.hypot(bx - ax, by - ay) + Math.hypot(cx - bx, cy - by), pad = Math.abs(half) + len / (to - from) * Math.max(from, 1 - to);
    const x0 = Math.min(ax, bx, cx) - pad, x1 = Math.max(ax, bx, cx) + pad, y0 = Math.min(ay, by, cy) - pad, y1 = Math.max(ay, by, cy) + pad;
    const row = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, from, 3 + (this.painting ? 0 : this.glow * 0.4), z / 128, tall, red, green, blue, gloss, r[0], r[1], r[2], r[3], ax, ay, bx, by, cx, cy, half, to];
    if (this.painting) this.stamps.push(...row);
    else if (this.count < MAX_SHAPES && x1 > 0 && y1 > 0 && x0 < this.width && y0 < this.height) this.data.set(row, this.count++ * FLOATS);
  }
  /** Queue a shape in screen space. kind 0 = ellipse, 1 = box. z is its height, which decides the shadow it throws. */
  shape(kind: 0 | 1, x: number, y: number, hw: number, hh: number, rot: number, z: number, r: number, g: number, b: number, gloss = 0) {
    const m = Math.max(hw, hh);
    if (this.count >= MAX_SHAPES || x < -m * 1.5 || y < -m * 1.5 || x > this.width + m * 1.5 || y > this.height + m * 1.5) return;
    this.data.set([x, y, hw, hh, rot, kind, z / 128, 0, r, g, b, gloss, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], this.count++ * FLOATS);
  }
  /** Paint a permanent mark on the ground, in world space. */
  stamp(x: number, y: number, hw: number, hh: number, rot: number, r: number, g: number, b: number, kind: 0 | 1 = 0) {
    this.stamps.push(x, this.world.h - y, hw, hh, -rot, kind, 0, 0, r, g, b, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  /** While this runs, art is painted into the ground for good. Positions are then in the world. */
  onGround(draw: () => void) {
    this.painting = true;
    draw();
    this.painting = false;
  }
  private pin(u: (n: string) => WebGLUniformLocation | null) { ['uColor', 'uForm', 'uExtra'].forEach((n, i) => this.bind(2 + i, this.art[i], u(n))); }

  /** `fog` is how thick it hangs here, where 1 is usual. `thick`, from 0 to 1, is a bank of it closing in and cutting the light short. `sky` is how much of the night's own light gets in. */
  draw(camX: number, camY: number, time: number, flash: Flashlight, lights: Light[], fog = 1, thick = 0, sky = 1) {
    if (this.lost || !this.ready) return;
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);

    while (this.stamps.length) {
      const batch = new Float32Array(this.stamps.splice(0, MAX_SHAPES * FLOATS));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbDecals);
      gl.viewport(0, 0, Math.floor(this.world.w * this.markScale), Math.floor(this.world.h * this.markScale));
      gl.useProgram(this.prog.decal.p);
      gl.uniform2f(this.prog.decal.u('uRes'), this.world.w, this.world.h);
      this.pin(this.prog.decal.u);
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
    gl.uniform1f(g.u('uDeep'), this.world.deep ?? 1e9);
    gl.uniform1f(g.u('uTime'), time % 3600);
    gl.uniform1f(g.u('uFlow'), this.world.flow ?? 1);
    this.bind(1, this.land, g.u('uLand'));
    this.bind(2, this.tracks, g.u('uTracks'));
    this.bind(3, this.flood ?? this.tracks, g.u('uFlood'));
    gl.uniform1f(g.u('uTide'), this.flood ? this.tide : 0);
    gl.uniform1f(g.u('uSwell'), this.swell);
    const stir = this.wades.slice(0, MAX_WADES);
    gl.uniform1i(g.u('uWades'), stir.length);
    if (stir.length) gl.uniform3fv(g.u('uWade'), stir.flat());
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * FLOATS);
    this.batch(0, this.flat);
    this.stains(camX, camY, 1);
    const up = this.storey;
    this.batch(this.flat, up?.from ?? this.count);
    if (up) {
      // The yard sinks into the dark, and everything on it is far below whatever stands up here.
      const dim = 1 - up.dark * up.k, to = Math.min(up.to, this.count);
      gl.enable(gl.BLEND);
      gl.blendColor(dim, dim, dim, 1 - up.k);
      gl.blendFuncSeparate(gl.ZERO, gl.CONSTANT_COLOR, gl.ZERO, gl.CONSTANT_ALPHA);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
      gl.useProgram(this.prog.copy.p);
      gl.bindVertexArray(this.vaoEmpty);
      this.bind(0, this.lit, this.prog.copy.u('uSurf'));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.disable(gl.BLEND);
      this.batch(up.from, up.flat, up.k);
      this.stains(up.x, up.y, up.k);
      this.batch(up.flat, to, up.k);
      this.batch(to, this.count);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbLit);
    const air_ = this.roofs && this.storming ? this.storm : undefined, l = air_ ? this.storming! : this.prog.light;
    gl.useProgram(l.p);
    if (air_) {
      const { rain, flash: flare, from } = air_;
      this.bind(2, this.roofs!, l.u('uRoof'));
      // The same part of the sheet that the pictures use, which ends on a whole step.
      gl.uniform2f(l.u('uWorld'), Math.ceil(this.world.w / EAVES) * EAVES, Math.ceil(this.world.h / EAVES) * EAVES);
      gl.uniform2f(l.u('uYard'), air_.x, air_.y);
      gl.uniform3f(l.u('uHigh'), up?.x ?? 0, up?.y ?? 0, up ? 1 : 0);
      gl.uniform1f(l.u('uRain'), rain);
      gl.uniform1f(l.u('uReach'), 580 - 220 * rain);
      gl.uniform1f(l.u('uSlant'), air_.slant);
      gl.uniform1f(l.u('uFlare'), flare);
      gl.uniform3f(l.u('uSun'), Math.cos(from), Math.sin(from), 0.85);
      // Rain washes most of the fog out of the air.
      fog *= 0.55;
      thick *= 0.5;
    }
    this.bind(0, this.surf, l.u('uSurf'));
    this.bind(1, this.norm, l.u('uNorm'));
    gl.uniform2f(l.u('uRes'), this.width, this.height);
    gl.uniform2f(l.u('uCam'), camX, camY);
    gl.uniform3f(l.u('uFlash'), flash.x, flash.y, flash.angle);
    gl.uniform1f(l.u('uTime'), time % 3600);
    gl.uniform1f(l.u('uFog'), fog);
    gl.uniform1f(l.u('uThick'), thick);
    gl.uniform1f(l.u('uSky'), sky);
    gl.uniform1f(l.u('uBeam'), flash.on === false ? 0 : 1);
    const n = Math.min(lights.length, MAX_LIGHTS);
    for (let i = 0; i < n; i++) {
      const q = lights[i];
      this.lp.set([q.x, q.y, q.radius, q.clear ?? 0], i * 4);
      this.lc.set([q.r, q.g, q.b], i * 3);
    }
    gl.uniform1i(l.u('uCount'), n);
    gl.uniform4fv(l.u('uL'), this.lp);
    gl.uniform3fv(l.u('uLC'), this.lc);
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.air.draw(gl, this.surf, this.norm, time, flash.on === false ? { ...flash, x: -1e4, y: -1e4 } : flash, lights);
    gl.bindVertexArray(this.vaoEmpty);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.prog.copy.p);
    this.bind(0, this.lit, this.prog.copy.u('uSurf'));
    gl.uniform1f(this.prog.copy.u('uBright'), this.brightness);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Lays what has been painted on the ground over what is drawn so far. */
  private stains(x: number, y: number, fade: number) {
    const gl = this.gl;
    const m = this.prog.marks;
    gl.useProgram(m.p);
    gl.uniform2f(m.u('uRes'), this.width, this.height);
    gl.uniform2f(m.u('uCam'), x, y);
    gl.uniform2f(m.u('uWorld'), this.world.w, this.world.h);
    this.bind(0, this.decals, m.u('uDecals'));
    this.bind(1, this.land, m.u('uLand'));
    this.bind(2, this.flood ?? this.tracks, m.u('uFlood'));
    gl.uniform1f(m.u('uFade'), fade);
    gl.uniform1f(m.u('uTide'), this.flood ? this.tide : 0);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }
  /** Draws a run of the queued shapes. */
  private batch(from: number, to: number, fade = 1) {
    const gl = this.gl, { p, u } = this.prog.shape;
    if (to <= from) return;
    gl.useProgram(p);
    gl.uniform2f(u('uRes'), this.width, this.height);
    gl.uniform1f(u('uFade'), fade);
    this.pin(u);
    gl.bindVertexArray(this.vaoShapes);
    this.from(from);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
    this.from(0);
  }
  private bind(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation | null) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }
}
