// Rebuilds public/airports.json and public/runways.json from OurAirports, which is in the public domain. Run it now and then.
// Time zones come from a small lookup table (CC0), checked against the official list of zones for each country.
import { writeFile } from 'node:fs/promises';
import lookUpZone from '@photostructure/tz-lookup';
import { bearing, distanceNm } from '../public/geo.js';

/** Splits one CSV line, where fields may be quoted and hold commas. */
const fields = (line) =>
  [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(([, v]) => (v.startsWith('"') ? v.slice(1, -1).replaceAll('""', '"') : v));

async function table(file) {
  const res = await fetch(`https://davidmegginson.github.io/ourairports-data/${file}.csv`);
  if (!res.ok) throw new Error(`OurAirports returned an error (${res.status}).`);
  const [head, ...lines] = (await res.text()).trim().split(/\r?\n/);
  const names = fields(head).filter(Boolean);
  return lines.map((line) => {
    const values = fields(line);
    return Object.fromEntries(names.map((name, i) => [name, values[i]]));
  });
}

const save = (file, text) => writeFile(new URL(`../public/${file}.json`, import.meta.url), text);
const round = (v, digits) => Number(Number(v).toFixed(digits));

/** The official time zones of each country, each with where the city it is named after lies. */
async function zonesByCountry() {
  const res = await fetch('https://data.iana.org/time-zones/tzdb/zone.tab');
  if (!res.ok) throw new Error(`The time zone list returned an error (${res.status}).`);
  const degrees = (text, digits) => Number(`${text[0]}1`) * (Number(text.slice(1, 1 + digits)) + Number(text.slice(1 + digits, 3 + digits)) / 60);
  const countries = {};
  for (const line of (await res.text()).split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [country, place, name] = line.split('\t');
    const [, lat, lon] = /^([+-]\d+)([+-]\d+)$/.exec(place);
    (countries[country] ??= []).push({ name, lat: degrees(lat, 2), lon: degrees(lon, 3) });
  }
  return countries;
}

// The lookup is a few kilometres out near borders between zones. These are the airports that it gets wrong.
const BORDER_ZONES = {
  KCVN: 'America/Denver', KXWA: 'America/Chicago', CYAQ: 'America/Winnipeg', CYBX: 'America/Blanc-Sablon', CYVB: 'America/Toronto',
  UESS: 'Asia/Srednekolymsk', UHNN: 'Asia/Vladivostok', UWLW: 'Europe/Ulyanovsk',
};

function zoneOf(airport, icao) {
  const { iso_country: country, latitude_deg: lat, longitude_deg: lon } = airport;
  if (country === 'CN') return 'Asia/Shanghai'; // all of China flies on Beijing time
  const found = BORDER_ZONES[icao] ?? lookUpZone(Number(lat), Number(lon));
  const own = zones[country];
  if (!own || own.some(({ name }) => name === found)) return found;
  // Just across a border: take the nearest zone of the airport's own country.
  return own.reduce((best, zone) => (distanceNm(zone, { lat, lon }) < distanceNm(best, { lat, lon }) ? zone : best)).name;
}

const [allAirports, allRunways, zones] = await Promise.all([table('airports'), table('runways'), zonesByCountry()]);

const codes = new Map(); // OurAirports' own code -> the one used here
const airports = allAirports
  // Airports with airline flights, and codes that people and weather reports use.
  .filter((a) => a.scheduled_service === 'yes' && a.iata_code && /^[A-Z][A-Z0-9]{3}$/.test(a.icao_code || a.ident))
  .filter((a) => a.type === 'large_airport' || a.type === 'medium_airport')
  .map((a) => {
    const icao = a.icao_code || a.ident;
    codes.set(a.ident, icao);
    return [
      a.iata_code, icao, a.name, a.municipality, a.iso_country,
      round(a.latitude_deg, 4), round(a.longitude_deg, 4), round(a.elevation_ft || 0, 0), a.type === 'large_airport' ? 1 : 0, zoneOf(a, icao),
    ];
  })
  .sort((a, b) => b[8] - a[8] || a[0].localeCompare(b[0]));

/** Which way the first end of a runway points, in degrees from true north. */
function headingOf(r) {
  const painted = (parseInt(r.le_ident, 10) * 10) % 360; // its compass heading, so only close to true north
  const ends = ['le', 'he'].map((end) => ({ lat: r[`${end}_latitude_deg`], lon: r[`${end}_longitude_deg`] }));
  const measured = r.le_heading_degT ? Number(r.le_heading_degT) : ends.every((end) => end.lat && end.lon) ? bearing(...ends) : painted;
  // A compass is up to about 50 degrees out near the poles. Anything more is a mistake in the list.
  const off = Math.abs(((measured - painted + 540) % 360) - 180);
  return Math.round(off > 60 ? painted : measured) % 360;
}

const runways = {};
for (const r of allRunways) {
  const icao = codes.get(r.airport_ident);
  if (!icao || r.closed === '1' || !/^\d/.test(r.le_ident) || !/^\d/.test(r.he_ident)) continue; // skips helicopter pads
  // Where both ends are, for telling which runway a plane is using. Good to about 10 metres.
  const ends = ['le_latitude_deg', 'le_longitude_deg', 'he_latitude_deg', 'he_longitude_deg'].map((key) => r[key] && round(r[key], 4));
  (runways[icao] ??= []).push([r.le_ident, r.he_ident, Number(r.length_ft) || 0, headingOf(r), ...(ends.every(Boolean) ? ends : [])]);
}
for (const list of Object.values(runways)) list.sort((a, b) => b[2] - a[2]);

await save('airports', `[\n${airports.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`);
await save('runways', `{\n${Object.keys(runways).sort().map((icao) => `"${icao}":${JSON.stringify(runways[icao])}`).join(',\n')}\n}\n`);
console.log(`Saved ${airports.length} airports, ${Object.keys(runways).length} of them with runways.`);
