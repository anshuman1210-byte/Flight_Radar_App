// Rebuilds the airspace files in public/. Run it now and then.
// - areas.json: control areas from the VATSIM flight simulator network, CC BY-SA 4.0. The file keeps that licence.
// - beacons.json: radio beacons from OurAirports, in the public domain.
// - ocean-points.json: named points around the North Atlantic from the US FAA, for public use.
import { writeFile } from 'node:fs/promises';
import clipping from 'polygon-clipping';
import { isInside } from '../public/airspace.js';
import { table } from './csv.js';

const VATSIM = 'https://raw.githubusercontent.com/vatsimnetwork/vatspy-data-project/master/';
const FAA = 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/DesignatedPoint/FeatureServer/0/query';

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${new URL(url).host} returned an error (${res.status}).`);
  return res;
}

const save = async (file, rows) => {
  await writeFile(new URL(`../public/${file}.json`, import.meta.url), `[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]\n`);
  console.log(`Saved ${rows.length} rows in ${file}.json.`);
};
const round = (v, digits) => Number(Number(v).toFixed(digits));

// ---- Control areas ----

/** Leaves out points that a line passes within `slack` degrees of anyway. */
function simpler(line, slack) {
  const keep = new Set([0, line.length - 1]);
  const spans = [[0, line.length - 1]];
  while (spans.length) {
    const [from, to] = spans.pop();
    const [[ax, ay], [bx, by]] = [line[from], line[to]];
    const length = Math.hypot(bx - ax, by - ay);
    let [worst, far] = [slack, 0];
    for (let i = from + 1; i < to; i++) {
      const [x, y] = line[i];
      const off = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
      if (off > worst) [worst, far] = [off, i];
    }
    if (far) {
      keep.add(far);
      spans.push([from, far], [far, to]);
    }
  }
  return line.filter((_, i) => keep.has(i));
}

/** In square degrees, for telling areas from the slivers that cutting them up leaves behind. */
const surface = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => {
  const [nextX, nextY] = ring[(i + 1) % ring.length];
  return sum + x * nextY - nextX * y;
}, 0) / 2);

/** Some points spread over an area, for telling how much of it another one covers. */
function spread(area) {
  const [west, south, east, north] = area.box;
  const points = [];
  for (let i = 0.5; i < 24; i++) {
    for (let j = 0.5; j < 24; j++) {
      const point = [west + ((east - west) * i) / 24, south + ((north - south) * j) / 24];
      if (isInside(area, ...point)) points.push(point);
    }
  }
  return points;
}

// Several areas under one name, for controllers who look after them all at once.
const GROUPS = new Set(['NAT', 'UKR', 'GUY', 'LTXX', 'EGVV', 'EDXX', 'XVCL', 'ADR', 'MMFR', 'FASA', 'ENOR', 'SCIZ*']);
// Real areas that others lie over by mistake, which are cut out of those. The first ones are also cut out of the later ones.
// Any others that lie within a bigger area are lower or military parts of it.
const REAL = ['CZWG', 'LUUU', 'LFEE', 'LFFF', 'HBBA', 'HRYR', 'HJJJ', 'AGGG', 'ANAU', 'SBAO', 'EGYP', 'CZQM', 'CZQX', 'CZYZ'];
const NAMES = { ESAA: 'Sweden', LSAS: 'Switzerland', LLLL: 'Tel Aviv', NZZO: 'Auckland', NTTT: 'Tahiti', SCIZ: 'Easter Island', LPPC: 'Lisboa', SPIM: 'Lima', MHCC: 'Central America', OMAE: 'Emirates' };

/** Like "Langen" for "Langen Radar (North) - Langen", or "Brisbane" for "Brisbane (Howe) 124.95". */
const placeName = (name) => name.split(' - ')[0].replace(/ (\(|\d|ACC\b|Radar\b|Control\b|Centre\b|Center\b|FIR\b|CTA\b|Radio\b).*$/i, '').trim();

const boxOf = (rings) => {
  const [xs, ys] = [0, 1].map((k) => rings.flat().map((p) => p[k]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

async function areas() {
  const [shapes, list] = await Promise.all([get(`${VATSIM}Boundaries.geojson`).then((r) => r.json()), get(`${VATSIM}VATSpy.dat`).then((r) => r.text())]);
  const names = new Map(Object.entries(NAMES));
  for (const line of list.slice(list.indexOf('[FIRs]'), list.indexOf('[UIRs]')).split(/\r?\n/)) {
    const [id, name, , boundary] = line.split('|');
    if (name && !names.has(boundary || id)) names.set(boundary || id, placeName(name));
  }
  const found = [];
  const sectors = {}; // Australia comes in small pieces, one for each radio channel
  for (const { properties: { id, oceanic, label_lon: lon, label_lat: lat }, geometry } of shapes.features) {
    const ocean = oceanic === '1';
    if (id.includes('-') || GROUPS.has(id) || GROUPS.has(ocean ? `${id}*` : id)) continue; // parts of areas have names like EDGG-N
    const name = names.get(id);
    const shapes = geometry.coordinates.map((shape) => shape.map((ring) => ring.map(([x, y]) => [round(x, 2), round(y, 2)])));
    const area = { id, name: ocean && !/ocean/i.test(name) ? `${name} Oceanic` : name, label: [round(lon, 2), round(lat, 2)], shapes };
    if (/^Y/.test(id)) (sectors[name] ??= []).push(shapes);
    // Some are listed again, together with a neighbour that they sometimes look after.
    else if (!found.some((other) => other.id === id && other.name === area.name)) found.push(area);
  }
  for (const [name, pieces] of Object.entries(sectors)) {
    found.push({ id: { Brisbane: 'YBBB', Melbourne: 'YMMM' }[name], name, label: { Brisbane: [144, -20], Melbourne: [127, -29] }[name], shapes: clipping.union(...pieces) });
  }
  const real = REAL.map((id) => found.find((area) => area.id === id));
  for (const area of [...real, ...found.filter((area) => !real.includes(area))]) {
    const over = real.includes(area) ? real.slice(0, real.indexOf(area)) : real;
    if (over.length) area.shapes = clipping.difference(area.shapes, ...over.map(({ shapes }) => shapes));
  }
  const sized = found.map((area) => {
    const rings = area.shapes.flat().map((ring) => simpler(ring.map(([x, y]) => [round(x, 2), round(y, 2)]), 0.015)).filter((ring) => surface(ring) > 0.05);
    const box = boxOf(rings);
    const points = spread({ rings, box });
    return { ...area, rings, box, points, size: points.length * (box[2] - box[0]) * (box[3] - box[1]) * Math.cos((((box[1] + box[3]) / 2) * Math.PI) / 180) };
  }).filter(({ rings }) => rings.length).sort((a, b) => a.size - b.size);
  const kept = [];
  for (const area of [...sized].reverse()) {
    const covered = area.points.filter((point) => kept.some((other) => isInside(other, ...point))).length;
    if (covered <= area.points.length / 2) kept.push(area);
    else console.log(`Left out ${area.id} ${area.name}, ${covered} of ${area.points.length} points covered`);
  }
  // The smallest come first, so that they win where areas still overlap.
  return kept.reverse().map(({ id, name, label, rings }) => [id, name, ...label, rings.map((ring) => ring.flat())]);
}

// ---- Radio beacons ----

const beacons = async () => (await table('navaids'))
  .filter((n) => n.latitude_deg && n.longitude_deg && Number(n.frequency_khz) > 0)
  .map((n) => [n.ident, n.name, n.type, Number(n.frequency_khz), round(n.latitude_deg, 4), round(n.longitude_deg, 4)])
  .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

// ---- Named points where ocean tracks begin and end ----

async function oceanPoints() {
  const query = new URLSearchParams({
    where: "TYPE_CODE <> 'OTHER'", geometry: '-66,38,-5,70', geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
    outFields: 'IDENT_TXT', outSR: '4326', orderByFields: 'IDENT_TXT', f: 'json',
  });
  const points = new Map();
  for (let offset = 0; ; offset += 2000) {
    const { features, exceededTransferLimit, error } = await (await get(`${FAA}?${query}&resultOffset=${offset}`)).json();
    if (error) throw new Error(`The FAA returned an error (${error.message}).`);
    for (const { attributes, geometry } of features) if (/^[A-Z]{5}$/.test(attributes.IDENT_TXT)) points.set(attributes.IDENT_TXT, [round(geometry.x, 3), round(geometry.y, 3)]);
    if (!exceededTransferLimit) break;
  }
  return [...points].map(([name, place]) => [name, ...place]).sort((a, b) => a[0].localeCompare(b[0]));
}

await Promise.all([['areas', areas], ['beacons', beacons], ['ocean-points', oceanPoints]].map(async ([file, make]) => save(file, await make())));
