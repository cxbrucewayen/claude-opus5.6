// Offline renderer: headless Chromium → PNG sequence (→ ffmpeg).
//   node tools/render.mjs --out DIR [--from 0 --to 15 | --at 1.2,3.4] [--spp 12] [--w 1920 --h 1080] [--workers 1]
// Frames already on disk are skipped, so an interrupted render resumes.
import { mkdirSync, existsSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const root = path.resolve(import.meta.dirname, '..'), out = path.resolve(arg('out', 'frames')); mkdirSync(out, { recursive: true });
const w = +arg('w', 1920), h = +arg('h', 1080), spp = arg('spp', '12'), FPS = 60, workers = +arg('workers', 1), step = +arg('step', 1);
const sppAt = (t) => { // "12" or "0-2:24,2-4.5:12,…"
  if (!spp.includes(':')) return +spp;
  for (const s of spp.split(',')) { const [r, n] = s.split(':'), [a, b] = r.split('-').map(Number); if (t >= a && t < b) return +n; } return 12;
};
const jobs = arg('at') ? arg('at').split(',').map((t) => ({ t: +t, name: `t${(+t).toFixed(3)}.png` }))
  : Array.from({ length: Math.round((+arg('to', 15) - +arg('from', 0)) * FPS / step) }, (_, i) => { const f = Math.round(+arg('from', 0) * FPS) + i * step; return { t: f / FPS, name: `f${String(f).padStart(4, '0')}.png` }; });
const todo = jobs.filter((j) => arg('force') || arg('at') || !existsSync(path.join(out, j.name)));
const { server, port } = await serve(root);
const total = todo.length, t0 = Date.now(); let done = 0;
await Promise.all(Array.from({ length: workers }, async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => { if (!/GPU stall/.test(m.text())) console.log(m.text()); }); page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.goto(`http://127.0.0.1:${port}/tools/render.html?w=${w}&h=${h}`);
  await page.waitForFunction(() => document.title !== 'render', null, { timeout: 120000 });
  if (await page.title() === 'failed') process.exit(1);
  for (let j; (j = todo.shift());) {
    const r = await page.evaluate(([t, s, sh]) => window.shoot(t, s, sh), [j.t, sppAt(j.t), +arg('shutter', 0.8)]);
    const f = path.join(out, j.name); writeFileSync(f + '.tmp', Buffer.from(r.b64, 'base64')); renameSync(f + '.tmp', f); done++;
    if (arg('at') || done % 20 === 0) console.log(`${j.name} ${(r.ms / 1000).toFixed(1)}s  [${done}/${total}] eta ${((Date.now() - t0) / done * (total - done) / 60000).toFixed(1)}m`);
  }
  await browser.close();
}));
server.close();
