// What pilots find on their charts: control areas, tracks over the ocean and radio beacons.
import { heightText } from './units.js';

const list = (file, toItem) => {
  let found;
  return () => (found ??= fetch(`/${file}.json`).then((res) => {
    if (!res.ok) throw new Error(`Could not load ${file}`);
    return res.json();
  }).then((rows) => rows.map(toItem)).catch((error) => {
    found = null; // try again next time
    throw error;
  }));
};

// ---- Control areas ----

/** `rings` come as flat lists of longitudes and latitudes. */
export function toArea([id, name, lon, lat, flat]) {
  const rings = flat.map((ring) => ring.flatMap((v, i) => (i % 2 ? [] : [[v, ring[i + 1]]])));
  const [xs, ys] = [0, 1].map((k) => rings.flat().map((p) => p[k]));
  return { id, name, label: [lon, lat], rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}
export const loadAreas = list('areas', toArea);

export function isInside({ rings, box: [west, south, east, north] }, lon, lat) {
  if (lon < west || lon > east || lat < south || lat > north) return false;
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[x1, y1], [x2, y2]] = [ring[i], ring[j]];
      if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
    }
  }
  return inside;
}

/** Who guides planes at a place, or nothing where the map has a gap. */
export const areaAt = (areas, { lon, lat }) => areas.find((area) => isInside(area, lon, lat));
