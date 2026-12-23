// ─────────────────────────────────────────────────────────────────────────────
// The score. No samples, no libraries: every sound is computed here.
// 120 bpm, so one second = two beats and every cut lands on the grid.
//   ii  D–     the splash      IV  F maj9   the day
//   V   G sus  the year        I   C maj9   the galaxy        … then tape-rewind to a single tick.
//   node tools/score.mjs out.wav
// ─────────────────────────────────────────────────────────────────────────────
import { writeFileSync } from 'node:fs';
const SR = 48000, DUR = 15, N = SR * DUR, TAU = Math.PI * 2;
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32), nz = () => rnd() * 2 - 1;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const bus = () => [new Float64Array(N + SR * 6), new Float64Array(N + SR * 6)];
const dry = bus(), wet = bus(), duckable = bus(), duckWet = bus();

/** Add a mono generator f(t seconds, i) → sample at `at`, with pan and reverb send. */
function add(at, len, f, { g = 1, pan = 0, send = 0.2, to = dry, tw = wet } = {}) {
  const s = Math.round(at * SR), n = Math.round(len * SR), l = Math.cos((pan + 1) * Math.PI / 4) * 1.414, r = Math.sin((pan + 1) * Math.PI / 4) * 1.414;
  for (let i = 0; i < n; i++) {
    const k = s + i; if (k < 0 || k >= to[0].length) continue;
    const e = Math.min(1, i / 48, (n - i) / 240), v = f(i / SR, i) * g * e;
    to[0][k] += v * l; to[1][k] += v * r; tw[0][k] += v * l * send; tw[1][k] += v * r * send;
  }
}
const svf = (type) => { // zero-delay state-variable filter, modulatable
  let a = 0, b = 0; return (x, fc, q = 0.7) => {
    const g = Math.tan(Math.PI * clamp(fc, 20, 20000) / SR), k = 1 / q, h = 1 / (1 + g * (g + k));
    const v3 = x - b, v1 = h * (a + g * v3), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b;
    return type === 'lp' ? v2 : type === 'bp' ? v1 * k : x - k * v1 - v2;
  };
};
const saw = (f0) => { let p = rnd(); return (f) => { const d = (f ?? f0) / SR; p += d; if (p >= 1) p -= 1; let v = 2 * p - 1; if (p < d) { const t = p / d; v -= t + t - t * t - 1; } else if (p > 1 - d) { const t = (p - 1) / d; v -= t * t + t + t + 1; } return v; }; };

