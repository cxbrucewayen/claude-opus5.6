// ─────────────────────────────────────────────────────────────────────────────
// 0.0 – 4.5 s   "a second" → "a splash"
// The flat orange field is a real pool seen from straight above. The clock is
// printed on it. The hub lifts off, falls back in, and the graphic becomes liquid.
// ─────────────────────────────────────────────────────────────────────────────
import { TAU, clamp, lerp, prog, sstep, smooth, outExpo, outCubic, inCubic, inOutCubic, spring, curve, hash, orbit } from '../math.js';
import { GLSL_COMMON, HEX } from '../palette.js';
import { drawNumber, slotsOf, traceGlyph } from '../type.js';

const N = 23, M = 15, U = 300;                       // fingers, stray drops, px per world unit
const PLATE = [8, 4.5];                               // world size covered by the printed dial

const FS = GLSL_COMMON + `
out vec4 o;
uniform vec3 uCamPos;uniform mat3 uCam;uniform float uTan;
uniform sampler2D uDial,uNum;uniform vec2 uPlate;uniform float uDialA;
uniform float uCrown,uRb,uH,uFlare,uTop,uRip,uRipA,uDepth,uLit,uPush,uSink,uReach;
uniform vec4 uF[${N}],uP[${N}],uQ[${N}],uD[${N}],uE[${M}];uniform float uRad;   // fingers: root+length, axis+bead; drops: centre+radius — all in world space, no trig per step
uniform vec4 uBead;uniform float uNeck;uniform vec4 uJet;uniform float uJetOn;
uniform vec4 uBoard;uniform vec2 uBoardS;uniform float uHeat;uniform vec3 uSky;
const float N=${N}.,M=${M}.;

float pool(vec2 q,float r,float a){
  float x=r-uRb,w=0.;
  if(uRipA>.001){
    float fr=smoothstep(uRip+.25,uRip-.5,x);
    w=uRipA*.075*sin(13.*x-9.*uRip+.25*sin(a*5.))*exp(-1.5*max(x,0.))*fr*smoothstep(-.1,.25,x);
  }
  return w-uDepth*(1.-smoothstep(0.,1.,r/max(uRb,.01)));
}
float pool(vec2 q){return pool(q,length(q),atan(q.y,q.x));}

float map(vec3 p){
  float r=length(p.xz),a=atan(p.z,p.x);
  float d=(p.y-pool(p.xz,r,a))*.8;
  if(uCrown>.001){
    float cell=TAU/N,k0=floor(a/cell+.5),da=a-k0*cell,sg=da<0.?-1.:1.;
    int i0=int(mod(k0,N)),i1=int(mod(k0+sg,N));float d1=da-sg*cell;
    // detached drops — two nearest cells, so no sphere is ever cut by a seam
    vec4 G=uD[i0],g=uD[i1];
    d=min(d,min(length(p-G.xyz)-G.w,length(p-g.xyz)-g.w));
    float ce=TAU/M,ke=floor(a/ce+.5),se=a<ke*ce?-1.:1.;
    G=uE[int(mod(ke,M))];g=uE[int(mod(ke+se,M))];
    d=min(d,min(length(p-G.xyz)-G.w,length(p-g.xyz)-g.w));
    // crown sheet
    float py=p.y+uSink;
    float yc=clamp(py,-.2,uH),fc=max(yc,0.)/max(uH,.02);
    float bound=length(vec2(r-uRb-uFlare*fc*fc,py-yc))-(.44+uReach);
    if(bound>.12)return min(d,bound);
    vec4 F=uF[i0],f1=uF[i1];
    float j0=da-F.x*cell,j1=d1-f1.x*cell;
    float s0=max(0.,cos(clamp(PI*j0/cell,-1.57,1.57))),s1=max(0.,cos(clamp(PI*j1/cell,-1.57,1.57)));
    float sc=min(1.,s0*s0*(.6+F.y)+s1*s1*(.6+f1.y));
    float wob=.030*sin(3.*a+1.)+.022*sin(5.*a+2.3)+.012*sin(9.*a+.7);
    float Hr=uH*(1.+2.2*wob)+uH*.15*sc,Rb=uRb*(1.+wob);
    float y=clamp(py,-.2,Hr),f=max(y,0.)/max(uH,.02);
    float rw=Rb+uFlare*f*f-.07*uH*sin(PI*min(f,1.));
    float dw=length(vec2((r-rw)*.86,py-y))-mix(.060,.020,min(f,1.));
    float fr=Hr/max(uH,.02),rr=Rb+uFlare*fr*fr-.07*uH*sin(PI*min(fr,1.));
    dw=smin(dw,length(vec2(r-rr,py-Hr))-(.034+.018*sc)*uCrown,.06);
    // fingers: tapered jets that neck down before their bead
    vec4 P=uP[i0],Q=uQ[i0];vec3 ps=vec3(p.x,py,p.z);
    for(int k=0;k<2;k++){
      if(k==1){if(abs(d1)>cell*.86)break;P=uP[i1];Q=uQ[i1];}
      vec3 q=ps-P.xyz;float s=clamp(dot(q,Q.xyz)/P.w,0.,1.);
      float fg=length(q-Q.xyz*P.w*s)-mix(.050,.016,smoothstep(0.,.75,s))*uCrown;
      fg=smin(fg,length(q-Q.xyz*P.w)-Q.w,.05);
      dw=smin(dw,fg,.07);
    }
    d=smin(d,dw,.16*uCrown+.01);
  }
  if(uJetOn>.001){
    float y=p.y;float jr=uJet.y+uJet.z*exp(-max(y,0.)*3.2)+.010*sin(y*11.-uJet.w);
    float cap=length(vec3(p.x,max(y-uJet.x,0.),p.z))-jr;
    d=smin(d,cap*.8,.35*uJetOn);
  }
  if(uBead.w>.001){
    float b=length(p-uBead.xyz)-uBead.w;
    d=uNeck>.001?smin(d,b,uNeck):min(d,b);
  }
  return d;
}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}

// everything above the pool lives inside this cylinder-ish box
bool box(vec3 ro,vec3 rd,out float a,out float b){
  vec3 lo=vec3(-2.7,-.45,-2.7),hi=vec3(2.7,uTop,2.7);
  vec3 i=1./rd,t0=(lo-ro)*i,t1=(hi-ro)*i,mn=min(t0,t1),mx=max(t0,t1);
  a=max(max(mn.x,mn.y),max(mn.z,0.));b=min(mx.x,min(mx.y,mx.z));return b>a;
}
float trace(vec3 ro,vec3 rd,int steps){
  float a,b;float tp=rd.y<-1e-4?-ro.y/rd.y:1e5;
  if(uCrown+uJetOn+uBead.w>.001&&box(ro,rd,a,b)){
    float t=a;
    for(int i=0;i<steps;i++){float d=map(ro+rd*t);if(d<.0012*max(1.,t*.25))return t;t+=d*.82;if(t>b)break;}
  }
  vec2 q=ro.xz+rd.xz*tp;
  return tp;
}
float shadow(vec3 p,vec3 l){
  vec2 c=p.xz+l.xz*max(-dot(p.xz,l.xz)/dot(l.xz,l.xz),0.);if(length(c)>uRad)return 1.;   // never gets near the splash
  // the penumbra is estimated between steps, and the steps are dithered per sub-frame, so it never bands
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uJit*vec2(37.,91.),vec2(.06711056,.00583715))));
  float r=1.,t=.02+.03*j,ph=1e9;
  for(int i=0;i<30;i++){float d=map(p+l*t),y=d*d/(2.*ph);r=min(r,9.*(y<d?sqrt(d*d-y*y):d)/max(t-y,.01));ph=max(d,1e-4);t+=clamp(d*(.6+.4*j),.03,.4);if(r<.01||p.y+l.y*t>uTop)break;}
  return smoothstep(0.,1.,clamp(r,0.,1.));
}
float occ(vec3 p,vec3 n){float s=0.,w=1.;for(int i=1;i<=4;i++){float h=.05*float(i*i)*.6;s+=(h-map(p+n*h))*w;w*=.62;}return clamp(1.-1.9*s,0.,1.);}

// studio: a seamless orange cyclorama with three soft boxes
float rect(vec2 p,vec2 c,vec2 s,float e){vec2 d=abs(p-c)-s;return smoothstep(e,-e,max(d.x,d.y));}
vec3 back(float y){return FIELD*mix(1.,.80,smoothstep(.0,.55,y))*mix(1.,.62,smoothstep(.25,1.,y));}
vec3 env(vec3 d,float k){
  vec3 c=back(max(d.y,0.))*mix(.55,1.,smoothstep(.5,-.1,d.y));
  float az=atan(d.x,d.z);float el=asin(clamp(d.y,-1.,1.));
  vec3 w=vec3(1.,.96,.90);
  c+=w*k*24.*rect(vec2(az,el),vec2(-1.0,.80),vec2(.34,.17),mix(.5,.05,k));
  c+=w*k*18.*rect(vec2(az,el),vec2(1.55,.55),vec2(.055,.36),.03);
  c+=w*k*12.*rect(vec2(az,el),vec2(2.75,.46),vec2(.50,.05),.03);
  return c;
}
// one pigment, five lights: crimson in the core shadow, tangerine where it glows
vec3 pigment(float I){
  vec3 a=vec3(.045,.0008,.004),b=vec3(.36,.006,.008),c=FIELD,d=vec3(1.05,.19,.045),e=vec3(1.25,.48,.20);
  I*=2.;
  return I<1.?mix(a,b,I):I<2.?mix(b,c,I-1.):I<3.?mix(c,d,I-2.):mix(d,e,min(I-3.,1.));
}
vec4 board(vec3 ro,vec3 rd){                         // the number, standing in the pool
  float dn=dot(rd.xz,uBoard.xy);if(dn<1e-4)return vec4(0);
  float t=(uBoard.z-dot(ro.xz,uBoard.xy))/dn;if(t<0.)return vec4(0);
  vec3 p=ro+rd*t;vec2 rt=vec2(-uBoard.y,uBoard.x);
  vec2 uv=vec2(dot(p.xz,rt)/uBoardS.x+.5,1.-p.y/uBoardS.y);
  if(p.y<0.||uv.x<0.||uv.x>1.||uv.y<0.)return vec4(0);
  float a=textureLod(uNum,uv,0.).a;
  return vec4(BONE*mix(.86,1.,smoothstep(0.,.9,p.y)),a);
}
vec3 dialAt(vec2 q,out float ink){
  float r=length(q);float rs=sqrt(max(0.,r*r-uPush*uPush));
  vec2 s=q/max(r,1e-4)*rs;vec4 c=textureLod(uDial,s/uPlate+.5,0.);
  ink=c.a*uDialA*(uPush>.01?smoothstep(uPush,uPush+.06,r):1.);
  return c.rgb;
}
vec3 L;
vec3 shade(vec3 p,vec3 n,vec3 rd,bool primary){
  float ink=0.;if(p.y<.5&&uDialA>.001&&uBead.w*step(length(p.xz-uBead.xz),uBead.w*1.0)*step(.03,p.y)<.001)dialAt(p.xz,ink);
  ink*=smoothstep(.46,.06,p.y);                      // print stretches thin as the wall climbs
  float nl=dot(n,L);
  float sh=primary?shadow(p+n*.012,L):1.;
  float ao=primary?occ(p,n):.85;
  float thin=clamp(map(p-n*.09)/-.09,0.,1.);         // 0 where the film is thin
  float I=.30+.10*n.y;I*=mix(.35,1.,ao);
  I+=.62*max(nl*.92+.08,0.)*sh/.95;
  I+=.17*max(dot(n,normalize(uCam[2]+uCam[0]*.9)),0.)*(.4+.6*ao);
  I+=(1.-thin)*.26*(.4+.6*ao)*uCrown;                // light bleeding through the sheet
  I=mix(1.,I,uLit);
  vec3 c=pigment(I);
  c=mix(c,BONE*min(I,1.15),ink);
  return c;
}
void main(){
  L=normalize(vec3(-.62,.95,.42));
  vec2 px=(gl_FragCoord.xy+uJit-.5*uRes)/uRes.y*2.*uTan;
  vec3 rd=normalize(uCam*vec3(px,-1.)),ro=uCamPos;
  float t=trace(ro,rd,88);
  vec3 col;vec3 bg=back(max(rd.y,0.))*mix(1.,.9,smoothstep(.2,1.,length(px)/uTan/1.8)*uLit);
  bg=mix(bg,uSky,uHeat);
  vec4 bd=board(ro,rd);
  if(t>1e4){col=mix(bg,bd.rgb,bd.a);}
  else{
    vec3 p=ro+rd*t;
    float tb=1e9;if(bd.a>0.){tb=(uBoard.z-dot(ro.xz,uBoard.xy))/dot(rd.xz,uBoard.xy);}
    if(tb<t-.0){col=bd.rgb*1.;}
    else{
      vec3 n;bool flatp=p.y<.004&&length(p.xz)>2.6;
      if(flatp){vec2 e=vec2(.01,0);n=normalize(vec3(pool(p.xz-e.xy)-pool(p.xz+e.xy),.02,pool(p.xz-e.yx)-pool(p.xz+e.yx)));}
      else n=nrm(p,.0016*max(1.,t*.2));
      col=shade(p,n,rd,!flatp);
      vec3 rf=reflect(rd,n);rf.y=abs(rf.y)+.0;
      float fz=pow(1.-clamp(dot(n,-rd),0.,1.),5.);float fr=.042+.62*fz;
      vec3 rc;float tr=(uLit>.01&&!flatp)?trace(p+n*.02,rf,34):1e5;
      vec4 b2=board(p,rf);
      if(tr<1e4&&(p+rf*tr).y>.03){vec3 q=p+rf*tr;rc=shade(q,nrm(q,.004),rf,false);}
      else {rc=env(rf,mix(1.,0.,smoothstep(.975,.9992,n.y)));rc=mix(rc,b2.rgb,b2.a);rc*=mix(vec3(1.),vec3(1.,.66,.40),smoothstep(.93,.995,n.y));}
      col=mix(col,col*(1.-fr)+min(rc*fr,vec3(1.1)),uLit);
      float fog=smoothstep(5.,20.,t-length(uCamPos)*.6)*uLit;
      col=mix(col,bg,fog);
      if(uHeat>0.&&length(p-uBead.xyz)<uBead.w*1.05)col=mix(col,vec3(1.3,.62,.22),uHeat);
      else col=mix(col,uSky,uHeat);
    }
  }
  o=vec4(col,1.);
}`;

