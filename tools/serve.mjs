// Local stand-in for Vercel: serves ../public with cleanUrls, the 404 page, the redirects and the
// response headers (including the CSP) from ../vercel.json. usage: node serve.mjs [port]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.mp4': 'video/mp4',
};
const pattern = (src) => new RegExp('^' + src.replace(/\(\.\*\)/g, '(.*)') + '$');

export function serve(port = 4817) {
  const server = http.createServer((req, res) => {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    const p = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    for (const r of cfg.redirects ?? []) {
      if (p === r.source) {
        res.writeHead(308, { Location: r.destination });
        return res.end();
      }
    }
    for (const rule of cfg.headers ?? []) {
      if (pattern(rule.source).test(p)) for (const h of rule.headers) res.setHeader(h.key, h.value);
    }
    let file = path.join(PUB, p);
    let status = 200;
    if (p.endsWith('/')) file = path.join(file, 'index.html');
    else if (!path.extname(p)) file += '.html';
    if (!file.startsWith(PUB) || !fs.existsSync(file)) {
      file = path.join(PUB, '404.html');
      status = 404;
    }
    const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
    const size = fs.statSync(file).size;
    // A video is fetched in byte ranges, and WebKit plays one only from a server that answers them,
    // as S3 and CloudFront do.
    const range = status === 200 && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      res.writeHead(206, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(status, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

// Answers a browser context's requests for `site` from the local copy at `local`. A request still
// in flight when its page closes (the hero video streams in ranges) has nobody left to answer, so
// it is dropped; any other error still fails the run.
export const relay = (ctx, site, local) =>
  ctx.route(`${site}/**`, async (route) => {
    try {
      await route.fulfill({ response: await route.fetch({ url: route.request().url().replace(site, local) }) });
    } catch (e) {
      if (!/closed|disposed/i.test(e.message)) throw e;
    }
  });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 4817;
  await serve(port);
  console.log(`http://localhost:${port}`);
}
