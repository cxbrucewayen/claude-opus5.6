// Tiny static server shared by the renderer and by `npm run dev`.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg' };
export function serve(roots, port = 0) {
  roots = [].concat(roots);
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    for (const r of roots) {
      const f = path.join(r, path.normalize(p === '/' ? '/index.html' : p));
      if (f.startsWith(r) && existsSync(f) && statSync(f).isFile()) {
        const size = statSync(f).size, h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
        const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
        if (m) {
          const a = +m[1], b = m[2] ? +m[2] : size - 1;
          res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 });
          return createReadStream(f, { start: a, end: b }).pipe(res);
        }
        res.writeHead(200, { ...h, 'content-length': size });
        return createReadStream(f).pipe(res);
      }
    }
    res.writeHead(404); res.end();
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, port: server.address().port })));
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const { port } = await serve(path.resolve(import.meta.dirname, '..'), +(process.env.PORT || 5173));
  console.log(`http://localhost:${port}`);
}
