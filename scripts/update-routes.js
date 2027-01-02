// Rebuilds public/routes/, which tells the usual flights between any two airports. Run it now and then.
// The list comes from Virtual Radar Server's standing data, which is in the public domain (CC0).
// Each file holds the airports that start with the same two letters:
//   { "EGLL": { "OMDB": "BAW105,107 UAE2,4|BAW104,106 UAE1,3" } }
// The part before the bar flies from the first airport to the second, and the part after it flies back.
// Also rebuilds public/flights/, with a file for each airline that tells the numbers it uses on a way: { "OMDB-EGLL": "1,3,5" }.
// And public/codes.js, which turns the two-letter codes on tickets into the three letters of callsigns, busiest first: { "BA": "BAW SHT" }.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const LIST = 'https://codeload.github.com/vradarserver/standing-data/tar.gz/refs/heads/main';
const folder = new URL('../public/routes/', import.meta.url);
const byAirline = new URL('../public/flights/', import.meta.url);

/** The files in a tar archive, as [name, text]. Each has a header of 512 bytes and is filled up to a multiple of that. */
function* filesIn(tar) {
  const text = (from, length) => tar.toString('utf8', from, from + length).replace(/\0.*/s, '');
  for (let at = 0; tar[at]; ) {
    const size = parseInt(text(at + 124, 12), 8);
    yield [text(at, 100), tar.toString('utf8', at + 512, at + 512 + size)];
    at += 512 + Math.ceil(size / 512) * 512;
  }
}

/** Writes each airline once: "BAW105 UAE1,3". */
function packed(callsigns) {
  const airlines = new Map();
  for (const callsign of [...callsigns].sort()) {
    const airline = callsign.slice(0, 3);
    if (!airlines.has(airline)) airlines.set(airline, []);
    airlines.get(airline).push(callsign.slice(3));
  }
  return [...airlines].map(([airline, numbers]) => airline + numbers.join(',')).join(' ');
}

const known = new Set(JSON.parse(await readFile(new URL('../public/airports.json', import.meta.url), 'utf8')).map(([, icao]) => icao));
const res = await fetch(LIST);
if (!res.ok) throw new Error(`GitHub returned an error (${res.status}).`);

const pairs = new Map(); // "EGLL OMDB" -> callsigns there and back
const airlines = new Map(); // "UAE" -> "OMDB-EGLL" -> numbers
const tickets = []; // ["EK", "UAE"]
for (const [name, text] of filesIn(gunzipSync(await res.arrayBuffer()))) {
  if (/\/airlines\/schema-01\/.*\.csv$/.test(name)) {
    for (const line of text.split(/\r?\n/)) {
      const [icao, iata] = line.split(',').slice(-4);
      if (/^[A-Z]{3}$/.test(icao) && /^[A-Z0-9]{2}$/.test(iata)) tickets.push([iata, icao]);
    }
  }
  if (!/\/routes\/schema-01\/.*\.csv$/.test(name)) continue;
  for (const line of text.split(/\r?\n/)) {
    const [callsign, , , , places = ''] = line.split(',');
    if (!/^[A-Z]{3}[A-Z0-9]{1,5}$/.test(callsign)) continue;
    const stops = places.split('-');
    if (stops.length > 1 && stops.every((stop, i) => known.has(stop) && stop !== stops[i - 1])) {
      const airline = callsign.slice(0, 3);
      if (!airlines.has(airline)) airlines.set(airline, new Map());
      const ways = airlines.get(airline);
      if (!ways.has(places)) ways.set(places, []);
      ways.get(places).push(callsign.slice(3));
    }
    for (let i = 1; i < stops.length; i++) {
      const [from, to] = [stops[i - 1], stops[i]];
      if (from === to || !known.has(from) || !known.has(to)) continue;
      const pair = [from, to].sort().join(' ');
      if (!pairs.has(pair)) pairs.set(pair, [new Set(), new Set()]);
      pairs.get(pair)[from < to ? 0 : 1].add(callsign);
    }
  }
}
if (pairs.size < 20_000) throw new Error(`Only ${pairs.size} pairs of airports found, so the files stay as they are.`);

const files = new Map();
for (const [pair, ways] of [...pairs].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const [first, second] = pair.split(' ');
  const name = first.slice(0, 2);
  if (!files.has(name)) files.set(name, {});
  (files.get(name)[first] ??= {})[second] = ways.map(packed).join('|');
}
await rm(folder, { recursive: true, force: true });
await mkdir(folder);
for (const [name, airports] of files) {
  // One line for each airport keeps later changes easy to read.
  const lines = Object.entries(airports).map(([airport, others]) => `${JSON.stringify(airport)}: ${JSON.stringify(others)}`);
  await writeFile(new URL(`${name}.json`, folder), `{\n${lines.join(',\n')}\n}\n`);
}

const flightsOf = (airline) => [...(airlines.get(airline)?.values() ?? [])].flat().length;
await rm(byAirline, { recursive: true, force: true });
await mkdir(byAirline);
airlines.delete('CON'); // Windows cannot store a file with this name, and the airline has two flights
for (const [airline, ways] of airlines) {
  const lines = [...ways].sort(([a], [b]) => (a < b ? -1 : 1)).map(([way, numbers]) => `${JSON.stringify(way)}: ${JSON.stringify(numbers.sort().join())}`);
  await writeFile(new URL(`${airline}.json`, byAirline), `{\n${lines.join(',\n')}\n}\n`);
}
// Airlines share their two letters with their branches, and with airlines that are gone.
const codes = new Map();
for (const [iata, icao] of tickets.sort(([, a], [, b]) => flightsOf(b) - flightsOf(a))) {
  if (flightsOf(icao) && !codes.get(iata)?.includes(icao)) codes.set(iata, [...(codes.get(iata) ?? []), icao]);
}
const rows = [...codes].sort(([a], [b]) => (a < b ? -1 : 1)).map(([iata, icaos]) => [iata, icaos.slice(0, 3).join(' ')]);
const about = '// The two letters that airlines have on tickets, and the three in their callsigns, busiest airline first. Made by scripts/update-routes.js.';
await writeFile(new URL('../public/codes.js', import.meta.url), `${about}\nexport const CODES = ${JSON.stringify(Object.fromEntries(rows), null, 1)};\n`);
console.log(`Saved the flights of ${airlines.size} airlines, with ${codes.size} codes for tickets.`);
console.log(`Saved ${pairs.size} pairs of airports in ${files.size} files.`);
