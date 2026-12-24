// What pilots find on their charts: control areas, tracks over the ocean and radio beacons.
import { greatCircle } from './geo.js';
import { feetText } from './units.js';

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

// ---- Radio beacons ----

export const toBeacon = ([code, name, type, khz, lat, lon]) => ({ code, name, type, khz, lat, lon });
export const loadBeacons = list('beacons', toBeacon);

const KINDS = {
  NDB: 'Simple radio beacon (NDB)',
  'NDB-DME': 'Simple radio beacon that also gives distance (NDB-DME)',
  VOR: 'Direction beacon (VOR)',
  'VOR-DME': 'Direction and distance beacon (VOR-DME)',
  VORTAC: 'Direction and distance beacon (VORTAC)',
  TACAN: 'Military direction and distance beacon (TACAN)',
  DME: 'Distance beacon (DME)',
};

/** Like "Direction and distance beacon (VOR-DME), 113.60 MHz". */
export const beaconText = ({ type, khz }) => `${KINDS[type] ?? 'Radio beacon'}, ${khz >= 10_000 ? `${(khz / 1000).toFixed(2)} MHz` : `${khz} kHz`}`;

/** Which of the three symbols it gets: simple ones reach about 50 nautical miles, the others far more. */
export const beaconIcon = ({ type }) => (type.startsWith('NDB') ? 'ndb' : type === 'DME' ? 'dme' : 'vor');

// ---- Tracks over the North Atlantic ----

/** Named points of the ocean's edges, by name. */
export const loadOceanPoints = list('ocean-points', ([name, lon, lat]) => [name, [lon, lat]]);

/** A track's line on the map. Points without a known place are left out, which only happens near its ends. */
export function trackLine({ points }, places) {
  const known = points.map((point) => (typeof point === 'string' ? places.get(point) : point)).filter(Boolean);
  return known.flatMap(([lon, lat], i) => (i ? greatCircle({ lon: known[i - 1][0], lat: known[i - 1][1] }, { lon, lat }, 12).slice(1) : [[lon, lat]]));
}

/** "eastbound", "westbound" or both, by the heights set aside for each. */
export const trackWay = ({ east, west }) => [east.length && 'eastbound', west.length && 'westbound'].filter(Boolean).join(' and ');

/** Like "From NEEKO to NETKI, between 34,000 ft and 40,000 ft". */
export function trackText({ points, east, west }) {
  const heights = [...east, ...west].map((level) => level * 100);
  const ends = [points[0], points.at(-1)].map((point) => (typeof point === 'string' ? point : `${point[1]}° N, ${-point[0]}° W`));
  return `From ${ends.join(' to ')}${heights.length ? `, between ${feetText(Math.min(...heights))} and ${feetText(Math.max(...heights))}` : ''}`;
}
