// Timing + easing toolbox.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const prog = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const smoother = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const sstep = (a, b, t) => smooth((t - a) / (b - a));
export const outExpo = (x) => (x >= 1 ? 1 : x <= 0 ? 0 : 1 - 2 ** (-10 * x));
export const inExpo = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (10 * x - 10));
export const inOutExpo = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2);
export const outCubic = (x) => 1 - (1 - clamp(x)) ** 3;
export const inCubic = (x) => clamp(x) ** 3;
export const outQuint = (x) => 1 - (1 - clamp(x)) ** 5;
export const inOutCubic = (x) => { x = clamp(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
export const inOutQuint = (x) => { x = clamp(x); return x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2; };
/** Damped spring step response, 0→1 with overshoot. t in seconds. */
export const spring = (t, freq = 3, damp = 0.35) => {
  if (t <= 0) return 0;
  const w = TAU * freq, wd = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * t) * (Math.cos(wd * t) + (damp * w / wd) * Math.sin(wd * t));
};
/** Monotone cubic through [t,v] keys — for hand-shaped speed ramps. */
export const curve = (keys) => {
  const n = keys.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0; while (t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], x = (t - keys[i][0]) / h, x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * keys[i][1] + (x3 - 2 * x2 + x) * h * m[i] + (-2 * x3 + 3 * x2) * keys[i + 1][1] + (x3 - x2) * h * m[i + 1];
  };
};
export const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const srgb = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/** Colour keyframes [[t, [r,g,b]], …] with smooth interpolation. */
export const colorCurve = (keys) => { const c = [0, 1, 2].map((i) => curve(keys.map(([t, v]) => [t, v[i]]))); return (t) => c.map((f) => f(t)); };
/** Orbit camera: azimuth, pitch, distance, target → { pos, basis(right,up,dirToCam) }. pitch=90° is a true top-down plate. */
export const orbit = (az, pitch, dist, tgt) => {
  const ca = Math.cos(az), sa = Math.sin(az), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const b = [sa * cp, sp, ca * cp], r = [ca, 0, -sa];
  const u = [b[1] * r[2] - b[2] * r[1], b[2] * r[0] - b[0] * r[2], b[0] * r[1] - b[1] * r[0]];
  return { pos: tgt.map((v, i) => v + b[i] * dist), basis: [...r, ...u, ...b] };
};