// ── time ─────────────────────────────────────────────────────────────────────
export const IMPACT = 2.0;
// bullet time: the crown erupts in real time, hangs, then real time catches up
const tauOf = curve([[2.0, 0], [2.09, 0.2], [2.24, 0.42], [2.5, 0.5], [3.25, 0.60], [3.5, 0.69], [3.78, 1.0], [4.5, 1.4]]);
const ticks = [0, 0.5, 1.0];
/** Hand angle in degrees. Three honest ticks, then it gets away from you. */
export function handDeg(t) {
  let a = 0;
  ticks.forEach((k) => { a += 6 * spring(t - k, 7.5, 0.33); });
  if (t > 1.0) a += 1150 * Math.pow(t - 1.0, 3.2);
  return a;
}
const lastPass = (deg, t) => { // seconds since the hand last crossed `deg` (0 ≤ deg < 360)
  let best = 1e3; const now = handDeg(t);
  for (let turn = 0; turn < 6; turn++) {
    const target = deg + turn * 360; if (target > now + 1e-3) break;
    let lo = 0, hi = t; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; handDeg(m) < target ? (lo = m) : (hi = m); }
    best = t - hi;
  }
  return best;
};

/** The printed clock. Origin at centre, 300 px = 1 world unit. */
export function drawDial(ctx, t) {
  const bone = HEX.bone;
  ctx.fillStyle = ctx.strokeStyle = bone;
  const born = (i) => spring(t - 0.05 - i * 0.0075, 3.2, 0.5);
  const spin = sstep(1.2, 1.95, t), deg = handDeg(t);
  let pulse = 0; ticks.forEach((k) => { if (t >= k) pulse += Math.exp(-(t - k) * 9) * (k > 0 ? 1 : 0); });
  // minute marks
  for (let i = 0; i < 60; i++) {
    const g = born(i); if (g <= 0.001) continue;
    const major = i % 5 === 0, a = (i * 6 - 90) * Math.PI / 180;
    let near = ((deg - i * 6) % 360 + 360) % 360; near = Math.min(near, 360 - near);
    const kick = Math.exp(-((near / 9) ** 2)) * (0.35 + spin) + pulse * 0.25;
    const r1 = 470 + 10 * pulse, len = (major ? 62 : 30) * g + 34 * kick * g;
    ctx.save(); ctx.rotate(a); ctx.fillRect(r1 - len, major ? -6.5 : -2.5, len, major ? 13 : 5); ctx.restore();
  }
  // hours, in the elastic face
  for (let i = 0; i < 12; i++) {
    const g = spring(t - 0.16 - i * 0.03, 3, 0.45) * (1 - sstep(1.5, 1.85, t)); if (g <= 0.01) continue;
    const a = (i * 30 - 90) * Math.PI / 180, lab = String(i === 0 ? 60 : i * 5).padStart(2, '0');
    ctx.save(); ctx.translate(Math.cos(a) * 358, Math.sin(a) * 358); ctx.scale(g, g);
    drawNumber(ctx, slotsOf(lab), 0, 0, 62, 44, { s: 9.5, gap: 6, space: 0 }); ctx.restore();
  }
  // chronophotograph: every 6° the hand has crossed keeps its exposure for a moment
  if (t > 0.45) for (let i = 0; i < 60; i++) {
    const age = lastPass(i * 6, t); if (age > 0.6 || age < 0.012) continue;
    ctx.globalAlpha = 0.62 * Math.exp(-age * 6.5) * sstep(0.45, 0.6, t);
    ctx.save(); ctx.rotate(i * 6 * Math.PI / 180); ctx.fillRect(-3.5, -395, 7, 395 - 40); ctx.restore();
  }
  ctx.globalAlpha = 1;
  // the 1 → the hand
  const k = inOutCubic(prog(t, 0.04, 0.46));
  const w = lerp(150, 15, k), top = lerp(-310, -412, k), bot = lerp(310, 96, k);
  const melt = 1 - sstep(1.8, 1.98, t) * 0.0;
  ctx.save(); ctx.rotate(deg * Math.PI / 180); ctx.globalAlpha = melt; ctx.fillRect(-w / 2, top, w, bot - top); ctx.restore();
  ctx.globalAlpha = 1;
  const hub = 34 * spring(t - 0.2, 3, 0.5);
  if (hub > 0.2) { ctx.beginPath(); ctx.arc(0, 0, hub, 0, 7); ctx.fill(); }
  const pin = 15 * spring(t - 0.3, 3, 0.5);
  if (pin > 0.2) { ctx.fillStyle = HEX.field; ctx.beginPath(); ctx.arc(0, 0, pin, 0, 7); ctx.fill(); }
}

