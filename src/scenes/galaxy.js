// ─────────────────────────────────────────────────────────────────────────────
// 9.5 – 12.3 s   "a turn of the galaxy"
// Rings of light are star trails. Close the shutter and they shrink to points;
// lean each orbit a little further than the last and the circles crowd into arms —
// which is, in fact, how a spiral galaxy works (Lin–Shu density waves).
// ─────────────────────────────────────────────────────────────────────────────
import { TAU, lerp, prog, sstep, smooth, outQuint, inOutCubic, spring, hash, orbit } from '../math.js';
import { GLSL_COMMON, HEX } from '../palette.js';
import { drawNumber } from '../type.js';
import { handAngle } from './year.js';

const ARCS = 1500, SEG = 60, PTS = 210000;
const ORBIT = `
uniform vec3 uCamPos;uniform mat3 uCam;uniform float uTan,uM,uTime,uAsp;
const float PIT=2.35;                                 // how tightly the arms wind
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float R(int i,int k){return float(pcg(pcg(uint(i))+uint(k))>>8u)/16777216.;}
float gs(float a,float b){return sqrt(-2.*log(max(a,1e-5)))*cos(6.2831853*b);}
vec3 star(float a,float th,float y,float arm,float spread){
  // uniform on a circle  →  gathered on a leaning ellipse
  float ph=PIT*log(a/.32);
  float pat=uTime*.55;                                // pattern speed
  float ang=th+uTime*mix(.42,1.05/sqrt(a*a*.6+.35),uM);
  float tgt=ph+arm*3.14159265+spread+pat;
  float dl=mod(tgt-ang+3.14159265,6.2831853)-3.14159265;
  ang+=dl*uM*step(-.5,arm)*.96;
  vec2 e=vec2(cos(ang-ph-pat),sin(ang-ph-pat));e.y*=mix(1.,.86,uM);
  float c=cos(ph+pat),s=sin(ph+pat);
  vec2 q=a*vec2(e.x*c-e.y*s,e.x*s+e.y*c);
  return vec3(q.x,y*uM,q.y);
}
vec4 proj(vec3 p,out float z){vec3 v=transpose(uCam)*(p-uCamPos);z=-v.z;return vec4(v.xy/(uTan*vec2(uAsp,1.)),-.01,z);}
`;
const VS_ARC = GLSL_COMMON + ORBIT + `
uniform float uLen,uGain;out vec3 vC;out float vE;
void main(){
  int i=gl_InstanceID;float r1=R(i,1),r2=R(i,2),r3=R(i,3),r4=R(i,4);
  float a=.10+6.6*pow(r1,.80);
  int sg=gl_VertexID/6,c=gl_VertexID%6;float sd=(c==1||c==2||c==4)?1.:-1.;float ed=(c==2||c==4||c==5)?1.:0.;
  float s=(float(sg)+ed)/${SEG}.;
  float len=6.2831853*uLen*mix(1.,.25+1.5*r4,smoothstep(1.,.8,uLen));
  vec3 A=star(a,r2*6.2831853-len*(1.-s),0.,-1.,0.),B=star(a,r2*6.2831853-len*(1.-s)+.01,0.,-1.,0.);
  float z,z2;vec4 p=proj(A,z),q=proj(B,z2);
  vec2 d=normalize((q.xy/q.w-p.xy/p.w)*vec2(uAsp,1.)+1e-7),n=vec2(-d.y,d.x);
  float w=mix(.9,2.0,r3*r3*r3)/540.;
  p.xy+=n*sd*w*vec2(1./uAsp,1.)*p.w;p.xy+=uJit/uRes*2.*p.w;
  gl_Position=z<.2?vec4(2.,2.,2.,1.):p;
  vE=sd;float fade=mix(1.,pow(s,1.6),smoothstep(1.,.86,uLen));
  vec3 col=mix(vec3(1.,.72,.42),vec3(.62,.78,1.),smoothstep(.2,.8,r4));col=mix(col,vec3(1.,.36,.16),step(.94,R(i,5)));
  vC=col*fade*uGain*(.014+1.7*pow(r3,6.));
}`;
const FS_ARC = GLSL_COMMON + `in vec3 vC;in float vE;out vec4 o;void main(){o=vec4(vC*smoothstep(1.,.45,abs(vE)),0.);}`;
const VS_PT = GLSL_COMMON + ORBIT + `
uniform float uGain;flat out vec3 vC;
void main(){
  int i=gl_VertexID;float k=R(i,0),r1=R(i,1),r2=R(i,2),r3=R(i,3),r4=R(i,4),r5=R(i,5);int cl=i/46;
  vec3 P,c;float sz=1.2,g;
  if(k<.13){                                          // bulge
    float a=.04+.75*pow(r1,1.5);float y=gs(r3,r4)*.17*exp(-a*1.1);P=star(a,r2*6.2831853,y,-1.,0.);c=vec3(1.,.66,.34);g=.20;
  }else if(k<.40){                                    // old disc
    float a=.25-1.45*log(max(r1,.015));P=star(a,r2*6.2831853,gs(r3,r4)*.05,-1.,0.);c=mix(vec3(1.,.62,.38),vec3(.55,.60,.95),smoothstep(.6,3.2,a));g=.20;
  }else{                                              // arms: young, blue, born in clusters
    float ca=.42+4.7*pow(R(cl,11),.78),a=mix(.42+4.7*pow(r1,.78),ca+gs(r3,r5)*.10,.62);
    float sp=gs(r3,r4)*(.085+.035*a)+(R(cl,12)-.5)*(.16+.06*a);float arm=step(.5,R(cl,13));
    if(R(cl,14)>.86)sp+=.75+.25*R(cl,15);              // spurs
    P=star(a,r2*6.2831853,gs(r5,r2)*.035,arm,sp);
    c=mix(vec3(.42,.62,1.),vec3(.90,.90,1.),r4);g=.42*exp(-a*.12);
    if(R(cl,16)>.90&&r5>.55){c=vec3(1.,.16,.12);g=.95;sz=1.5;}   // H-II regions
    if(r4>.993){c=vec3(.80,.90,1.);g=3.6;sz=2.2;}
  }
  float z;vec4 p=proj(P,z);p.xy+=uJit/uRes*2.*p.w;gl_Position=z<.2?vec4(2.,2.,2.,1.):p;
  float ps=sz*(uRes.y/1080.)*clamp(10./z,.6,3.2);gl_PointSize=max(ps,1.);
  vC=c*g*uGain*min(ps*ps,1.6)*(.4+1.2*r3);
}`;
const FS_PT = GLSL_COMMON + `flat in vec3 vC;out vec4 o;void main(){vec2 d=gl_PointCoord*2.-1.;o=vec4(vC*smoothstep(1.15,.2,length(d)),0.);}`;
// thin volumetric disc: warm core, blue arms, dust on the inner edge of each arm
const FS_HAZE = GLSL_COMMON + ORBIT + `
uniform float uGain,uS;out vec4 o;
void main(){
  vec2 px=(gl_FragCoord.xy-.5*uRes)/uRes.y*2.*uTan;vec3 rd=normalize(uCam*vec3(px,-1.)),ro=uCamPos;
  float pat=uTime*.55;vec3 acc=vec3(0.);float T=1.;
  float H=.42;float i0=1./(abs(rd.y)<1e-3?1e-3:rd.y);float ta=(H-ro.y)*i0,tb=(-H-ro.y)*i0;if(ta>tb){float x=ta;ta=tb;tb=x;}
  float ds=(tb-ta)/12.;
  for(int i=0;i<12;i++){
    vec3 p=ro+rd*(ta+ds*(float(i)+uS));float a=length(p.xz);if(a>7.||ta<0.)continue;
    float ph=2.35*log(max(a,.05)/.32)+pat,an=atan(p.z,p.x);
    float w=cos(2.*(an-ph));                           // two arms
    float n=fbm(mat2(cos(ph),sin(ph),-sin(ph),cos(ph))*p.xz*2.3+7.);
    float arm=pow(.5+.5*w,3.4)*smoothstep(.25,1.1,a);
    float disc=exp(-a*.82),yy=exp(-abs(p.y)*15.);
    float bul=exp(-length(p*vec3(1.,1.5,1.))*4.2);
    vec3 e=vec3(1.,.62,.30)*bul*3.1+(vec3(.20,.34,1.)*arm*3.4+vec3(.75,.42,.36)*.42)*disc*yy*(.15+1.7*n*n*1.6)*2.0;
    e+=vec3(1.,.16,.10)*arm*disc*yy*smoothstep(.54,.72,n)*3.6;
    float wd=cos(2.*(an-ph+.36));float dust=pow(.5+.5*wd,3.)*smoothstep(.3,.8,a)*exp(-a*.55)*exp(-abs(p.y)*22.)*smoothstep(.28,.60,n)*15.+disc*yy*.8;
    float dt=min(ds,.6);acc+=T*e*dt*.55;T*=exp(-dust*dt);
  }
  o=vec4(acc*uGain,(1.-T)*min(uGain,1.));
}`;
const FS_BG = GLSL_COMMON + `
uniform sampler2D uNum;uniform float uNumA,uLit,uZoom;out vec4 o;
void main(){
  vec2 u=(gl_FragCoord.xy+uJit)/uRes;vec2 q=(u-.5)*vec2(uRes.x/uRes.y,1.);
  vec3 c=mix(vec3(.0045,.0035,.017),vec3(.010,.006,.030),smoothstep(.9,.0,length(q)));
  float a=textureLod(uNum,vec2(u.x,1.-u.y),0.).a;
  float glow=exp(-length(q*vec2(.8,1.))*2.6);
  vec3 n=mix(BONE*.92,vec3(.036,.022,.085)+vec3(1.,.40,.18)*glow*.50,uLit);
  c=mix(c,n,a*uNumA);
  o=vec4(c,1.);
}`;
const FS_HAND = GLSL_COMMON + `uniform float uA;in float vE;out vec4 o;void main(){o=vec4(FIELD*1.15,1.)*uA*smoothstep(1.,.7,abs(vE));}`;
const VS_HAND = GLSL_COMMON + ORBIT + `uniform float uHand,uLenH;out float vE;
void main(){int c=gl_VertexID;float sd=(c==1||c==2||c==4)?1.:-1.;float ed=(c==2||c==4||c==5)?1.:0.;vec2 d=vec2(sin(uHand),-cos(uHand)),n=vec2(-d.y,d.x);
vec2 q=d*mix(-.75,uLenH,ed)+n*sd*.040;float z;vec4 p=proj(vec3(q.x,0.,q.y),z);p.xy+=uJit/uRes*2.*p.w;gl_Position=p;vE=sd;}`;
const COPY = GLSL_COMMON + `uniform sampler2D uTex;out vec4 o;void main(){o=texture(uTex,gl_FragCoord.xy/uRes);}`;

