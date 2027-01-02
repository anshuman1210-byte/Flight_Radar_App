// Rebuilds public/numbers.js: the flight numbers of callsigns that do not tell them, like WF520 for WIF1BN. Run it when a
// new season of flights begins, as airlines then hand out new callsigns.
// Nobody publishes such a list, so this compares two things by route and time of day: when each callsign flew last week, and
// when each flight number is planned at the airports of Norway and at Ben Gurion, which share their plans as open data.
// Tried on 493 callsigns that do tell their number, it was right for 99 %.
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { momentAt } from '../public/clock.js';
import { CODES } from '../public/codes.js';
import { FLIES_FOR, tellsNumber } from '../public/flightnumbers.js';
import { flightsIn } from '../public/myplane.js';
import { filesIn } from './tar.js';

const FLOWN = 'https://codeload.github.com/GumDropSoftware/overhead-routes/tar.gz/refs/heads/week';
const NORWAY = (airport) => `https://asrv.avinor.no/XmlFeed/v1.0?TimeFrom=36&TimeTo=336&airport=${airport}`;
const NORWEGIAN = 'OSL BGO SVG TRD TOS BOO EVE KRS AES MOL HAU ALF KKN LYR BDU KSU FRO HAA ANX BNN BVG BJF FDE HFT HVG HOV LKL LKN MEH MJF MQN OSY RET RRS RVK SDN SKN SOG SOJ SSJ SVJ VAW VDS TRF VRY SRP'.split(' ');
const ISRAEL = 'https://data.gov.il/api/3/action/datastore_search?resource_id=e83f763b-b7d7-479e-b172-ae981ddc6de5&limit=5000';
/** Looked up by hand. */
const BY_HAND = { ETD7MF: ['EY21', 'OMAA-CYYZ'] };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const TAXI = { off: 14, on: -8 }; // minutes that planes usually take off after the planned time, and land before it

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const airports = JSON.parse(await readFile(new URL('../public/airports.json', import.meta.url), 'utf8'));
const icaoOf = new Map(airports.map(([iata, icao]) => [iata, icao]));

/** Flights that were flown, as { call, from, to, off, on }. */
async function flown() {
  const rows = [...filesIn(gunzipSync(await get(FLOWN)))].filter(([name]) => name.endsWith('.csv')).flatMap(([, text]) => text.trim().split('\n').slice(1));
  return rows.map((row) => row.split(',')).filter(([, , , to, , on]) => to && on)
    .map(([, call, from, to, off, on]) => ({ call, from, to, off: off * 1000, on: on * 1000 }));
}

/** Flights that are planned, as { name, from, to } with `off` or `on`, whichever the airport told. */
function planned(here, there, leaves, name, time) {
  return here && there ? [{ name, from: leaves ? here : there, to: leaves ? there : here, [leaves ? 'off' : 'on']: time }] : [];
}

/** Some airports write EZY1234 for U21234. */
function ticketName(airline, number) {
  const two = airline.length === 2 ? airline : Object.keys(CODES).find((code) => CODES[code].split(' ').includes(airline));
  return two && /^\d+$/.test(number) ? two + Number(number) : null;
}

