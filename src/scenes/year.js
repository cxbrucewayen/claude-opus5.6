// ─────────────────────────────────────────────────────────────────────────────
// 7.0 – 9.6 s   "a year"
// The light trails turn into growth rings. Every terrace is a month cut from
// paper; twelve make a year; the seasons roll outward, faster and faster, until
// the years are only lines — and the lines are only light.
// ─────────────────────────────────────────────────────────────────────────────
import { lerp, prog, sstep, smooth, spring, curve, hash, inOutCubic, outQuint, srgb } from '../math.js';
import { GLSL_COMMON, HEX } from '../palette.js';
import { createSDF } from '../sdf.js';
import { drawNumber, slotsOf } from '../type.js';
import { DAY_TYPE } from './day.js';

const SP = 1.25;                                      // SDF covers 1.25 × frame
// one calendar, December to January without a seam
const MONTHS = ['#DDEAF0', '#A9CBDF', '#C9DDA0', '#8CC152', '#3E9B57', '#12715B', '#FFD23F', '#FFAE1F', '#F4772B', '#C7352A', '#7B2145', '#2F2A66'];

const FS = GLSL_COMMON + `
out vec4 o;
uniform sampler2D uSdf;uniform vec2 uFrame;uniform vec3 uM[12];uniform vec4 uPill;uniform float uSpan,uGrow,uRingW,uWave,uCircle,uLine,uWarp,uSun,uS,uNum,uHand,uHandA,uScale,uSeed;
vec3 month(float k){return uM[int(mod(k,12.))];}
float field(vec2 q){                                  // px distance from the number, drifting towards a perfect circle
  vec2 e=uFrame*uSpan*.5-4.,c=clamp(q,-e,e);
  float d=textureLod(uSdf,c/(uFrame*uSpan)+.5,0.).r+length(q-c);
  d=mix(d,length(q)-60.,uCircle);
  if(uPill.z>1.){vec2 b=abs(q-uPill.xy)-uPill.zw+uPill.w;float pd=length(max(b,0.))+min(max(b.x,b.y),0.)-uPill.w;d=smin(d,pd,60.);}
  float w=smoothstep(10.,320.,d);
  return d+uWarp*w*((fbm(q*.0042+uSeed)-.47)*150.+(vnoise(q*.017+3.)-.5)*16.);
}
float phase(float d){                                 // uneven years: some springs are kinder than others
  float x=d/uRingW-uGrow;return x+.16*sin(x*1.9)+.11*sin(x*3.7+1.3);
}
void main(){
  vec2 q=(gl_FragCoord.xy+uJit-.5*uRes)/uRes.y*1080.*vec2(1,-1)*uScale;
  float d=field(q);
  float x=phase(max(d,0.)),k=floor(x),f=x-k;
  vec2 L=vec2(cos(uSun),sin(uSun));
  vec3 col;
  // paper terraces: the ring nearer the number is one sheet higher
  col=month(k+240.);
  col*=1.+.10*(h11(k+7.)-.5);
  float dir;{vec2 e=vec2(3.,0);dir=dot(normalize(vec2(field(q+e)-field(q-e),field(q+e.yx)-field(q-e.yx))+1e-5),L);}
  float soft=.45+uS*1.1,hgt=min(20.,uRingW*.42);
  float sh=0.;
  for(int i=1;i<=2;i++){vec2 s=q+L*hgt*soft*(.5*float(i));float dd=field(s);float kk=floor(phase(max(dd,0.)));sh=max(sh,dd<0.?1.:step(kk,k-.5));}
  col*=mix(vec3(1.),vec3(.44,.36,.55),sh*(1.-uLine));
  float edge=f*uRingW;                                // lit rim on the sheet facing the light
  float out1=(1.-f)*uRingW;
  col+=vec3(.16,.14,.11)*smoothstep(2.6,.6,out1)*max(-dir,0.)*(1.-uLine);
  col*=1.-.14*smoothstep(uRingW,0.,out1)*(1.-uLine);  // slight curl
  col*=.97+.06*vnoise(q*vec2(.9,.12));                // fibre
  // years → lines → light
  float lw=max(1.1,uRingW*.075);
  float ln=smoothstep(lw+.8,lw-.8,min(edge,out1));
  vec3 night=vec3(.0045,.0035,.017);
  vec3 star=mix(vec3(1.,.90,.74),col*1.6+.12,.55)*(.05+1.6*pow(h11(k*1.37+3.),3.));
  col=mix(col,night+star*ln,uLine);
  // the front of the wave: new rings push out over the sleeping city
  float a=1.;
  if(uWave<4000.){a=smoothstep(uWave+1.,uWave-1.,d);col+=vec3(1.,.7,.4)*exp(-max(uWave-d,0.)*.05)*.5*a;}
  // the number itself: the top sheet
  float in1=smoothstep(.8,-.8,d)*max(uNum,step(length((q-uPill.xy)/(uPill.zw*1.3+1.)),1.42)*step(1.,uPill.z));
  col=mix(col,BONE,in1);
  if(uHandA>.001){
    vec2 hd=vec2(sin(uHand),-cos(uHand));float al=dot(q,hd),cr=abs(dot(q,vec2(-hd.y,hd.x)));
    float m=smoothstep(7.4,6.2,cr)*step(-130.,al);m=max(m,smoothstep(26.,24.8,length(q)));
    vec2 qs=q+L*16.*soft;al=dot(qs,hd);cr=abs(dot(qs,vec2(-hd.y,hd.x)));float ms=max(smoothstep(7.4,6.2,cr)*step(-130.,al),smoothstep(26.,24.8,length(qs)));
    col=mix(col,col*vec3(.44,.36,.55),ms*uHandA*(1.-m)*(1.-uLine));
    col=mix(col,FIELD,m*uHandA);
  }
  o=vec4(col,1.)*a;
}`;

