// Static server for the FRESHLOOP frontend (used on Railway).
// It serves the files in this folder as they are, plus /config.js, which tells
// the app which backend belongs to this environment (production or dev).
// No dependencies: plain Node.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 8080;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

// Files that must never be served (server code, package files).
const PRIVATE = new Set(['server.js', 'package.json', 'package-lock.json']);

/** The runtime config for this environment, as a JS module. */
export function configModule(env = process.env) {
  const config = {
    apiUrl: (env.API_URL || '').replace(/\/+$/, ''),
    env: env.APP_ENV || 'local',
  };
  return `export const CONFIG = ${JSON.stringify(config)};\n`;
}

/** Map a URL path to a file inside ROOT, or null if it would leave ROOT or is private. */
export function resolvePath(urlPath, root = ROOT) {
  let p;
  try {
    p = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null;
  }
  if (p.includes('\0')) return null;
  if (p.endsWith('/')) p += 'index.html';
  const full = normalize(join(root, p));
  const base = root.endsWith(sep) ? root : root + sep;
  if (!full.startsWith(base)) return null;
  const rel = full.slice(base.length);
  if (PRIVATE.has(rel) || rel.split(sep).some((part) => part.startsWith('.') || part === 'node_modules')) return null;
  return full;
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
};

export async function handle(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', ...SECURITY_HEADERS }).end();
    return;
  }
  if (req.url.split('?')[0] === '/config.js') {
    res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
    res.end(req.method === 'HEAD' ? undefined : configModule());
    return;
  }
  const file = resolvePath(req.url);
  if (!file) {
    res.writeHead(404, SECURITY_HEADERS).end('Not found');
    return;
  }
  try {
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    const body = await readFile(file);
    const cache = file.endsWith('sw.js') || file.endsWith('.html') ? 'no-cache' : 'public, max-age=300';
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': cache, ...SECURITY_HEADERS });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, SECURITY_HEADERS).end('Not found');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer(handle).listen(PORT, () => console.log(`FRESHLOOP frontend on :${PORT} (${process.env.APP_ENV || 'local'})`));
}
