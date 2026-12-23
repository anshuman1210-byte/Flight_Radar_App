// Rebuilds public/airports.json from OurAirports, which is in the public domain. Run it now and then.
import { writeFile } from 'node:fs/promises';

const res = await fetch('https://davidmegginson.github.io/ourairports-data/airports.csv');
if (!res.ok) throw new Error(`OurAirports returned an error (${res.status}).`);

/** Splits one CSV line, where fields may be quoted and hold commas. */
const fields = (line) =>
  [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(([, v]) => (v.startsWith('"') ? v.slice(1, -1).replaceAll('""', '"') : v));

const [head, ...lines] = (await res.text()).trim().split(/\r?\n/);
const names = fields(head).filter(Boolean);
const round = (v, digits) => Number(Number(v).toFixed(digits));

const airports = lines
  .map((line) => {
    const values = fields(line);
    return Object.fromEntries(names.map((name, i) => [name, values[i]]));
  })
  // Airports with airline flights, and codes that people and weather reports use.
  .filter((a) => a.scheduled_service === 'yes' && a.iata_code && /^[A-Z][A-Z0-9]{3}$/.test(a.icao_code || a.ident))
  .filter((a) => a.type === 'large_airport' || a.type === 'medium_airport')
  .map((a) => [
    a.iata_code, a.icao_code || a.ident, a.name, a.municipality, a.iso_country,
    round(a.latitude_deg, 4), round(a.longitude_deg, 4), round(a.elevation_ft || 0, 0), a.type === 'large_airport' ? 1 : 0,
  ])
  .sort((a, b) => b[8] - a[8] || a[0].localeCompare(b[0]));

await writeFile(new URL('../public/airports.json', import.meta.url), `[\n${airports.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`);
console.log(`Saved ${airports.length} airports.`);