// 86400 → 31 556 952 : new digits elbow their way in while everything spins
const FROM = '86400', TO = '31 556 952';
function numberAt(t, tf) {
  const m = prog(t, 7.0, 7.62);
  const slots = [...TO].map((ch, i) => {
    const r = TO.length - 1 - i;                      // right-aligned odometer
    const src = FROM[FROM.length - 1 - (r > 2 ? r - 1 : r)];
    const old = ch === ' ' ? false : src !== undefined && (r > 2 ? r - 1 : r) < FROM.length;
    const born = 7.0 + (TO.length - 1 - i) * 0.026, p = old ? 1 : outQuint((t - born) / 0.45);
    const settle = 7.16 + i * 0.05;
    const roll = Math.floor((tf - 7) * 30 + i * 3.7);
    const cc = ch === ' ' ? ' ' : tf < 7.03 && old ? src : tf < settle ? String(Math.floor(hash(roll + i * 13) * 10)) : ch;
    return { ch: cc, p };
  });
  const e = outQuint(m * 1.15);
  return { slots, s: lerp(DAY_TYPE.s, 62, e), gap: lerp(DAY_TYPE.gap, 25, e), space: 34, W: 1700, H: lerp(500, 420, e) };
}

/** The hand keeps one continuous motion from the first ring to the last star. */
export const handAngle = (t) => {
  const at = (x) => Math.PI * 0.44 + 1.3 * x + 1.1 * x ** 2.2;
  if (t <= 9.5) return at(Math.max(0, t - 7));
  const u = t - 9.5; return at(2.5) + 1.25 * u + 7.3 * (1 - Math.exp(-3.4 * u)) / 3.4;
};

export function createYear(G, { live }) {
  const TW = live ? 640 : 2048, TH = TW * 9 / 16;
  const prg = G.program(FS), tex = G.floatTexture(TW, TH), build = createSDF(TW, TH);
  const frame = [1920, 1080], k = TW / (frame[0] * SP), M = new Float32Array(MONTHS.flatMap(srgb)); let key = '';
  const grow = curve([[7.0, 0], [7.6, 1.6], [8.2, 5.0], [8.8, 13], [9.3, 32], [9.7, 58]]);
  return {
    render(t, base, tgt) {
      const n = numberAt(t, base.tf ?? t), kk = t > 7.95 ? 'final' : Math.round(t * 240) + '';
      if (kk !== key) {
        key = kk; const d = build((x) => { x.setTransform(k, 0, 0, k, TW / 2, TH / 2); drawNumber(x, n.slots, 0, 0, n.W, n.H, n); });
        for (let i = 0; i < d.length; i++) d[i] /= k; tex.upload(d);
      }
      const fine = sstep(8.35, 9.2, t);
      G.draw(prg, {
        ...base, uSdf: tex, uFrame: frame, uSpan: SP, uM: M, uGrow: grow(t), uRingW: lerp(lerp(30, 46, sstep(7.0, 7.5, t)), 21, fine),
        uWave: base.rewinding ? 5000 : t < 7.5 ? 1300 * Math.pow(prog(t, 6.985, 7.42), 1.25) : 5000,
        uCircle: inOutCubic(prog(t, 8.5, 9.35)), uLine: sstep(8.75, 9.35, t), uWarp: sstep(7.1, 7.9, t) * (1 - sstep(8.6, 9.3, t)), uSun: -2.2 + 2.2 * (t - 7) ** 1.35,
        uPill: [84 + 205 - 960, 540 - 95, (base.rewinding ? 0 : 238) * smooth(prog(t, 7.0, 7.25)) * (1 - inOutCubic(prog(t, 9.0, 9.3))), 42], uNum: 1 - sstep(8.75, 9.15, t), uHand: handAngle(t), uHandA: 1, uScale: 1, uSeed: 4.2,
      }, tgt, t < 7.5 && !base.rewinding ? { blend: [G.gl.ONE, G.gl.ONE_MINUS_SRC_ALPHA] } : {});
    },
  };
}
