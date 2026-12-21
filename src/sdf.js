// Signed distance field of anything drawn on a 2D canvas (exact EDT, Felzenszwalb & Huttenlocher).
// Result is in pixels, negative inside.
export function createSDF(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const n = Math.max(w, h), f = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint32Array(n);
  const out = new Float64Array(w * h), inn = new Float64Array(w * h), res = new Float32Array(w * h), INF = 1e20;
  const edt1 = (g, off, st, len) => {
    v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = g[off];
    for (let q = 1, k = 0, s = 0; q < len; q++) {
      f[q] = g[off + q * st]; const q2 = q * q;
      do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    for (let q = 0, k = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k], d = q - r; g[off + q * st] = f[r] + d * d; }
  };
  return (draw) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); ctx.fillStyle = ctx.strokeStyle = '#000'; draw(ctx);
    const px = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) { // sub-pixel seeds from antialiased coverage
      const a = px[i * 4 + 3] / 255;
      if (a === 1) { out[i] = 0; inn[i] = INF; } else if (a === 0) { out[i] = INF; inn[i] = 0; } else { const d = 0.5 - a; out[i] = d > 0 ? d * d : 0; inn[i] = d < 0 ? d * d : 0; }
    }
    for (const g of [out, inn]) { for (let x = 0; x < w; x++) edt1(g, x, w, h); for (let y = 0; y < h; y++) edt1(g, y * w, 1, w); }
    for (let i = 0; i < w * h; i++) res[i] = Math.sqrt(out[i]) - Math.sqrt(inn[i]);
    // one binomial pass: removes the ±½ px ripple left by antialiased seeds
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; out[i] = (4 * res[i] + 2 * (res[i - 1] + res[i + 1] + res[i - w] + res[i + w]) + res[i - w - 1] + res[i - w + 1] + res[i + w - 1] + res[i + w + 1]) / 16;
    }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) res[y * w + x] = out[y * w + x];
    return res;
  };
}