export function createLiquid(G) {
  const prg = G.program(FS), dial = G.canvasTexture(2400, 1350), num = G.canvasTexture(2048, 900);
  const F = new Float32Array(N * 4), D = new Float32Array(N * 4), E = new Float32Array(M * 4), P = new Float32Array(N * 4), Q = new Float32Array(N * 4);
  return {
    render(t, base, tgt) {
      const tau = tauOf(t), u = Math.max(0, t - IMPACT);
      // dial plate
      const dialA = t < 2 ? 1 : 1 - sstep(2.12, 2.55, t);
      if (dialA > 0.001) {
        const c = dial.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, dial.w, dial.h);
        c.setTransform(1, 0, 0, 1, dial.w / 2, dial.h / 2); drawDial(c, Math.min(t, 2.0)); dial.upload();
      }
      // the number wading in behind the splash
      const showNum = t > 2.05;
      if (showNum) {
        const c = num.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, num.w, num.h);
        c.fillStyle = c.strokeStyle = HEX.bone;
        ['0', '.', '0', '1'].forEach((ch, i) => {
          const g = spring(t - 2.12 - i * 0.05, 1.9, 0.86), dy = (1 - g) * 860 + 900 * inCubic(prog(t, 4.08 + i * 0.03, 4.36 + i * 0.02));
          c.save(); c.translate(0, dy);
          drawNumber(c, slotsOf('0.01'), num.w / 2, 540, 1960, 690, { s: 168, gap: 62, space: 0, only: i }); c.restore();
        });
        num.upload();
      }
      // crown
      const tp = 0.52, H = tau <= 0 ? 0 : tau < tp ? 1.02 * Math.pow(Math.sin((tau / tp) * Math.PI / 2), 0.9) : lerp(1.02, 0.62, smooth((tau - tp) / 0.48));
      const sink = 1.5 * smooth(prog(tau, 0.62, 1.0)) ** 1.3;
      const crown = tau <= 0 ? 0 : smooth(tau / 0.06) * (1 - sstep(0.95, 1.02, tau));
      const Rb = tau <= 0 ? 0.01 : 0.22 + 0.80 * (1 - Math.exp(-5.2 * tau)) + 0.10 * tau;
      const flare = 0.10 + 0.42 * smooth(tau / 0.7);
      for (let i = 0; i < N; i++) {
        const a = hash(i + 1), b = hash(i + 41), c = hash(i + 91), d = hash(i + 131);
        const len = 0.62 * (0.28 + 0.85 * b) * smooth((tau - 0.10) / 0.5) * (1 - 0.6 * sstep(0.72, 0.95, tau));
        const bead = (0.040 + 0.036 * c) * smooth((tau - 0.14) / 0.3);
        F.set([(a - 0.5) * 0.42, len, (d - 0.5) * 0.5, bead], i * 4);
        // beads that pinched off
        const t0 = 0.09 + 0.13 * a, s = tau - t0;
        if (s > 0 && b > 0.25) {
          const y = 0.55 + 0.3 * b + (4.2 + 1.5 * c) * s - 5.6 * s * s, x = 0.85 + 0.2 * d + (0.95 + 0.9 * d) * s;
          D.set([x, y, (a - 0.5) * 0.42 * TAU / N + (d - 0.5) * 0.25 * s, y > -0.1 ? (0.030 + 0.042 * c) * smooth(s / 0.05) : 0], i * 4);
        } else D.set([0, 0, 0, 0], i * 4);
      }
      // where each finger is rooted on the rim (evaluated once, at the finger's own angle)
      for (let i = 0; i < N; i++) {
        const a = (i + F[i * 4]) * TAU / N, wob = 0.030 * Math.sin(3 * a + 1) + 0.022 * Math.sin(5 * a + 2.3) + 0.012 * Math.sin(9 * a + 0.7), HH = Math.max(H, 0.001);
        const Hr = HH * (1 + 2.2 * wob) + HH * 0.15 * Math.min(1, 0.6 + F[i * 4 + 1]), f = Hr / Math.max(HH, 0.02);
        const rr = Rb * (1 + wob) + flare * f * f - 0.07 * HH * Math.sin(Math.PI * Math.min(f, 1)), ca = Math.cos(a), sa = Math.sin(a);
        const dx = 0.30 + flare * 0.55, dz = F[i * 4 + 2], n = Math.hypot(dx, 1, dz);
        P.set([rr * ca, Hr - 0.02, rr * sa, F[i * 4 + 1] + 0.001], i * 4);
        Q.set([(dx * ca - dz * sa) / n, 1 / n, (dx * sa + dz * ca) / n, F[i * 4 + 3]], i * 4);
      }
      for (let i = 0; i < M; i++) {
        const a = hash(i + 201), b = hash(i + 241), c = hash(i + 291), s = tau - 0.07 - 0.08 * a;
        if (s > 0) {
          const y = 0.35 + (4.6 + 2.6 * b) * s - 6.4 * s * s, x = 0.75 + (1.5 + 1.5 * c) * s;
          E.set([x, y, (a - 0.5) * 0.2, y > -0.1 ? (0.016 + 0.030 * a * b + 0.012) * smooth(s / 0.05) : 0], i * 4);
        } else E.set([0, 0, 0, 0], i * 4);
      }
      let rad = Math.max(0.5, crown > 0 ? Rb + flare + 1.0 : 0.5); // radial reach of everything above the pool
      for (const [A, n] of [[D, N], [E, M]]) for (let i = 0; i < n; i++) { // polar → world
        const [x, y, z, w] = A.subarray(i * 4, i * 4 + 4), a = i * TAU / n + z; A.set([x * Math.cos(a), y, x * Math.sin(a), w], i * 4); if (w > 0) rad = Math.max(rad, x + 0.3);
      }
      // the drop: pulled up out of the hub, released, falls on the beat
      let bead = [0, -1, 0, 0], neck = 0;
      if (t > 1.12 && t < 2.03) {
        const up = prog(t, 1.12, 1.62), y = t < 1.62 ? lerp(-0.2, 2.05, 1 - (1 - up) ** 2.2) : lerp(2.05, -0.12, Math.pow(prog(t, 1.62, 2.0), 1.9));
        bead = [0, y, 0, 0.165 * smooth(prog(t, 1.12, 1.3))]; neck = t < 1.62 ? 0.42 * (1 - sstep(0.25, 0.85, y)) : 0;
      }
      // Worthington jet → last drop → sun
      const j = prog(t, 3.64, 4.5), jetOn = smooth(prog(t, 3.64, 3.76));
      const tip = 2.55 * outCubic(prog(t, 3.66, 4.24)) - 1.5 * inCubic(prog(t, 4.2, 4.6));
      if (t > 3.66) {
        const by = 2.62 * outCubic(prog(t, 3.66, 4.28)) + 1.25 * smooth(prog(t, 4.1, 4.5));
        bead = [0, by, 0, 0.225 * smooth(prog(t, 3.66, 3.95))]; neck = 0.30 * (1 - sstep(4.08, 4.2, t)) + 0.0001;
      }
      // camera: a perfect top-down plate that swoops to water level on impact
      const drop = inOutCubic(prog(t, 1.42, 2.22));
      const pitch = lerp(Math.PI / 2, 0.235, drop) + 0.05 * sstep(2.4, 3.7, t) - 0.21 * sstep(3.75, 4.45, t);
      const az = -0.35 * drop + 1.15 * smooth(prog(t, 2.1, 3.9)) * 0.9;
      const shake = u > 0 ? Math.exp(-u * 9) * 0.05 : 0;
      const ty = 1.0 * drop + (t > 3.7 ? lerp(0, 2.62 * outCubic(prog(t, 3.66, 4.28)) + 1.25 * smooth(prog(t, 4.1, 4.5)) - 1.0, sstep(3.78, 4.38, t)) : 0);
      const dist = lerp(1.8 / Math.tan(0.2443), 6.7, drop) - 0.5 * sstep(2.2, 3.6, t) - 1.2 * sstep(3.9, 4.5, t);
      const cam = orbit(az, pitch, dist, [shake * Math.sin(u * 95), ty + shake * Math.cos(u * 120), 0]);
      const bz = [-Math.sin(az), -Math.cos(az)];
      const lit = sstep(1.12, 1.9, t);
      const boardW = 7.7, heat = sstep(4.3, 4.5, t);
      let top = Math.max(0.4, bead[1] + bead[3] + 0.1, tip + 0.3);
      if (crown > 0) { top = Math.max(top, H * 1.3 + 0.9); for (let i = 0; i < N; i++) top = Math.max(top, D[i * 4 + 1] + 0.1); for (let i = 0; i < M; i++) top = Math.max(top, E[i * 4 + 1] + 0.1); }
      G.draw(prg, {
        ...base, uCamPos: cam.pos, uCam: cam.basis, uTan: Math.tan(0.2443), uDial: dial, uNum: num, uPlate: PLATE, uDialA: dialA,
        uCrown: crown, uRb: Rb, uH: Math.max(H, 0.001), uFlare: flare, uTop: top, uRip: u > 0 ? 0.2 + tau * 3.0 : 0.02,
        uRipA: u > 0 ? smooth(tau / 0.1) * (1 - 0.6 * prog(tau, 1, 1.4)) : 0, uSink: sink, uReach: 0.30 * smooth((tau - 0.1) / 0.5) * 1.6, uDepth: 0.2 * crown * (1 - smooth(prog(tau, 0.7, 1))), uLit: lit, uPush: u > 0 ? Rb * smooth(u / 0.05) : 0,
        uF: F, uP: P, uQ: Q, uRad: rad + 0.3, uD: D, uE: E, uBead: bead, uNeck: neck, uJet: [tip, 0.062 * (1 - 0.4 * j), 0.34 * jetOn, t * 30], uJetOn: jetOn * (t < 4.6 ? 1 : 0),
        uBoard: [bz[0], bz[1], showNum ? 3.4 : -1e3, 0], uBoardS: [boardW, boardW * num.h / num.w], uHeat: heat, uSky: base.uSky ?? [1, 0.2, 0.05],
      }, tgt);
      return { cam, bead };
    },
  };
}
