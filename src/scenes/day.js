// ─────────────────────────────────────────────────────────────────────────────
// 4.5 – 7.0 s   "a day"
// 86400 as white-on-white architecture. Nothing but the sun makes it legible:
// one full day sweeps over it, then the night shift switches the windows on.
// ─────────────────────────────────────────────────────────────────────────────
import { lerp, prog, sstep, smooth, outCubic, inOutCubic, inOutQuint, outQuint, spring, curve, colorCurve, orbit, srgb } from '../math.js';
import { GLSL_COMMON } from '../palette.js';
import { createSDF } from '../sdf.js';
import { drawNumber, slotsOf } from '../type.js';

const TW = 2048, TH = 1024, DW = 14, DH = 7;          // SDF texture ↔ world plate
export const DAY_TYPE = { s: 96, gap: 40, space: 0 }; // at 1700 × 420 design px = 10 world units wide
export const PX = 10 / 1700;

const FS = GLSL_COMMON + `
out vec4 o;
uniform vec3 uCamPos;uniform mat3 uCam;uniform float uTan;
uniform sampler2D uSdf;uniform vec2 uDom;uniform float uHt[5];uniform float uMaxH;
uniform vec3 uSun,uSunC,uAmb,uHor,uZen,uGlow;uniform float uDisc;uniform float uSunR,uNight,uT,uHand,uHandA,uCloud,uTrail,uHaze;
float s2(vec2 q){vec2 h=uDom*.5-.02,c=clamp(q,-h,h);return textureLod(uSdf,c/uDom+.5,0.).r+length(q-c);}
float ht(float x){float i=clamp(x/2.0+2.5,0.,4.999);return uHt[int(i)];}
float map(vec3 p){float d=s2(p.xz),h=ht(p.x);vec2 w=vec2(d,p.y-h);return min(max(w.x,w.y),0.)+length(max(w,0.));}
vec2 g2(vec2 q){float e=.034;return normalize(vec2(s2(q+vec2(e,0))-s2(q-vec2(e,0)),s2(q+vec2(0,e))-s2(q-vec2(0,e)))+1e-6);}
float shadow(vec3 p,vec3 l){
  if(l.y<.005)return 0.;
  float t=.015,r=1.;float tm=(uMaxH-p.y)/l.y;
  for(int i=0;i<44;i++){if(t>tm||t>9.)break;float d=map(p+l*t);if(d<.0015)return 0.;r=min(r,26.*d/t);t+=clamp(d,.012,.5);}
  return smoothstep(0.,1.,clamp(r,0.,1.));
}
vec3 sky(vec3 rd){
  float h=max(rd.y,0.);
  vec3 c=mix(uHor,uZen,smoothstep(0.,.34,h));
  float a=acos(clamp(dot(rd,uSun),-1.,1.));
  c+=uGlow*(exp(-a*7.)*.8+exp(-a*2.2)*.35);
  c=mix(c,mix(vec3(1.3,.62,.22),vec3(1.55,1.09,.58),uDisc),smoothstep(uSunR,uSunR-.0016,a)*step(0.,rd.y+.02));
  return c;
}
vec3 windows(vec3 p,vec3 n,float h,out float on){ // tiny lit rooms, switched on one by one
  float u=abs(n.x)>abs(n.z)?p.z:p.x;float fl=h/6.;
  vec2 g=vec2(u/.092,p.y/fl);vec2 id=floor(g),f=fract(g);
  float hs=h21(id+floor(p.xz*1.3)*17.+vec2(3.,11.)),k=h21(id*1.7+31.+floor(p.xz));
  on=step(.18,f.x)*step(f.x,.82)*step(.24,f.y)*step(f.y,.80)*step(hs*1.25,uNight*1.0)*step(.5,id.y);
  return mix(vec3(1.5,.70,.22),vec3(1.4,1.05,.68),k)*(.55+1.1*k);
}
void main(){
  vec2 px=(gl_FragCoord.xy+uJit-.5*uRes)/uRes.y*2.*uTan;
  vec3 rd=normalize(uCam*vec3(px,-1.)),ro=uCamPos,col;
  float tg=rd.y<-1e-4?-ro.y/rd.y:1e5;
  float t=rd.y<-1e-4&&ro.y>uMaxH?(uMaxH-ro.y)/rd.y:0.;bool hit=false;
  if(rd.y<.2)for(int i=0;i<84;i++){
    if(t>tg||t>40.)break;vec3 p=ro+rd*t;if(p.y>uMaxH+.01&&rd.y>=0.)break;
    float d=map(p);if(d<.0012*max(1.,t*.12)){hit=true;break;}t+=d*.94;
  }
  if(!hit)t=tg;
  if(t>60.){o=vec4(sky(rd),1.);return;}
  vec3 p=ro+rd*t;float d2=s2(p.xz),h=ht(p.x);
  vec3 n=vec3(0,1,0);bool roof=false,wall=false;
  if(hit){if(p.y>h-.006)roof=true;else{vec2 g=g2(p.xz);n=vec3(g.x,0.,g.y);wall=true;}}
  float alb=.84;
  // sun
  float nl=max(dot(n,uSun),0.);float sh=nl>0.&&uSunC.r>.002?shadow(p+n*.012,uSun):0.;
  float cl=1.-uCloud*smoothstep(.50,.66,fbm(p.xz*.30+vec2(uT*2.6,uT*.9)));
  // sky visibility: narrow courtyards go dark
  float ao=1.;
  if(!hit){float s=0.;for(int i=0;i<3;i++){float r=.16+.32*float(i);vec2 g=g2(p.xz);s+=clamp((s2(p.xz+g*r)+.02)/(r+.35*uMaxH),0.,1.);}ao=mix(.36,1.,clamp(.33*s*1.15+.35*smoothstep(0.,.8,d2),0.,1.));ao*=mix(.72,1.,smoothstep(0.,.10,d2));}
  else if(wall)ao=mix(.42,.80,smoothstep(0.,h,p.y));
  vec3 lit=uSunC*nl*sh*cl+uAmb*ao;
  lit+=uSunC*.13*(wall?1.-.6*p.y/max(h,.01):.25)*max(uSun.y,0.)*ao;       // floor bounce
  col=alb*lit;
  if(roof)col*=mix(.93,1.,smoothstep(-.012,-.03,d2));                        // hairline parapet
  // night shift
  if(uNight>.001){
    if(wall){float on;vec3 w=windows(p,n,h,on);col+=w*on*1.25;col+=vec3(1.,.40,.10)*.10*uNight*exp(-p.y*5.);}
    if(!hit)col+=vec3(1.,.42,.12)*uNight*.20*exp(-max(d2,0.)*3.4);
    if(roof)col+=vec3(1.0,.62,.34)*uNight*.95*smoothstep(.020,.006,abs(d2+.045));
  }
  // long-exposure traffic: light trails that follow the buildings — and will become the rings of a year
  if(uTrail>.001&&!hit){
    float a=atan(p.z,p.x)+PI;
    for(int i=0;i<7;i++){
      float k=float(i),r=.13+.085*k+(k>2.?.06:0.);float on=smoothstep(k*.10,k*.10+.35,uTrail);
      float fl=.55+.45*vnoise(vec2(a*9.+uT*(k<3.?-38.:38.)+k*7.,k*3.1));
      float w=smoothstep(.016,.004,abs(d2-r))+.22*exp(-abs(d2-r)*26.);
      col+=(k<3.?vec3(1.5,1.12,.72):vec3(1.7,.13,.03))*w*on*fl*1.05;
    }
  }
  // the hand, laid over the terrain
  if(uHandA>.001){
    vec2 hd=vec2(sin(uHand),-cos(uHand));float al=dot(p.xz,hd),cr=abs(dot(p.xz,vec2(-hd.y,hd.x)));
    float m=smoothstep(.046,.036,cr)*step(-.75,al);m=max(m,smoothstep(.150,.138,length(p.xz)));
    col=mix(col,FIELD*(.55+.75*clamp(lit.r,0.,1.)+.8*uNight),m*uHandA);
  }
  col=mix(col,sky(normalize(vec3(rd.x,.0,rd.z))),smoothstep(10.,34.,t)*uHaze);
  o=vec4(col,1.);
}`;

