// ─────────────────────────────────────────────────────────────────────────────
// SECONDS IN — a 15 s film about time. One number, one circle, one hand.
// render(t) is a pure function of time: any frame, any order, any sample count.
// ─────────────────────────────────────────────────────────────────────────────
import { createGL } from './gl.js';
import { GLSL_COMMON } from './palette.js';
import { createLiquid } from './scenes/liquid.js';
import { createDay, SKY0 } from './scenes/day.js';
import { createYear } from './scenes/year.js';
import { createGalaxy } from './scenes/galaxy.js';
import { createNow } from './scenes/now.js';
import { drawCaptions } from './captions.js';
import { sstep, prog, lerp, curve } from './math.js';

export const DURATION = 15, FPS = 60;

const ACC = GLSL_COMMON + `uniform sampler2D uTex;uniform float uW;out vec4 o;void main(){vec3 c=texelFetch(uTex,ivec2(gl_FragCoord.xy),0).rgb;o=vec4(min(max(c,0.),vec3(40.))*uW,uW);}`;
const COPY = GLSL_COMMON + `uniform sampler2D uTex;uniform float uA;out vec4 o;void main(){vec4 c=texture(uTex,gl_FragCoord.xy/uRes);o=c*uA;}`;
const TEXT = GLSL_COMMON + `uniform sampler2D uTex;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/uRes;vec4 c=texture(uTex,vec2(u.x,1.-u.y));vec3 s=c.a>0.?c.rgb/c.a:vec3(0.);s=mix(s/12.92,pow((s+.055)/1.055,vec3(2.4)),step(.04045,s));o=vec4(s*c.a,c.a);}`;
const BRIGHT = GLSL_COMMON + `uniform sampler2D uTex;uniform float uTh;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/uRes,e=1./uRes;vec3 c=vec3(0.);for(int i=0;i<4;i++){vec4 s=texture(uTex,u+(vec2(i&1,i>>1)-.5)*e);c+=s.rgb/max(s.a,1e-4);}c*=.25;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(uTh,uTh*2.2,l),1.);}`;
const DOWN = GLSL_COMMON + `uniform sampler2D uTex;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/uRes,e=.5/uRes;vec3 c=texture(uTex,u).rgb*4.;c+=texture(uTex,u+e).rgb+texture(uTex,u-e).rgb+texture(uTex,u+vec2(e.x,-e.y)).rgb+texture(uTex,u-vec2(e.x,-e.y)).rgb;o=vec4(c/8.,1.);}`;
const UP = GLSL_COMMON + `uniform sampler2D uTex;uniform float uA;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/uRes,e=1./uRes;vec3 c=vec3(0.);c+=texture(uTex,u+vec2(-2,0)*e).rgb+texture(uTex,u+vec2(2,0)*e).rgb+texture(uTex,u+vec2(0,2)*e).rgb+texture(uTex,u+vec2(0,-2)*e).rgb;c+=2.*(texture(uTex,u+vec2(-1,1)*e).rgb+texture(uTex,u+vec2(1,1)*e).rgb+texture(uTex,u+vec2(1,-1)*e).rgb+texture(uTex,u+vec2(-1,-1)*e).rgb);o=vec4(c/12.*uA,1.);}`;
const FINAL = GLSL_COMMON + `uniform sampler2D uTex,uBloom;uniform float uB,uGrain,uT,uFlash;out vec4 o;
vec3 shoulder(vec3 x){return mix(x,1.-exp(-(x-.8)/.2*1.)*.2,step(.8,x));}
void main(){
  vec4 a=texelFetch(uTex,ivec2(gl_FragCoord.xy),0);vec3 c=a.rgb/max(a.a,1e-4);
  vec2 u=gl_FragCoord.xy/uRes;
  c+=texture(uBloom,u).rgb*uB;
  c*=uFlash;
  float m=max(c.r,max(c.g,c.b));if(m>1.){c=mix(c,vec3(dot(c,vec3(.3,.5,.2))),clamp((m-1.)*.16,0.,.75));}
  c=shoulder(c);
  c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
  float g=h21(gl_FragCoord.xy+fract(uT*7.13)*vec2(517.,911.))+h21(gl_FragCoord.yx+fract(uT*3.71)*vec2(311.,177.))-1.;
  c+=g*uGrain;
  o=vec4(c,1.);
}`;