// ── instruments ──────────────────────────────────────────────────────────────
/** Clock escapement: a noise contact, then steel and wood modes. */
function tick(at, { g = 1, pitch = 1, pan = 0, send = 0.14, body = 1 } = {}) {
  const modes = [[2130, 0.030, 0.55], [3420, 0.022, 0.5], [5210, 0.014, 0.42], [7900, 0.009, 0.3], [640, 0.045, 0.55 * body], [310, 0.055, 0.5 * body]].map(([f, d, a]) => [f * pitch, d, a, rnd() * 6]);
  const hp = svf('hp');
  add(at, 0.35, (t) => { let v = 0; for (const [f, d, a, p] of modes) v += a * Math.exp(-t / d) * Math.sin(TAU * f * t + p); return v * 0.42 + hp(nz(), 4200) * Math.exp(-t / 0.0022) * 0.7 + (t > 0.011 ? hp(nz(), 5200) * Math.exp(-(t - 0.011) / 0.0014) * 0.35 : 0); }, { g, pan, send });
}
const kick = (at, g = 1, to = dry) => { let ph = 0; add(at, 0.42, (t) => { ph += TAU * (46 + 130 * Math.exp(-t / 0.022)) / SR; return Math.tanh(1.6 * Math.sin(ph)) * Math.exp(-t / 0.15) + nz() * Math.exp(-t / 0.002) * 0.25; }, { g, send: 0.03, to }); };
const hat = (at, g, pan, d = 0.018) => { const hp = svf('hp'); add(at, 0.12, (t) => hp(nz(), 7800, 0.9) * Math.exp(-t / d), { g, pan, send: 0.10 }); };
const clap = (at, g) => { const bp = svf('bp'); add(at, 0.3, (t) => { let e = 0; for (const o of [0, 0.011, 0.021]) if (t >= o) e = Math.exp(-(t - o) / (o === 0.021 ? 0.075 : 0.006)); return bp(nz(), 1500, 0.8) * e * 2; }, { g, send: 0.35 }); };
/** Drop into water: Minnaert bubble — a sine that chirps upward as the cavity closes. */
const drip = (at, f, g, pan, up = 1.2) => { let ph = 0; add(at, 0.35, (t) => { ph += TAU * f * (1 + up * Math.min(1, t / 0.05) * t * 4) / SR; return Math.sin(ph) * Math.exp(-t / 0.035) * Math.min(1, t / 0.002); }, { g, pan, send: 0.75 }); };
/** Plucked paper / marimba-ish mallet with a little breath. */
const pluck = (at, m, g, pan, { d = 0.22, bright = 1, send = 0.35, to = duckable, tw = duckWet } = {}) => { const f = mtof(m), hp = svf('bp'); add(at, d * 5, (t) => (Math.sin(TAU * f * t) + 0.34 * bright * Math.sin(TAU * f * 3.99 * t) * Math.exp(-t / 0.03) + 0.16 * bright * Math.sin(TAU * f * 9.1 * t) * Math.exp(-t / 0.012)) * Math.exp(-t / d) + hp(nz(), f * 4, 2) * Math.exp(-t / 0.006) * 0.5 * bright, { g, pan, send, to, tw }); };
/** Wide detuned pad with a moving filter. */
function pad(at, len, notes, { g = 0.1, att = 0.3, rel = 0.4, cut = () => 1500, send = 0.45, voices = 5, det = 0.11, to = duckable, tw = duckWet, sub = 0 } = {}) {
  for (const m of notes) for (const side of [-1, 1]) {
    const os = Array.from({ length: voices }, (_, i) => saw(mtof(m + (i - (voices - 1) / 2) * det * 0.5 + side * 0.03))), lp = svf('lp'), lp2 = svf('lp'); const f = mtof(m);
    add(at, len, (t) => { let v = 0; for (const o of os) v += o(); const c = cut(at + t); const e = clamp(t / att) ** 1.4 * clamp((len - t) / rel); return (lp2(lp(v / voices, c, 0.8), c * 1.6, 0.6) + sub * Math.sin(TAU * f * t)) * e; }, { g, pan: side * 0.8, send, to, tw });
  }
}
/** Voices without words: saw through moving formants. */
function choir(at, len, notes, g, att = 0.5, rel = 0.5) {
  for (const m of notes) for (const side of [-1, 1]) {
    const os = [0, 1, 2].map((i) => saw(1)), F = [[620, 7], [1080, 9], [2550, 10]].map(([f, q]) => [svf('bp'), f * (1 + side * 0.03), q]), ph = rnd() * 6;
    add(at, len, (t) => { const f = mtof(m) * (1 + 0.004 * Math.sin(TAU * 5.1 * t + ph) * clamp(t * 2)); let v = os[0](f) + os[1](f * 1.004) + os[2](f * 0.996), o = 0; for (const [b, c, q] of F) o += b(v, c * (0.85 + 0.3 * clamp(t / len)), q); return o * clamp(t / att) ** 1.3 * clamp((len - t) / rel); }, { g, pan: side * 0.65, send: 0.8, to: duckable, tw: duckWet });
  }
}
const bass = (at, len, m, g) => { const o = saw(mtof(m)), lp = svf('lp'); add(at, len, (t) => (0.8 * Math.sin(TAU * mtof(m) * t) + 0.6 * lp(o(), 180 + 900 * Math.exp(-t / 0.08), 1.1)) * clamp(t / 0.004) * clamp((len - t) / 0.03), { g, send: 0.02, to: duckable, tw: duckWet }); };
const noiseSweep = (at, len, f0, f1, g, { q = 1.2, shape = (x) => x * x, pan = () => 0, send = 0.3, type = 'bp' } = {}) => { for (const s of [-1, 1]) { const b = svf(type); add(at, len, (t) => { const x = t / len; return b(nz(), f0 * (f1 / f0) ** x, q) * shape(x); }, { g, pan: s * 0.7, send }); } };
const boom = (at, g, f = 34, d = 0.9) => { let ph = 0; add(at, d * 4, (t) => { ph += TAU * (f + 78 * Math.exp(-t / 0.05)) / SR; return Math.tanh(2.2 * Math.sin(ph) * Math.exp(-t / d)) * 0.9; }, { g, send: 0.12 }); };