const c = srgb;
const K = {
  sun: colorCurve([[4.4, [1.5, 0.40, 0.10]], [4.8, [1.75, 0.66, 0.24]], [5.15, [1.22, 0.93, 0.62]], [5.5, [1.06, 0.96, 0.80]], [5.85, [1.20, 0.80, 0.40]], [6.1, [1.75, 0.52, 0.14]], [6.28, [0.9, 0.14, 0.07]], [6.38, [0, 0, 0]]]),
  amb: colorCurve([[4.4, [0.42, 0.11, 0.12]], [4.8, [0.30, 0.17, 0.30]], [5.2, [0.22, 0.27, 0.46]], [5.5, [0.25, 0.32, 0.48]], [5.9, [0.27, 0.22, 0.43]], [6.15, [0.26, 0.10, 0.32]], [6.4, [0.085, 0.045, 0.19]], [6.7, [0.026, 0.020, 0.095]], [7.1, [0.026, 0.020, 0.095]]]),
  hor: colorCurve([[4.4, [1.0, 0.26, 0.07]], [4.7, [1.0, 0.42, 0.17]], [5.0, [0.98, 0.60, 0.40]], [5.5, [0.74, 0.80, 0.88]], [6.2, [0.7, 0.25, 0.2]], [6.6, [0.03, 0.03, 0.10]]]),
  zen: colorCurve([[4.4, [0.92, 0.12, 0.03]], [4.7, [0.72, 0.11, 0.10]], [5.1, [0.40, 0.30, 0.62]], [6.6, [0.02, 0.02, 0.07]]]),
};
export const SKY0 = [0.94, 0.15, 0.04];