export async function createFilm(canvas, { width = 1920, height = 1080, live = false } = {}) {
  canvas.width = width; canvas.height = height;
  if (typeof document !== 'undefined') await document.fonts.load('600 46px "Host Grotesk"');
  const G = createGL(canvas), { gl } = G, W = width, H = height;
  const p = { acc: G.program(ACC), copy: G.program(COPY), text: G.program(TEXT), bright: G.program(BRIGHT), down: G.program(DOWN), up: G.program(UP), final: G.program(FINAL) };
  const hdr = G.target(W, H), hdr2 = G.target(W, H), accum = G.target(W, H, gl.RGBA32F, gl.LINEAR);
  const mips = []; for (let i = 1; i <= 6; i++) mips.push(G.target(Math.max(2, W >> i), Math.max(2, H >> i)));
  const cap = G.canvasTexture(W, H);
  const make = { liquid: createLiquid, day: createDay, year: createYear, galaxy: createGalaxy, now: createNow };
  const S = {}; const scene = (k) => (S[k] ??= make[k](G, { W, H, live }));

  // ── the cut ────────────────────────────────────────────────────────────────
  // [from, to, scene, local-time map]
  const id = (t) => t;
  const rew = (t0, t1, a, b) => (t) => lerp(a, b, (t - t0) / (t1 - t0));
  const CUT = [
    [0.00, 4.46, 'liquid', id], [4.46, 7.00, 'day', id], [7.00, 9.60, 'year', id], [9.60, 12.34, 'galaxy', (t) => (t < 12 ? t : 12 - 2.35 * prog(t, 12, 12.34) ** 1.25)],
    // rewind: every scene again, backwards, faster and faster
    [12.34, 12.52, 'year', rew(12.34, 12.52, 9.45, 7.05)], [12.52, 12.68, 'day', rew(12.52, 12.68, 6.85, 4.7)],
    [12.68, 12.84, 'liquid', rew(12.68, 12.84, 3.9, 2.02)], [12.84, 13.0, 'liquid', rew(12.84, 13.0, 1.9, 0.5)],
    [13.0, 15.01, 'now', id],
  ];
  const MIX = [[4.40, 4.56, 'day'], [9.42, 9.66, 'galaxy']]; // match dissolves
  const at = (t) => CUT.find((c) => t >= c[0] && t < c[1]) ?? CUT[0];

  function sub(t, base) {
    const mx = MIX.find((m) => t > m[0] && t < m[1]);
    if (mx) {
      const from = mx[2] === 'day' ? 'liquid' : 'year';
      scene(from).render(t, base, hdr); scene(mx[2]).render(t, base, hdr2);
      G.draw(p.copy, { uRes: [W, H], uTex: hdr2, uA: sstep(mx[0], mx[1], t) }, hdr, { blend: [gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA].map((_, i) => (i ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE)) });
    } else { const c = at(t); if (t >= 7 && t < 7.5) scene('day').render(Math.min(t, 7.1), base, hdr); scene(c[2]).render(c[3](t), { ...base, tf: c[3](base.tf), rewinding: t >= 12 && t < 13 }, hdr); }
    const cc = cap.ctx; cc.setTransform(1, 0, 0, 1, 0, 0); cc.clearRect(0, 0, W, H);
    if (drawCaptions(cc, t, W, H)) { cap.upload(); G.draw(p.text, { uRes: [W, H], uTex: cap }, hdr, { blend: [gl.ONE, gl.ONE_MINUS_SRC_ALPHA] }); }
  }

  const bloomOf = curve([[0, 0], [4.3, 0], [4.6, 0.07], [5.1, 0.0], [6.15, 0.0], [6.35, 0.10], [6.7, 0.22], [7.1, 0.0], [9.4, 0.0], [9.8, 0.06], [10.4, 0.08], [11.0, 0.13], [12.3, 0.13], [12.35, 0], [15, 0]]);

  function render(t, { spp = 8, shutter = 0.8, seed = 0 } = {}) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, accum.fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < spp; i++) {
      // R2 low-discrepancy pixel jitter, stratified shutter
      const jx = (0.5 + (i + 1) * 0.7548776662) % 1 - 0.5, jy = (0.5 + (i + 1) * 0.5698402910) % 1 - 0.5;
      let ts = t + ((i + 0.5) / spp - 0.5) * shutter / FPS; if (ts < 0) ts += DURATION; if (ts >= DURATION) ts -= DURATION;
      // never let the shutter straddle a hard cut
      for (const c of [2, 7, 13]) if (Math.abs(t - c) < 0.5 / FPS) ts = Math.max(ts, c);
      sub(ts, { uRes: [W, H], uJit: spp > 1 ? [jx, jy] : [0, 0], uS: i / spp, uFrame: i, uSky: SKY0, tf: t });
      G.draw(p.acc, { uTex: hdr, uW: 1 / spp }, accum, { blend: [gl.ONE, gl.ONE] });
    }
    const b = bloomOf(t);
    if (b > 0.001) {
      G.draw(p.bright, { uRes: [mips[0].w, mips[0].h], uTex: accum, uTh: 0.55 }, mips[0]);
      for (let i = 1; i < mips.length; i++) G.draw(p.down, { uRes: [mips[i].w, mips[i].h], uTex: mips[i - 1] }, mips[i]);
      for (let i = mips.length - 1; i > 0; i--) G.draw(p.up, { uRes: [mips[i - 1].w, mips[i - 1].h], uTex: mips[i], uA: 0.95 }, mips[i - 1], { blend: [gl.ONE, gl.ONE] });
    }
    G.draw(p.final, { uRes: [W, H], uTex: accum, uBloom: mips[0], uB: b, uGrain: 0.012, uT: t, uFlash: 1 }, null);
  }
  return { render, gl, canvas, warm: () => Object.keys(make).forEach(scene) };
}
