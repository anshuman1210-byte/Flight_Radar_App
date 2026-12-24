// Turns the path a flight has flown into files that other programs open.
import { unitsNow } from './units.js';

const CREDIT = 'Positions from adsb.lol (ODbL 1.0) and The OpenSky Network';
const escaped = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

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