// ── 0.0  a second ────────────────────────────────────────────────────────────
tick(0, { g: 1.0 }); tick(0.5, { g: 0.9, pitch: 0.94, pan: 0.1 }); tick(1.0, { g: 1.0 });
{ // the hand gets away: one tick per 6° crossed (same curve as the picture)
  let last = 3; for (let t = 1.0; t < 1.97; t += 0.0005) { const deg = 18 + 1150 * (t - 1) ** 3.2, k = Math.floor(deg / 6); if (k > last) { last = k; const x = t - 1; tick(t, { g: 0.55 * (1 - 0.45 * x), pitch: 1 + x * 0.9, pan: Math.sin(deg * Math.PI / 180) * 0.7, body: 1 - x, send: 0.10 + 0.2 * x }); } }
}
drip(1.13, 420, 0.30, 0, 2.4);                                                          // the hub lets go
{ let p = 0; add(1.14, 0.86, (t) => { const x = t / 0.86; p += TAU * (170 + 700 * Math.sin(Math.PI * Math.min(1, x * 1.05)) ** 1.5) / SR; return Math.sin(p) * Math.sin(Math.PI * x) * 0.5; }, { g: 0.10, send: 0.5 }); }
noiseSweep(1.1, 0.9, 300, 7000, 0.16, { shape: (x) => x ** 3 });
pad(1.0, 1.0, [50, 57], { g: 0.05, att: 0.95, rel: 0.02, cut: (t) => 200 + 1800 * (t - 1) ** 3 });

// ── 2.0  a splash ────────────────────────────────────────────────────────────
boom(2.0, 0.62, 36, 0.42); kick(2.0, 0.85);
for (const s of [-1, 1]) { const b = svf('bp'), h = svf('hp'); add(2.0, 1.4, (t) => b(nz(), 700 + 2600 * Math.exp(-t / 0.16), 0.6) * Math.exp(-t / 0.20) * 1.1 + h(nz(), 5000) * Math.exp(-t / 0.10) * 0.35, { g: 0.42, pan: s * 0.6, send: 0.6 }); }
for (let i = 0; i < 26; i++) { const x = rnd(); drip(2.03 + 0.30 * x * x + rnd() * 0.02, 500 + 1900 * rnd(), 0.10 * (1 - x * 0.5), nz() * 0.8, 0.6 + rnd()); }
pad(2.12, 2.3, [50, 57, 60, 64, 65, 69], { g: 0.088, att: 0.5, rel: 0.5, cut: (t) => 380 + 500 * (t - 2.1) + 2600 * clamp((t - 3.7) / 0.8) ** 2, send: 0.8, det: 0.16 });
{ let p = 0; add(2.1, 1.6, (t) => { p += TAU * (72 - 14 * t) / SR; return Math.sin(p) * clamp(t / 0.3) * clamp((1.6 - t) / 0.5); }, { g: 0.055, send: 0.1 }); }
[[2.5, 81, -.5], [2.75, 88, .5], [2.875, 84, -.2], [3.125, 93, .7], [3.25, 86, -.7], [3.375, 91, .2], [3.5, 96, 0]].forEach(([t, m, p], i) => { pluck(t, m, 0.075, p, { d: 0.5, bright: 0.5, send: 0.95 }); drip(t + 0.004, mtof(m - 12), 0.05, p); });
tick(3.0, { g: 0.30, pitch: 0.5, send: 0.7 });                                          // the same tick, stretched by bullet time
for (let i = 0; i < 22; i++) drip(3.62 + 0.45 * rnd(), 420 + 1500 * rnd(), 0.085, nz() * 0.8, 0.8);
noiseSweep(3.64, 0.86, 240, 5200, 0.17, { shape: (x) => Math.sin(Math.PI * x ** 0.7) ** 1.2 * 0.6 + x ** 5, send: 0.5 });
{ let p = 0; add(3.66, 0.84, (t) => { const x = t / 0.84; p += TAU * (146.8 * 2 ** (2 * (1 - (1 - x) ** 2.4))) / SR; return (Math.sin(p) + 0.25 * Math.sin(2 * p)) * Math.sin(Math.PI * Math.min(1, x * 1.02)) ** 0.7; }, { g: 0.12, send: 0.6 }); }

