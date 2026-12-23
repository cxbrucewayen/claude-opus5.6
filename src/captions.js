// One sentence runs through the whole film: "seconds in ___". Only the end of it changes.
import { prog, outQuint, inCubic, lerp, mix3, sstep } from './math.js';
import { HEX } from './palette.js';

const LINES = [ // [in, out, prefix, suffix]
  [0.22, 1.92, '', 'second'],
  [2.30, 4.28, 'seconds in ', 'a splash'],
  [4.92, 6.98, 'seconds in ', 'a day'],
  [7.02, 9.48, 'seconds in ', 'a year'],
  [9.52, 11.98, 'seconds in ', 'a turn of the galaxy'],
  [13.02, 13.58, 'seconds in ', 'now'],
];
export const CREDIT = [13.66, 14.58, '', 'Fifteen seconds of JavaScript, by Claude'];

export function drawCaptions(ctx, t, W, H) {
  const k = H / 1080; let any = false;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.textBaseline = 'alphabetic'; ctx.font = '600 54px "Host Grotesk"'; ctx.letterSpacing = '-0.8px';
  const x = 84, y = 1080 - 76;
  const put = (str, x0, a, b) => { // per-letter rise through a mask line
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 10, y - 50, 1500, 68); ctx.clip();
    let cx = x0; const st = Math.min(1, 16 / str.length); // long lines arrive as fast as short ones
    [...str].forEach((ch, i) => {
      const p = outQuint((a - i * 0.012 * st) / 0.42), q = inCubic((b - i * 0.006 * st) / 0.16);
      ctx.fillText(ch, cx, y + (1 - p) * 70 - q * 70); cx = x0 + ctx.measureText(str.slice(0, i + 1)).width;
    }); ctx.restore();
  };
  LINES.concat([CREDIT]).forEach(([a, b, pre, suf], i) => {
    if (t < a || t > b + 0.5) return; any = true;
    // the caption belongs to whatever world it is standing in
    let ink = 0;
    if (t > 4.7 && t < 6.6) ink = 1 - sstep(6.18, 6.34, t); else if (t >= 6.99 && t < 9.4) ink = sstep(6.99, 7.12, t) * (1 - sstep(9.12, 9.3, t));
    ctx.fillStyle = `rgb(${mix3([255, 242, 224], [27, 16, 38], ink).map(Math.round)})`;
    // the prefix stays put between neighbours, only the suffix rolls
    const contIn = i > 1 && i < 5 && true, contOut = i >= 1 && i < 4;
    let sx = x;
    if (pre) { const w = ctx.measureText(pre).width; if (t < (contOut ? LINES[i + 1][0] : b + 0.5)) put(pre, x, contIn && i !== 2 ? 9 : t - a, contOut && i !== 1 ? -1 : t - b); sx += w; }
    put(suf, sx, t - a - (pre && !contIn ? 0.08 : 0), t - b);
  });
  return any;
}
