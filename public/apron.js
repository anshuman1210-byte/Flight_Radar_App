// Where a plane stands or rolls at an airport, from the gates, taxiways and runways in the free map.
const NAMED = (kind) => ['all', ['==', ['get', 'class'], kind], ['has', 'ref']];
const sign = (id, kind, minzoom, layout, paint) => ({
  id, type: 'symbol', source: 'openmaptiles', 'source-layer': 'aeroway', minzoom, filter: NAMED(kind),
  layout: { 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-rotation-alignment': 'viewport', 'text-padding': 4, ...layout },
  paint: { 'text-halo-width': 2.5, ...paint },
});

/** The colours of real airport signs: white on red for runways, black on yellow for taxiways. */
export const SIGNS = {
  'sign-gates': { 'text-color': '#14264f', 'text-halo-color': '#fff' },
  'sign-taxiways': { 'text-color': '#1a1a1a', 'text-halo-color': '#ffd84d' },
  'sign-runways': { 'text-color': '#fff', 'text-halo-color': '#a8201a' },
};
export const signLayers = [
  sign('sign-gates', 'gate', 14.5, { 'text-font': ['Noto Sans Regular'] }, SIGNS['sign-gates']),
  sign('sign-taxiways', 'taxiway', 14, { 'symbol-placement': 'line', 'symbol-spacing': 260 }, SIGNS['sign-taxiways']),
  sign('sign-runways', 'runway', 12.5, { 'symbol-placement': 'line-center', 'text-size': 13 }, SIGNS['sign-runways']),
];

const METRES = 111_195; // in a degree
const STILL = 2; // metres a second
const BY_GATE = 90; // metres, as gates are marked at the building and planes stop with their nose to it
const ON_WAY = 35;

/** Metres from a place to a line of [lon, lat] points. */
export function metresToLine({ lat, lon }, points) {
  const scale = Math.cos((lat * Math.PI) / 180);
  const flat = points.map(([x, y]) => [(x - lon) * METRES * scale, (y - lat) * METRES]);
  if (flat.length === 1) return Math.hypot(...flat[0]);
  let nearest = Infinity;
  for (let i = 1; i < flat.length; i++) {
    const [[ax, ay], [bx, by]] = [flat[i - 1], flat[i]];
    const [dx, dy] = [bx - ax, by - ay];
    const along = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    nearest = Math.min(nearest, Math.hypot(ax + along * dx, ay + along * dy));
  }
  return nearest;
}

/** The points or lines of a shape, each as a list of points. */
function partsOf({ type, coordinates }) {
  if (type === 'Point') return [[coordinates]];
  if (type === 'MultiPoint') return coordinates.map((point) => [point]);
  if (type === 'LineString') return [coordinates];
  return type === 'MultiLineString' ? coordinates : [];
}

/** Like "By gate A23", "On taxiway B" or "On runway 09L/27R", or '' when there is nothing with a name close by. */
export function spotText(plane, features) {
  const nearest = (kind, within) => {
    let best = null;
    for (const { properties, geometry } of features) {
      if (properties.class !== kind || !properties.ref) continue;
      for (const part of partsOf(geometry)) {
        const away = metresToLine(plane, part);
        if (away <= (best?.away ?? within)) best = { away, name: properties.ref };
      }
    }
    return best?.name;
  };
  const runway = nearest('runway', ON_WAY);
  if (runway) return `On runway ${runway}`;
  const gate = (plane.speed ?? 0) < STILL && nearest('gate', BY_GATE);
  if (gate) return /^[a-z]{3,}/i.test(gate) ? `By ${gate[0].toLowerCase()}${gate.slice(1)}` : `By gate ${gate}`;
  const taxiway = nearest('taxiway', ON_WAY);
  return taxiway ? `On taxiway ${taxiway}` : '';
}
