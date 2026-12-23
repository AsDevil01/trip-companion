// Serves a build the way the live host does: real files as they are (addresses and query strings untouched, brotli
// when the browser takes it), and the app itself for any path without a file extension.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const dir = path.resolve(process.argv[2] || 'dist');
const port = Number(process.argv[3] || 8081);
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', map: 'application/json', woff2: 'font/woff2', ttf: 'font/ttf', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon' };
const packed = new Map();

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let file = path.join(dir, path.normalize(decodeURIComponent(url.pathname)));
    if (!file.startsWith(dir)) return res.writeHead(403).end();
    let ext = path.extname(file).slice(1).toLowerCase();
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (ext && !file.endsWith(path.sep)) return res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      file = path.join(dir, 'index.html');
      ext = 'html';
    }
    const head = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate' };
    let body = fs.readFileSync(file);
    if (/^(html|js|css|json|svg)$/.test(ext) && /\bbr\b/.test(req.headers['accept-encoding'] || '')) {
      const key = `${file}:${body.length}`;
      if (!packed.has(key)) packed.set(key, zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }));
      body = packed.get(key);
      head['Content-Encoding'] = 'br';
    }
    res.writeHead(200, { ...head, 'Content-Length': body.length }).end(req.method === 'HEAD' ? undefined : body);
  })
  .listen(port, () => console.log(`serving ${dir} on ${port}`));
