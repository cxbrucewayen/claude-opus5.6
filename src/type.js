// ─────────────────────────────────────────────────────────────────────────────
// Elastic numerals. A typeface that exists only as code: every glyph is a
// constant-weight stroke on a parametric skeleton, so a number can be 1 digit or
// 16 digits long and still fill the frame edge to edge.
//   "1" is nothing but a bar  → it doubles as the clock hand.
//   "0" with w = h is a perfect ring → it doubles as the dial, and as the o in now.
// ─────────────────────────────────────────────────────────────────────────────

const HP = Math.PI / 2;

/** Trace glyph `ch` as open stroke paths into ctx (box x,y,w,h — stroke width s). */
export function traceGlyph(ctx, ch, x, y, w, h, s, flag = 1) {
  const x0 = x + s / 2, x1 = x + w - s / 2;
  const y0 = y + s / 2, y1 = y + h - s / 2;
  const ym = y + h / 2;
  const cw = Math.max(0.01, x1 - x0);
  const R = Math.max(0.01, Math.min(cw / 2, (ym - y0) / 2, h * 0.2)); // half-height bowls
  const R0 = Math.max(0.01, Math.min(cw / 2, (y1 - y0) / 2));         // full-height bowls
  const tl = Math.min(s * 0.35, Math.max(0, ym - s * 0.95 - (y0 + R)));  // terminal overhang, never collides with the waist
  const m = (a, b) => ctx.moveTo(a, b), l = (a, b) => ctx.lineTo(a, b);
  const arc = (cx, cy, r, a, b, ccw = false) => ctx.arc(cx, cy, r, a, b, ccw);
  switch (ch) {
    case '0':
      if (Math.abs(x1 - x0 - (y1 - y0)) < 0.5) { arc((x0 + x1) / 2, (y0 + y1) / 2, R0, 0, 7); break; }
      m(x0, y1 - R0); l(x0, y0 + R0);
      arc(x0 + R0, y0 + R0, R0, Math.PI, 1.5 * Math.PI);
      arc(x1 - R0, y0 + R0, R0, 1.5 * Math.PI, 2 * Math.PI);
      l(x1, y1 - R0);
      arc(x1 - R0, y1 - R0, R0, 0, HP);
      arc(x0 + R0, y1 - R0, R0, HP, Math.PI);
      ctx.closePath();
      break;
    case '1': {
      const xc = x + w - s / 2;
      m(xc, y); l(xc, y + h);
      if (flag > 0.001 && w - s > 0.5) { // small shoulder, vanishes when the 1 becomes the hand
        m(xc, y0); l(xc - s / 2 - (w - s) * flag, y0);
      }
      break;
    }
    case '2':
      m(x0, y0 + R + tl); l(x0, y0 + R);
      arc(x0 + R, y0 + R, R, Math.PI, 1.5 * Math.PI);
      arc(x1 - R, y0 + R, R, 1.5 * Math.PI, 2 * Math.PI);
      l(x1, ym - R); arc(x1 - R, ym - R, R, 0, HP);
      arc(x0 + R, ym + R, R, 1.5 * Math.PI, Math.PI, true);
      l(x0, y1); l(x + w, y1);
      break;
    case '3':
      m(x0, y0 + R + tl); l(x0, y0 + R);
      arc(x0 + R, y0 + R, R, Math.PI, 1.5 * Math.PI);
      arc(x1 - R, y0 + R, R, 1.5 * Math.PI, 2 * Math.PI);
      l(x1, ym - R); arc(x1 - R, ym - R, R, 0, HP);
      l(x0 + cw * 0.28, ym);
      m(x1 - R, ym); arc(x1 - R, ym + R, R, 1.5 * Math.PI, 2 * Math.PI);
      l(x1, y1 - R); arc(x1 - R, y1 - R, R, 0, HP);
      arc(x0 + R, y1 - R, R, HP, Math.PI); l(x0, y1 - R - tl);
      break;
    case '4': {
      const yb = y + h * 0.66;
      m(x0, y); l(x0, yb - R); arc(x0 + R, yb - R, R, Math.PI, HP, true); l(x1, yb);
      m(x1, y); l(x1, y + h);
      break;
    }
    case '5':
      m(x + w, y0); l(x0, y0); l(x0, ym); l(x1 - R, ym);
      arc(x1 - R, ym + R, R, 1.5 * Math.PI, 2 * Math.PI);
      l(x1, y1 - R); arc(x1 - R, y1 - R, R, 0, HP);
      arc(x0 + R, y1 - R, R, HP, Math.PI); l(x0, y1 - R - tl);
      break;
    case '6':
      m(x1, y0 + R + tl); l(x1, y0 + R);
      arc(x1 - R, y0 + R, R, 0, -HP, true);
      arc(x0 + R, y0 + R, R, 1.5 * Math.PI, Math.PI, true);
      l(x0, y1 - R); arc(x0 + R, y1 - R, R, Math.PI, HP, true);
      arc(x1 - R, y1 - R, R, HP, 0, true);
      l(x1, ym + R); arc(x1 - R, ym + R, R, 0, -HP, true); l(x0, ym);
      break;
    case '7':
      m(x, y0); l(x1 - R, y0); arc(x1 - R, y0 + R, R, 1.5 * Math.PI, 2 * Math.PI); l(x1, y + h);
      break;
    case '8':
      m(x0 + R, ym); arc(x0 + R, ym - R, R, HP, Math.PI); l(x0, y0 + R);
      arc(x0 + R, y0 + R, R, Math.PI, 1.5 * Math.PI);
      arc(x1 - R, y0 + R, R, 1.5 * Math.PI, 2 * Math.PI); l(x1, ym - R);
      arc(x1 - R, ym - R, R, 0, HP); ctx.closePath();
      m(x0 + R, ym); arc(x0 + R, ym + R, R, 1.5 * Math.PI, Math.PI, true); l(x0, y1 - R);
      arc(x0 + R, y1 - R, R, Math.PI, HP, true);
      arc(x1 - R, y1 - R, R, HP, 0, true); l(x1, ym + R);
      arc(x1 - R, ym + R, R, 0, -HP, true); ctx.closePath();
      break;
    case '9':
      m(x0, y1 - R - tl); l(x0, y1 - R);
      arc(x0 + R, y1 - R, R, Math.PI, HP, true);
      arc(x1 - R, y1 - R, R, HP, 0, true);
      l(x1, y0 + R); arc(x1 - R, y0 + R, R, 0, -HP, true);
      arc(x0 + R, y0 + R, R, 1.5 * Math.PI, Math.PI, true);
      l(x0, ym - R); arc(x0 + R, ym - R, R, Math.PI, HP, true); l(x1, ym);
      break;
    case 'n':
      m(x0, y + h); l(x0, y0 + R0);
      arc(x0 + R0, y0 + R0, R0, Math.PI, 1.5 * Math.PI);
      arc(x1 - R0, y0 + R0, R0, 1.5 * Math.PI, 2 * Math.PI); l(x1, y + h);
      break;
    case 'w': {
      const xm = (x0 + x1) / 2, r = Math.max(0.01, (xm - x0) / 2);
      m(x0, y); l(x0, y1 - r); arc(x0 + r, y1 - r, r, Math.PI, 0, true);
      l(xm, y); m(xm, y1 - r); arc(xm + r, y1 - r, r, Math.PI, 0, true); l(x1, y);
      break;
    }
  }
}

