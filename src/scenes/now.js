// ─────────────────────────────────────────────────────────────────────────────
// 13.0 – 15.0 s   "now"
// Rewound to zero. The 0 is a dial; the dial is the o in "now"; and squeezed
// shut it is the 1 the film starts with. 15.000 s cuts into 0.000 s without a seam.
// ─────────────────────────────────────────────────────────────────────────────
import { lerp, prog, spring, inOutCubic, inOutQuint, inCubic, outQuint } from '../math.js';
import { GLSL_COMMON, HEX } from '../palette.js';
import { drawNumber } from '../type.js';

const FS = GLSL_COMMON + `uniform sampler2D uTex;out vec4 o;void main(){vec2 u=(gl_FragCoord.xy+uJit)/uRes;o=vec4(mix(FIELD,BONE,textureLod(uTex,vec2(u.x,1.-u.y),0.).a),1.);}`;

export function createNow(G, { W, H }) {
  const prg = G.program(FS), tex = G.canvasTexture(W, H);
  return {
    render(t, base, tgt) {
      const c = tex.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
      c.setTransform(H / 1080, 0, 0, H / 1080, W / 2, H / 2); c.fillStyle = c.strokeStyle = HEX.bone;
      const open = spring(t - 13.5, 2.1, 0.62) * (1 - inOutCubic(prog(t, 14.5, 14.8)));
      const shut = inOutQuint(prog(t, 14.62, 14.96)), land = spring(t - 13, 3.4, 0.42);
      const h = lerp(620, 490, Math.min(1, open)) * lerp(1.16, 1, land), s = lerp(150, 110, Math.min(1, open)) * lerp(1.3, 1, land);
      const zw = lerp(h, s, shut), gap = 44 * open, side = Math.max(0, h * open);
      if (zw <= s + 1.5) { const r = lerp(75, 0, prog(t, 14.9, 14.97)); c.beginPath(); c.roundRect(-75, -310, 150, 620, r); c.fill(); }
      else {
        const slots = [{ ch: 'n', p: 1 }, { ch: '0', p: 1 }, { ch: 'w', p: 1 }];
        const put = (ch, x, w) => { c.save(); c.translate(x, 0); drawNumber(c, [{ ch, p: 1 }], 0, 0, w, h, { s, gap: 0, space: 0 }); c.restore(); };
        put('0', 0, zw);
        if (side > 70) { put('n', -zw / 2 - gap - side / 2, side); put('w', zw / 2 + gap + side / 2, side); }
        // the hand, still honest
        const inner = h / 2 - s, hl = (inner - 20) * outQuint((t - 13.06) / 0.35) * (1 - prog(t, 14.62, 14.76));
        if (hl > 1) {
          const a = 6 * [13.5, 14, 14.5].reduce((v, k) => v + spring(t - k, 7.5, 0.33), 0);
          c.save(); c.rotate(a * Math.PI / 180); c.fillRect(-6, -hl, 12, hl + Math.min(hl, 34)); c.restore();
          c.beginPath(); c.arc(0, 0, 17 * Math.min(1, hl / 40), 0, 7); c.fill();
        }
      }
      tex.upload(); G.draw(prg, { ...base, uTex: tex }, tgt);
    },
  };
}
