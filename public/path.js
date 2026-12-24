// The path a flight has flown: drawn on the map, and turned into files that other programs open.
import { airportAt } from './airports.js';
import { band } from './flight.js';
import { distanceNm, greatCircle } from './geo.js';
import { unitsNow } from './units.js';

const UNSEEN = 5 * 60; // seconds without a report before a stretch of the path counts as a guess
const FAR = 20; // nautical miles. Planes that hardly moved leave nothing to guess

const CREDIT = 'Positions from adsb.lol (ODbL 1.0) and The OpenSky Network';
const escaped = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The path in pieces to draw, each at one height band. Stretches where nobody picked up the plane come back as
 * `unseen`, along the shortest way.
 */
export function pathParts(path) {
  const parts = [];
  path.forEach((to, i) => {
    const from = path[i - 1];
    if (!from) return;
    const unseen = to.time - from.time > UNSEEN && distanceNm(from, to) > FAR;
    const kind = unseen ? 'unseen' : band(to);
    if (parts.at(-1)?.kind !== kind) parts.push({ kind, coordinates: [[from.lon, from.lat]] });
    const line = parts.at(-1).coordinates;
    if (unseen) line.push(...greatCircle(from, to, 24).slice(1));
    else line.push([to.lon, to.lat]);
  });
  return parts;
}

/** Where and when a flight went, like "BLR to COK, landed 9:42". `clock` puts a time in seconds into words. */
export function tripText(path, airports, clock) {
  const from = airportAt(airports, path[0])?.iata;
  const to = airportAt(airports, path.at(-1))?.iata;
  const flying = path.filter((p) => !p.onGround);
  if (to) return `${from ? `${from} ` : ''}to ${to}, landed ${clock(flying.at(-1).time)}`;
  return from ? `from ${from}, left ${clock(flying[0].time)}` : `seen ${clock(flying[0].time)}`;
}

/** For Google Earth and other map programs. */
export function kmlOf(name, path) {
  let height = 0; // metres. Reports without one keep the last known.
  const points = path.map((p) => {
    height = p.onGround ? 0 : (p.altitude ?? height);
    return `${p.lon.toFixed(5)},${p.lat.toFixed(5)},${Math.max(0, Math.round(height))}`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
<name>${escaped(name)}</name>
<description>${CREDIT}. Heights are measured by air pressure.</description>
<Placemark>
<name>${escaped(name)}</name>
<Style><LineStyle><color>ff6b12b3</color><width>3</width></LineStyle><PolyStyle><color>406b12b3</color></PolyStyle></Style>
<LineString><extrude>1</extrude><altitudeMode>absolute</altitudeMode><coordinates>
${points.join('\n')}
</coordinates></LineString>
</Placemark>
</Document>
</kml>
`;
}

/** For spreadsheets, in the units the reader picked. */
export function csvOf(path) {
  const units = unitsNow();
  const number = (value, factor) => (value == null ? '' : Math.round(value * factor));
  const rows = path.map((p) => [
    new Date(p.time * 1000).toISOString().slice(0, 19).replace('T', ' '), p.lat.toFixed(5), p.lon.toFixed(5),
    p.onGround ? 0 : number(p.altitude, units.perMetre), number(p.speed, units.perMs), '',
  ]);
  if (rows.length) rows[0][5] = CREDIT;
  return [['Time (UTC)', 'Latitude', 'Longitude', `Height (${units.height})`, `Speed (${units.speed})`, 'Source'], ...rows].map((row) => `${row}\r\n`).join('');
}

/** Hands a file to the browser to save. */
export function download(name, type, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name.replace(/[^\w.-]+/g, '-');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