// ── 4.5  a day ───────────────────────────────────────────────────────────────
const sunArc = (t) => 500 + 5200 * Math.sin(Math.PI * clamp((t - 4.4) / 2.2)) ** 1.6;
boom(4.5, 0.26, 43, 0.35);
pad(4.46, 2.6, [41, 53, 57, 60, 64, 67], { g: 0.108, att: 0.10, rel: 0.5, cut: sunArc, sub: 0.07 });
{ const h = svf('hp'); add(4.5, 1.2, (t) => h(nz(), 6000) * Math.exp(-t / 0.35), { g: 0.09, send: 0.6 }); }
for (let b = 0; b < 5; b++) { const t = 4.5 + b * 0.5; kick(t, b === 4 ? 0.6 : 0.8); if (b % 2) clap(t, 0.24); }
for (let i = 0; i < 20; i++) { const t = 4.5 + i * 0.125; hat(t, (i % 4 === 2 ? 0.17 : 0.085) * (i > 14 ? 0.6 : 1), i % 2 ? 0.35 : -0.35, i % 4 === 2 ? 0.05 : 0.016); if (i % 2 === 0) tick(t, { g: 0.12, pitch: 1.3, pan: i % 4 ? 0.5 : -0.5, body: 0.2 }); }
[[4.5, 29], [4.875, 29], [5.0, 41], [5.25, 36], [5.5, 29], [5.875, 29], [6.0, 40], [6.25, 36], [6.5, 29], [6.75, 31]].forEach(([t, m]) => bass(t, 0.2, m + 12, 0.17));
[72, 76, 79, 84, 81, 79, 76, 72, 74, 76, 79, 81, 84, 88].forEach((m, i) => pluck(4.75 + i * 0.125, m, 0.125, Math.sin(i * 1.3) * 0.6, { d: 0.16 }));
for (let i = 0; i < 46; i++) { const x = rnd() ** 0.7; pluck(6.14 + 0.5 * x, 84 + [0, 3, 5, 7, 10, 12, 15, 17][Math.floor(rnd() * 8)], 0.020 + 0.018 * rnd(), nz(), { d: 0.05, bright: 1.6, send: 0.5 }); } // windows switching on
noiseSweep(6.4, 0.6, 500, 6000, 0.14, { shape: (x) => x ** 2.5 });

// ── 7.0  a year ──────────────────────────────────────────────────────────────
boom(7.0, 0.36, 49, 0.3);
pad(6.98, 2.6, [43, 55, 60, 62, 65, 69], { g: 0.100, att: 0.03, rel: 0.25, cut: (t) => 1100 + 5200 * clamp((t - 7) / 2.4) ** 1.5, sub: 0.06 });
for (let b = 0; b < 5; b++) { const t = 7 + b * 0.5; kick(t, 0.88); if (b % 2) clap(t, 0.32); }
for (let t = 7, i = 0; t < 9.48; i++) { const st = t < 8.5 ? 0.125 : t < 9.0 ? 0.0625 : 0.03125; hat(t, (i % 4 === 2 ? 0.17 : 0.09) * (t > 9 ? 0.75 : 1), i % 2 ? 0.4 : -0.4, i % 4 === 2 ? 0.045 : 0.014); t += st; }
[[7, 31], [7.375, 31], [7.5, 43], [7.75, 38], [8, 31], [8.375, 31], [8.5, 43], [8.75, 38], [9, 31], [9.125, 31], [9.25, 31], [9.375, 31]].forEach(([t, m], i) => bass(t, 0.17, m + 12, 0.18));
{ // each ring is a note; the rings come faster and faster
  const sc = [0, 2, 5, 7, 9]; let t = 7, i = 0; while (t < 9.47) { const x = (t - 7) / 2.47, st = t < 8 ? 0.125 : t < 8.75 ? 0.0625 : 0.03125; const n = i % 15, m = 67 + 12 * Math.floor((n % 10) / 5) + sc[n % 5] + (x > 0.55 ? 12 : 0); pluck(t, m, 0.125 * (1 - 0.5 * x), Math.sin(i * 0.9) * 0.75, { d: 0.17 - 0.09 * x, bright: 1 + x }); t += st; i++; }
}
for (let i = 0; i < 16; i++) { const h = svf('bp'); const t0 = 7.05 + i * 0.03; add(t0, 0.05, (t) => h(nz(), 2600 + i * 60, 1.5) * Math.exp(-t / 0.008), { g: 0.16, pan: Math.sin(i) * 0.7, send: 0.2 }); } // odometer flutter
noiseSweep(8.3, 1.2, 400, 9500, 0.20, { shape: (x) => x ** 2.6 });
{ const o = saw(1), lp = svf('lp'); add(8.5, 1.0, (t) => lp(o(98 * 2 ** (t * 2)), 400 + 5000 * t, 2) * t ** 1.5, { g: 0.10, send: 0.4 }); }