export function createDay(G) {
  const prg = G.program(FS), tex = G.floatTexture(TW, TH);
  const k = TW / DW, sdf = createSDF(TW, TH)((x) => {
    x.setTransform(k * PX, 0, 0, k * PX, TW / 2, TH / 2); drawNumber(x, slotsOf('86400'), 0, 0, 1700, 500, DAY_TYPE);
  });
  for (let i = 0; i < sdf.length; i++) sdf[i] /= k;
  tex.upload(sdf);
  return {
    render(t, base, tgt) {
      // the sun is the drop from the last shot: it hangs for a breath, then the whole day falls over
      const u = prog(t, 4.6, 6.36), ph = Math.PI * 0.98 * (0.55 * smooth(u) + 0.45 * u);
      const el = 0.066 + 0.80 * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 1.1 - 0.14 * sstep(0.92, 1, u);
      const sun = [Math.sin(ph) * Math.cos(el), Math.sin(el), -Math.cos(ph) * Math.cos(el)];
      const crane = inOutCubic(prog(t, 4.60, 5.5)), over = inOutCubic(prog(t, 6.42, 7.0));
      const pitch = lerp(lerp(-0.066, 0.96, crane), Math.PI / 2, over) + 0.05 * sstep(5.3, 6.5, t) * (1 - over);
      const az = lerp(0, 0.20, crane) * (1 - sstep(5.4, 6.9, t)) - 0.16 * sstep(5.3, 6.3, t) * (1 - over);
      const dist = lerp(lerp(9, 13.9, crane), 12.43, over) - 0.5 * Math.sin(Math.PI * prog(t, 5.4, 6.7));
      const cam = orbit(az, pitch, dist, [0, lerp(2.0, 0.1, crane) * (1 - over), 0.12 * crane * (1 - over)]);
      const hs = [0, 1, 2, 3, 4].map((i) => 0.02 + 1.02 * spring(t - 4.54 - Math.abs(i - 2) * 0.07, 1.6, 0.55) * (1 - 0.985 * inOutCubic(prog(t, 6.62, 6.98))));
      G.draw(prg, {
        ...base, uCamPos: cam.pos, uCam: cam.basis, uTan: Math.tan(0.2443), uSdf: tex, uDom: [DW, DH], uHt: new Float32Array(hs), uMaxH: Math.max(...hs) + 0.01,
        uSun: sun, uSunC: K.sun(t), uAmb: K.amb(t), uHor: K.hor(t), uZen: K.zen(t), uGlow: [0.34 * (1 - sstep(4.9, 5.3, t)), 0.13 * (1 - sstep(4.9, 5.3, t)), 0.03 * (1 - sstep(4.9, 5.3, t))].map((v) => v * sstep(4.56, 4.78, t)),
        uSunR: 0.047, uDisc: sstep(4.5, 4.75, t), uNight: prog(t, 6.12, 6.62), uT: t, uHand: lerp(ph + Math.PI, Math.PI * 2.44, inOutCubic(prog(t, 6.25, 7.0))) + 1.3 * Math.max(0, t - 7), uHandA: sstep(4.9, 5.1, t), uCloud: 0.34 * sstep(4.9, 5.2, t) * (1 - sstep(5.9, 6.2, t)), uTrail: prog(t, 6.3, 6.9), uHaze: 1 - 0.9 * crane,
      }, tgt);
    },
  };
}
