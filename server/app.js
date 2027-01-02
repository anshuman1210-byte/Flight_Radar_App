import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi } from './api.js';
import { isOwn } from './guard.js';
import { HEADERS } from './headers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mounts = [
  ['/vendor/maplibre/', path.join(root, 'node_modules/maplibre-gl/dist')],
  ['/vendor/b612/', path.join(root, 'node_modules/@fontsource/b612/files')],
  ['/', path.join(root, 'public')],
];
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

function json(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
  });
  res.end(JSON.stringify(body));
}

async function serveFile(res, pathname) {
  const [prefix, dir] = mounts.find(([p]) => pathname.startsWith(p));
  const file = path.resolve(dir, pathname.slice(prefix.length) || 'index.html');
  if (!file.startsWith(dir + path.sep)) return json(res, 404, { error: 'Not found' });
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': prefix === '/' ? 'no-cache' : 'public, max-age=86400',
      ...HEADERS,
    });
    res.end(body);
  } catch {
    json(res, 404, { error: 'Not found' });
  }
}

// A website can point its own name at this computer and then read the answers. It cannot hide that name, though.
const OWN_NAMES = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export function createApp(source) {
  return http.createServer(async (req, res) => {
    if (!OWN_NAMES.test(req.headers.host ?? '')) return json(res, 403, { error: 'Open this app at localhost.' });
    if (req.method !== 'GET') return json(res, 405, { error: 'Only GET is supported' });
    let url;
    let pathname;
    try {
      url = new URL(req.url, 'http://localhost');
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return json(res, 400, { error: 'Invalid address' });
    }
    if (!pathname.startsWith('/api/')) return serveFile(res, pathname);
    if (!isOwn(req.headers['sec-fetch-site'])) return json(res, 403, { error: 'Other websites cannot use this data.' });
    const { status, body } = await handleApi(source, url);
    json(res, status, body);
  });
}
