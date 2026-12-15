// Serves a built folder (default: dist/) the way Vercel will: same files, same response headers
// from vercel.json (including the Content-Security-Policy). Used by the deploy check.
// Usage: node tests/serve.mjs [folder] [port]
import { createServer } from 'node:http';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const ROOT = process.argv[2] || join(import.meta.dirname, '..', 'dist');
const PORT = +(process.argv[3] || 4174);
const cfg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'vercel.json'), 'utf8'));
const HEADERS = Object.fromEntries(cfg.headers.flatMap(h => h.headers.map(x => [x.key, x.value])));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.css': 'text/css' };

createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(normalize(ROOT)) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404, HEADERS); return res.end('Not found'); }
  res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(PORT, () => console.log(`Serving ${ROOT} with vercel.json headers at http://localhost:${PORT}/`));