/**
 * Lay out a run of slots to exactly fill width W.
 * slot = { ch, p } where p ∈ [0,1] is "presence": a slot being born pushes its
 * neighbours aside while its own width opens from nothing.
 */
export function layout(slots, W, { s, gap, space }) {
  let fixed = 0, flex = 0, n = 0;
  slots.forEach((k) => {
    if (k.ch === ' ') fixed += space * k.p;
    else if (k.ch === '.') fixed += s * k.p;
    else if (k.ch === '1') fixed += (s * 1.62) * k.p;
    else flex += k.p;
    if (k.ch !== ' ') n += k.p;
  });
  const free = Math.max(0, W - fixed - gap * Math.max(0, n - 1));
  const w = flex > 0 ? free / Math.max(flex, 1e-3) : 0;
  const used = flex > 0 ? W : fixed + gap * Math.max(0, n - 1);
  let x = -used / 2;
  return slots.map((k) => {
    const kw = k.ch === ' ' ? space : k.ch === '.' ? s : k.ch === '1' ? s * 1.62 : w;
    const o = { ...k, x, w: kw * k.p };
    x += kw * k.p + (k.ch === ' ' ? 0 : gap * k.p);
    return o;
  });
}

/** Draw laid-out slots centred on (cx, cy). */
export function drawNumber(ctx, slots, cx, cy, W, H, opt) {
  const { s } = opt;
  const out = layout(slots, W, opt);
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.miterLimit = 10;
  for (const [i, k] of out.entries()) {
    if (opt.only !== undefined && opt.only !== i) continue;
    if (k.ch === ' ' || k.w < 0.5) continue;
    const y = cy - H / 2, x = cx + k.x;
    if (k.ch === '.') { ctx.beginPath(); ctx.arc(x + k.w / 2, y + H - s / 2, (s / 2) * k.p, 0, 7); ctx.fill(); continue; }
    const st = Math.min(s, k.w * 0.46);
    ctx.lineWidth = k.ch === '1' ? s * k.p : st;
    const hh = H * (k.h ?? 1);
    ctx.beginPath();
    traceGlyph(ctx, k.ch, x, y + (H - hh) / 2, k.w, hh, ctx.lineWidth, 1);
    ctx.stroke();
  }
  return out;
}

export const slotsOf = (str, p = 1) => [...str].map((ch) => ({ ch, p }));