const TO = '7 258 098 960 000 000';

export function createGalaxy(G, { W, H }) {
  const { gl } = G, arc = G.program(FS_ARC, VS_ARC), pt = G.program(FS_PT, VS_PT), haze = G.program(FS_HAZE), bg = G.program(FS_BG), hand = G.program(FS_HAND, VS_HAND), copy = G.program(COPY);
  const half = G.target(W >> 1, H >> 1), num = G.canvasTexture(W, H);
  return {
    render(t, base, tgt) {
      const m = inOutCubic(prog(t, 9.95, 11.15)), tilt = inOutCubic(prog(t, 9.85, 11.35));
      const pitch = lerp(Math.PI / 2, 0.70, tilt) - 0.17 * smooth(prog(t, 11.0, 12.2)), az = -0.55 * tilt - 0.42 * prog(t, 10.6, 12.4);
      const cam = orbit(az, pitch, lerp(12.43, 8.9, tilt) - 3.1 * prog(t, 10.9, 12.1) ** 1.7, [0, 0, 0]);
      const ro = -0.20 * tilt, b = cam.basis, cr = Math.cos(ro), sr = Math.sin(ro); // a little roll: no horizon out here
      const B = [0, 1, 2].map((i) => b[i] * cr + b[i + 3] * sr).concat([0, 1, 2].map((i) => -b[i] * sr + b[i + 3] * cr), b.slice(6));
      const time = 1.5 * (t - 9.5) + 1.1 * Math.max(0, t - 10.2) + 0.9 * Math.max(0, t - 10.9);
      const cu = { ...base, uCamPos: cam.pos, uCam: B, uTan: Math.tan(0.2443), uM: m, uTime: time, uAsp: W / H };
      // number
      const c = num.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.setTransform(H / 1080, 0, 0, H / 1080, 0, 0); c.fillStyle = c.strokeStyle = HEX.bone;
      const tf = base.tf ?? t, slots = [...TO].map((ch, i) => {
        const r = TO.length - 1 - i, born = 9.50 + r * 0.018;
        const settle = 9.95 + i * 0.022;
        return { ch: ch === ' ' ? ' ' : tf < settle ? String(Math.floor(hash(Math.floor((tf - 9) * 30) + i * 17) * 10)) : ch, p: outQuint((t - born) / 0.5), h: 0.12 + 0.88 * outQuint((t - born) / 0.55) };
      });
      if (t > 9.5) drawNumber(c, slots, 960, 500, 1760, 640, { s: 31, gap: 14, space: 20 });
      num.upload();
      G.draw(bg, { ...base, uNum: num, uNumA: sstep(9.5, 9.62, t), uLit: sstep(10.35, 11.1, t) }, tgt);
      // haze (half resolution)
      const hz = sstep(10.35, 11.35, t);
      if (hz > 0.001) {
        G.draw(haze, { ...cu, uRes: [half.w, half.h], uGain: hz * 1.5, uS: base.uS ?? 0.5 }, half);
        G.draw(copy, { uRes: [W, H], uTex: half }, tgt, { blend: [gl.ONE, gl.ONE_MINUS_SRC_ALPHA] });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, tgt.fbo); gl.viewport(0, 0, tgt.w, tgt.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const len = t < 9.62 ? 1 : 1 - 0.9985 * inOutCubic(prog(t, 9.62, 10.55));
      G.setUniforms(arc, { ...cu, uLen: len, uGain: lerp(0.22, 1.7, sstep(9.85, 10.5, t)) * (1 - 0.55 * sstep(10.6, 11.2, t)) }); gl.drawArraysInstanced(gl.TRIANGLES, 0, SEG * 6, ARCS);
      const pg = sstep(9.9, 10.9, t);
      if (pg > 0.001) { G.setUniforms(pt, { ...cu, uGain: pg * 1.75 }); gl.drawArrays(gl.POINTS, 0, PTS); }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      G.setUniforms(hand, { ...cu, uHand: handAngle(t), uLenH: lerp(12, 4.9, tilt), uA: 1 }); gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disable(gl.BLEND);
    },
  };
}
