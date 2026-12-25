// The ground below a flight, read from the same free height pictures that the 3D view uses.
import { greatCircle } from './geo.js';

const TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const SIZE = 256; // pixels across a picture
const SPOTS = 150; // along a flight, which is every other pixel of its graph
const MOST = 6; // pictures for a flight, about 90 KB each
const CLOSEST = 9; // zoom, where a pixel is about 300 metres
const KEPT = 60; // pictures in memory

/** Places along a path, evenly spread in time. Gaps in it are filled in along the shortest way. */
export function spotsAlong(path) {
  const step = (path.at(-1).time - path[0].time) / SPOTS;
  const spots = [];
  path.forEach(({ time, lon, lat }, i) => {
    const before = path[i - 1];
    const steps = before && step ? Math.round((time - before.time) / step) : 0;
    if (steps > 1) {
      greatCircle(before, { lon, lat }, steps).slice(1, -1).forEach(([lon, lat], k) => spots.push({ time: before.time + ((k + 1) * (time - before.time)) / steps, lon, lat }));
    }
    if (!spots.length || i === path.length - 1 || time - spots.at(-1).time >= step) spots.push({ time, lon, lat });
  });
  return spots;
}

/** Which picture shows a place, and where in it. */
export function tileOf({ lon, lat }, zoom) {
  const across = 2 ** zoom;
  const sin = Math.sin((Math.min(85, Math.max(-85, lat)) * Math.PI) / 180);
  const x = Math.min(across - 1e-9, Math.max(0, (lon / 360 + 0.5) * across));
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * across;
  return { tile: `${zoom}/${Math.floor(x)}/${Math.floor(y)}`, x: Math.floor((x % 1) * SIZE), y: Math.floor((y % 1) * SIZE) };
}

/** The closest zoom that needs only a few pictures for all places. */
export function zoomFor(spots) {
  let zoom = CLOSEST;
  while (zoom && new Set(spots.map((spot) => tileOf(spot, zoom).tile)).size > MOST) zoom--;
  return zoom;
}

/** Metres above the sea from a pixel's red, green and blue. The sea floor counts as sea level. */
export const metresOf = (red, green, blue) => Math.max(0, red * 256 + green + blue / 256 - 32768);

const pictures = new Map(); // tile -> its pixels

function pixelsOf(tile) {
  if (!pictures.has(tile)) {
    const pixels = (async () => {
      const res = await fetch(`${TILES}/${tile}.png`);
      if (!res.ok) throw new Error('No ground heights');
      const picture = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(picture, 0, 0);
      return context.getImageData(0, 0, SIZE, SIZE).data;
    })();
    pixels.catch(() => pictures.delete(tile)); // worth trying again next time
    pictures.set(tile, pixels);
    if (pictures.size > KEPT) pictures.delete(pictures.keys().next().value);
  }
  return pictures.get(tile);
}

/** The ground below a path as a list of { time, value }, in metres above the sea. */
export async function groundBelow(path) {
  const spots = spotsAlong(path);
  const zoom = zoomFor(spots);
  return Promise.all(spots.map(async (spot) => {
    const { tile, x, y } = tileOf(spot, zoom);
    const pixels = await pixelsOf(tile);
    return { time: spot.time, value: metresOf(...pixels.subarray((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3)) };
  }));
}

/** The height of the ground at a time, from such a list. */
export function groundAt(ground, time) {
  const next = ground.findIndex((spot) => spot.time >= time);
  if (next === -1) return ground.at(-1).value;
  const [a, b] = [ground[Math.max(0, next - 1)], ground[next]];
  return a === b || a.time === b.time ? b.value : a.value + ((b.value - a.value) * (time - a.time)) / (b.time - a.time);
}