async function inNorway() {
  const flights = [];
  const waiting = [...NORWEGIAN];
  const next = async () => {
    for (let airport = waiting.shift(); airport; airport = waiting.shift()) {
      const xml = (await get(NORWAY(airport))).toString('latin1');
      for (const [flight] of xml.matchAll(/<flight uniqueID.*?<\/flight>/gs)) {
        const tell = (tag) => new RegExp(`<${tag}>(.*?)<`).exec(flight)?.[1] ?? '';
        const name = ticketName(tell('airline'), tell('flight_id').slice(tell('airline').length));
        if (!name || flight.includes('<status code="C"')) continue; // cancelled
        flights.push(...planned(icaoOf.get(airport), icaoOf.get(tell('airport')), tell('arr_dep') === 'D', name, Date.parse(tell('schedule_time'))));
      }
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  return flights;
}

async function inIsrael() {
  const { records } = JSON.parse(await get(ISRAEL)).result;
  return records.filter((flight) => flight.CHRMINE !== 'CANCELED').flatMap((flight) => {
    const [day, time] = flight.CHSTOL.split('T');
    const name = ticketName(flight.CHOPER, flight.CHFLTN);
    return name ? planned('LLBG', icaoOf.get(flight.CHLOC1), flight.CHAORD === 'D', name, momentAt('Asia/Jerusalem', day, time.slice(0, 5))) : [];
  });
}

/** Minutes between a flight and a plan, whatever the days. Other days of the week count as a little further off. */
function apart(flight, plan) {
  const end = plan.off ? 'off' : 'on';
  const late = flight[end] - plan[end] - TAXI[end] * MINUTE;
  const off = ((late % DAY) + 1.5 * DAY) % DAY - DAY / 2;
  const sameDay = new Date(flight[end] - off).getUTCDay() === new Date(plan[end] + TAXI[end] * MINUTE).getUTCDay();
  return Math.abs(off) / MINUTE + (sameDay ? 0 : 15);
}

/** The letters that an airline's flights can have on tickets. */
const lettersOf = (airline) => [FLIES_FOR[airline], ...Object.keys(CODES).filter((two) => CODES[two].split(' ').includes(airline))];
/** Airlines of one group that also fly under each other's letters. */
const GROUPS = [['W4', 'W6', 'W9'], ['DY', 'D8'], ['FR', 'RK'], ['U2', 'EC', 'DS']];

function pairs(flights, plans) {
  const byWay = Map.groupBy(plans, ({ from, to }) => `${from} ${to}`);
  const letters = new Map();
  const votes = new Map(); // callsign -> flight number -> how well each of its flights fitted
  for (const flight of flights) {
    const airline = flight.call.slice(0, 3);
    if (!letters.has(airline)) letters.set(airline, new Set(lettersOf(airline).flatMap((two) => GROUPS.find((group) => group.includes(two)) ?? [two])));
    const near = (byWay.get(`${flight.from} ${flight.to}`) ?? []).filter(({ name }) => letters.get(airline).has(name.slice(0, 2)))
      .map((plan) => ({ name: plan.name, minutes: apart(flight, plan) })).filter(({ minutes }) => minutes < 50).sort((a, b) => a.minutes - b.minutes);
    if (!near.length) continue;
    const [best] = near;
    const second = near.find(({ name }) => name !== best.name);
    if (!votes.has(flight.call)) votes.set(flight.call, new Map());
    const mine = votes.get(flight.call);
    mine.set(best.name, [...(mine.get(best.name) ?? []), { ...best, clear: !second || second.minutes - best.minutes > 20 }]);
  }
  const sure = [...votes].flatMap(([call, names]) => {
    const all = [...names.values()].flat().length;
    const [name, fits] = [...names].sort(([, a], [, b]) => b.length - a.length)[0];
    const middle = fits.reduce((sum, { minutes }) => sum + minutes, 0) / fits.length;
    return fits.length > 1 && fits.length >= 0.6 * all && middle <= 30 && fits.filter(({ clear }) => clear).length >= fits.length / 2 ? [[call, name]] : [];
  });
  const often = Map.groupBy(sure, ([, name]) => name);
  return sure.filter(([, name]) => often.get(name).length === 1); // two callsigns for one flight would be a guess
}

/** The airports that a callsign called at, like "ENGM-ENVA-ENBO", from flights that each have one leg of it. */
function wayOf(flown) {
  const legs = [...Map.groupBy(flown, ({ from, to }) => `${from}-${to}`)].sort(([, a], [, b]) => b.length - a.length)
    .filter(([, times], _, [[, most]]) => times.length * 2 >= most.length).map(([way]) => way.split('-'));
  const way = legs.find(([from]) => !legs.some(([, to]) => to === from)) ?? legs[0];
  for (let next = way; next; ) {
    next = legs.find(([from, to]) => from === way.at(-1) && !way.includes(to));
    if (next) way.push(next[1]);
  }
  return way.join('-');
}

/** The airports of those callsigns that public/flights/ does not have, or not as they are flown now. */
async function newWays(known, flights) {
  const byCall = Map.groupBy(flights, ({ call }) => call);
  const ways = {};
  const lists = new Map();
  for (const call of Object.keys(known).sort()) {
    const airline = call.slice(0, 3);
    if (!lists.has(airline)) lists.set(airline, flightsIn(JSON.parse(await readFile(new URL(`../public/flights/${airline}.json`, import.meta.url), 'utf8').catch(() => '{}'))));
    const way = BY_HAND[call]?.[1] ?? wayOf(byCall.get(call));
    if (!lists.get(airline).get(call.slice(3))?.join('-').includes(way)) ways[call] = way;
  }
  return ways;
}

/** Airlines change their flights on the last Sundays of March and October. */
function seasonEnd(now) {
  const lastSunday = (year, month) => {
    const day = new Date(Date.UTC(year, month + 1, 0));
    day.setUTCDate(day.getUTCDate() - day.getUTCDay());
    return day;
  };
  const year = now.getUTCFullYear();
  return [lastSunday(year, 2), lastSunday(year, 9), lastSunday(year + 1, 2)].find((day) => day > now).toISOString().slice(0, 10);
}

const [flights, ...plans] = await Promise.all([flown(), inNorway(), inIsrael()]);
const found = pairs(flights, plans.flat());
const told = found.filter(([call]) => tellsNumber(call));
const right = told.filter(([call, name]) => Number(call.slice(3)) === Number(name.slice(2)));
console.log(`Right for ${right.length} of ${told.length} callsigns that tell their number.`);
if (right.length < 0.97 * told.length || told.length < 100) throw new Error('That is too few to trust the others. Nothing was saved.');
const known = Object.fromEntries([...found.filter(([call]) => !tellsNumber(call)), ...Object.entries(BY_HAND).map(([call, [name]]) => [call, name])].sort(([a], [b]) => (a < b ? -1 : 1)));
const written = (list) => JSON.stringify(list, null, 1).replaceAll('"', "'");
await writeFile(new URL('../public/numbers.js', import.meta.url), `// Flight numbers of callsigns that do not tell them. Made by scripts/update-numbers.js on ${new Date().toISOString().slice(0, 10)}.
// This list is available under the Open Database License, opendatacommons.org/licenses/odbl/1-0. It contains information from
// adsb.lol, by way of github.com/GumDropSoftware/overhead-routes, and flight data from Avinor (avinor.no) and from
// Ben Gurion airport (data.gov.il).

/** Airlines hand out new callsigns for the next season, so from this day on the list counts no more. */
export const SEASON_END = '${seasonEnd(new Date())}';

export const NUMBERS = ${written(known)};

/** The airports of those that are not in public/flights/, or go elsewhere now. */
export const WAYS = ${written(await newWays(known, flights))};
`);
console.log(`Saved ${Object.keys(known).length} flight numbers.`);