// ── 9.5  a turn of the galaxy ────────────────────────────────────────────────
boom(9.5, 0.62, 36, 0.6); kick(9.5, 0.9);
{ const h = svf('hp'); add(9.5, 2.4, (t) => h(nz(), 5200) * Math.exp(-t / 0.7), { g: 0.15, send: 0.8 }); }
pad(9.5, 2.75, [36, 48, 55, 59, 62, 64, 71], { g: 0.120, att: 0.05, rel: 0.12, cut: (t) => 900 + 4600 * Math.sin(Math.PI * clamp((t - 9.3) / 3.2)) ** 1.2, send: 0.7, det: 0.17, sub: 0.05 });
choir(9.55, 2.7, [60, 64, 67, 71, 74], 0.115, 0.7, 0.15);
[[9.5, 24], [10.5, 24], [11.5, 24]].forEach(([t, m]) => bass(t, 0.95, m + 12, 0.15));
kick(10.5, 0.55); kick(11.5, 0.55); clap(11.0, 0.22);
for (let i = 0; i < 24; i++) { const t0 = 9.55 + i * 0.018; add(t0, 0.03, (t) => nz() * Math.exp(-t / 0.004), { g: 0.06, pan: nz() * 0.6, send: 0.3 }); }
for (let i = 0; i < 54; i++) { const t = 9.7 + 2.3 * rnd(); pluck(t, 84 + [0, 2, 4, 7, 11, 12, 14, 16, 19][Math.floor(rnd() * 9)], 0.016 + 0.024 * rnd(), nz(), { d: 0.35, bright: 0.3, send: 1 }); }
[79, 83, 86, 91].forEach((m, i) => pluck(10.5 + i * 0.25, m, 0.075, i % 2 ? 0.4 : -0.4, { d: 0.6, bright: 0.4, send: 0.9 }));

// ── mix: sidechain, reverb ───────────────────────────────────────────────────
const duck = new Float64Array(N).fill(1);
[2, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10.5, 11.5].forEach((k) => { for (let i = 0; i < 0.3 * SR; i++) { const j = Math.round(k * SR) + i; if (j < N) duck[j] = Math.min(duck[j], 0.28 + 0.72 * (i / (0.3 * SR)) ** 0.7); } });
const mix = [new Float64Array(N), new Float64Array(N)];
function reverb(inp, { size = 1, decay = 2.6, damp = 5200 }) { // 8-line feedback delay network
  const D = [1557, 1777, 1999, 2203, 2411, 2647, 2861, 3089].map((d) => Math.round(d * size)), L = D.map((d) => new Float64Array(d)), p = D.map(() => 0), z = D.map(() => 0);
  const g = D.map((d) => 10 ** (-3 * d / SR / decay)), a = Math.exp(-TAU * damp / SR), out = [new Float64Array(N), new Float64Array(N)];
  const pre = Math.round(0.014 * SR), ap = [[347, 113, 37].map((d) => ({ b: new Float64Array(d), i: 0 })), [367, 127, 41].map((d) => ({ b: new Float64Array(d), i: 0 }))];
  for (let i = 0; i < N; i++) {
    const x = [0, 1].map((c) => { let v = i >= pre ? inp[c][i - pre] : 0; for (const s of ap[c]) { const q = s.b[s.i], y = q - 0.62 * v; s.b[s.i] = v + 0.62 * y; s.i = (s.i + 1) % s.b.length; v = y; } return v; });
    const o = L.map((b, k) => { const v = b[p[k]]; z[k] = v * (1 - a) + z[k] * a; return z[k] * g[k]; }), sum = o.reduce((s, v) => s + v, 0) * 0.25;
    for (let k = 0; k < 8; k++) { L[k][p[k]] = o[k] - sum + x[k & 1] * 0.5; p[k] = (p[k] + 1) % D[k]; }
    out[0][i] = o[0] + o[2] + o[4] - o[6]; out[1][i] = o[1] + o[3] + o[5] - o[7];
  } return out;
}
const send = [0, 1].map((c) => { const o = new Float64Array(N); for (let i = 0; i < N; i++) o[i] = wet[c][i] + duckWet[c][i] * (0.5 + 0.5 * duck[i]); return o; });
const rv = reverb(send, { size: 1.15, decay: 3.0 });
for (let c = 0; c < 2; c++) { const hp = svf('hp'); for (let i = 0; i < N; i++) mix[c][i] = dry[c][i] + duckable[c][i] * duck[i] + hp(rv[c][i], 160) * 0.42; }

