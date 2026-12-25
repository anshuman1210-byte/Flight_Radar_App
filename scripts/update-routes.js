// Rebuilds public/routes/, which tells the usual flights between any two airports. Run it now and then.
// The list comes from Virtual Radar Server's standing data, which is in the public domain (CC0).
// Each file holds the airports that start with the same two letters:
//   { "EGLL": { "OMDB": "BAW105,107 UAE2,4|BAW104,106 UAE1,3" } }
// The part before the bar flies from the first airport to the second, and the part after it flies back.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const LIST = 'https://codeload.github.com/vradarserver/standing-data/tar.gz/refs/heads/main';
const folder = new URL('../public/routes/', import.meta.url);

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
for (const [name, text] of filesIn(gunzipSync(await res.arrayBuffer()))) {
  if (!/\/routes\/schema-01\/.*\.csv$/.test(name)) continue;
  for (const line of text.split(/\r?\n/)) {
    const [callsign, , , , places = ''] = line.split(',');
    if (!/^[A-Z]{3}[A-Z0-9]{1,5}$/.test(callsign)) continue;
    const stops = places.split('-');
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
console.log(`Saved ${pairs.size} pairs of airports in ${files.size} files.`);
