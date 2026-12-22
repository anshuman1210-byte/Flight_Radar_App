import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

export function parseBbox(params) {
  const [south, west, north, east] = ['south', 'west', 'north', 'east'].map((k) =>
    params.get(k) ? Number(params.get(k)) : NaN,
  );
  const ok =
    [south, west, north, east].every(Number.isFinite) &&
    south >= -90 && north <= 90 && west >= -180 && east <= 180 && south < north && west < east;
  return ok ? { south, west, north, east } : null;
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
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
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  } catch {
    json(res, 404, { error: 'Not found' });
  }
}

export function createApp(source) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      if (req.method !== 'GET') return json(res, 405, { error: 'Only GET is supported' });

      if (pathname === '/api/aircraft') {
        const bbox = parseBbox(url.searchParams);
        if (!bbox) return json(res, 400, { error: 'Invalid map area' });
        return json(res, 200, await source.getAircraft(bbox));
      }
      if (pathname === '/api/track') {
        const id = url.searchParams.get('id') ?? '';
        if (!/^[0-9a-f]{6}$/.test(id)) return json(res, 400, { error: 'Invalid aircraft id' });
        return json(res, 200, await source.getTrack(id));
      }
      await serveFile(res, pathname);
    } catch (error) {
      if (error instanceof URIError || error.code === 'ERR_INVALID_URL') {
        return json(res, 400, { error: 'Invalid address' });
      }
      if (!error.status) console.error(error);
      json(res, error.status ?? 500, {
        error: error.status ? error.message : 'Something went wrong on the server.',
        retryAfter: error.retryAfter,
      });
    }
  });
}