// ── 12.0  rewind: the film's own soundtrack, literally played backwards ──────
const R0 = 12 * SR, R1 = 13 * SR;
for (let c = 0; c < 2; c++) {
  const src = mix[c].slice(0, R0), hp = svf('hp');
  for (let i = R0; i < N; i++) {
    if (i >= R1) { mix[c][i] = 0; continue; }
    const x = (i - R0) / SR, pos = 12 - (x * 1.6 + 10.0 * x ** 2.6), k = pos * SR, j = Math.floor(k), f = k - j;  // accelerating tape
    const v = j > 0 && j + 1 < R0 ? src[j] * (1 - f) + src[j + 1] * f : 0;
    mix[c][i] = hp(v, 60 + 420 * x) * (0.9 - 0.15 * x) * Math.min(1, (i - R0) / 200 + 0.4, (R1 - i) / 30);
  }
}
{ let p = 0; for (let i = R0; i < R1; i++) { const x = (i - R0) / SR; p += TAU * (180 * 2 ** (4.2 * x * x)) / SR; const v = Math.sin(p) * 0.05 * x * Math.min(1, (R1 - i) / 30); mix[0][i] += v; mix[1][i] += v; } }

// ── 13.0  now ────────────────────────────────────────────────────────────────
for (const b of [dry, wet, duckable, duckWet]) for (const c of b) c.fill(0);
tick(13.0, { g: 1.15, send: 0.5 }); tick(13.5, { g: 0.8, pitch: 0.94, send: 0.3 }); tick(14.0, { g: 0.8, send: 0.3 }); tick(14.5, { g: 0.8, pitch: 0.94, send: 0.3 });
pad(13.5, 1.42, [36, 48, 55, 62, 64, 71], { g: 0.052, att: 0.05, rel: 0.7, cut: (t) => 2600 * Math.exp(-(t - 13.5) * 1.3) + 300, send: 0.7, sub: 0.3 });
[[13.5, 76], [13.5, 83], [13.62, 86]].forEach(([t, m], i) => pluck(t, m, 0.09, [-.4, .4, 0][i], { d: 0.7, bright: 0.4, send: 0.9 }));
kick(13.5, 0.35); noiseSweep(14.58, 0.4, 500, 4200, 0.07, { shape: (x) => Math.sin(Math.PI * x) ** 2 });
const rv2 = reverb([0, 1].map((c) => { const o = new Float64Array(N); for (let i = 0; i < N; i++) o[i] = wet[c][i] + duckWet[c][i]; return o; }), { size: 1.15, decay: 1.5 });
for (let c = 0; c < 2; c++) for (let i = R1; i < N; i++) mix[c][i] += dry[c][i] + duckable[c][i] + rv2[c][i] * 0.42;

// ── master: glue, look-ahead limiter, dither ─────────────────────────────────
for (const c of [0, 1]) { const hi = svf('hp'), air = svf('hp'), lo = svf('lp'); for (let i = 0; i < N; i++) { const x = mix[c][i]; mix[c][i] = x + 0.75 * hi(x, 2300, 0.6) + 0.5 * air(x, 7000, 0.6) - 0.34 * lo(x, 95, 0.6); } } // tilt EQ
{ let e = 0; for (let i = 0; i < N; i++) { const p = Math.max(Math.abs(mix[0][i]), Math.abs(mix[1][i])); e = p > e ? e + (p - e) * 0.006 : e + (p - e) * 0.00012; const g = e > 0.34 ? (0.34 / e) ** 0.35 : 1; mix[0][i] *= g * 1.22; mix[1][i] *= g * 1.22; } }
for (let i = N - 720; i < N; i++) { const f = (N - i) / 720; mix[0][i] *= f; mix[1][i] *= f; } // tail closes before the loop point
const CEIL = 0.74, LA = 240, need = new Float64Array(N + LA).fill(1);
for (let i = 0; i < N; i++) { const p = Math.max(Math.abs(mix[0][i]), Math.abs(mix[1][i])); if (p > CEIL) { const g = CEIL / p; for (let k = 0; k <= LA; k++) { const j = i - k; if (j >= 0) { const v = g + (1 - g) * (k / LA); if (v < need[j]) need[j] = v; } } } }
let gr = 1; const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { gr = need[i] < gr ? need[i] : gr + (need[i] - gr) * 0.0006; for (let c = 0; c < 2; c++) buf.writeInt16LE(Math.round(clamp(mix[c][i] * gr + (rnd() - rnd()) / 65536, -0.98, 0.98) * 32767), 44 + i * 4 + c * 2); }
writeFileSync(process.argv[2] || 'score.wav', buf);
