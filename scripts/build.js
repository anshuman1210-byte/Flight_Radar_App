// Gathers the page and the two libraries it uses into dist/, ready for static hosting.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { headersFile } from '../server/headers.js';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const libraries = [
  ['node_modules/maplibre-gl/dist', 'vendor/maplibre', ['maplibre-gl.mjs', 'maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs', 'maplibre-gl.css']],
  ['node_modules/@fontsource/b612/files', 'vendor/b612', ['b612-latin-400-normal.woff2', 'b612-latin-700-normal.woff2']],
];

await rm(dist, { recursive: true, force: true });
await cp(path.join(root, 'public'), dist, { recursive: true });
await writeFile(path.join(dist, '_headers'), headersFile());
for (const [from, to, files] of libraries) {
  await mkdir(path.join(dist, to), { recursive: true });
  for (const file of files) await cp(path.join(root, from, file), path.join(dist, to, file));
}
