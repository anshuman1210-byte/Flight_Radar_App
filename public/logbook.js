// The reader's own flights, kept on this device only, with a file to move them to another one.
import { distanceNm } from './geo.js';

const KEY = 'flown';
const MOST = 2000;
const AROUND = 21_600; // nautical miles around the Earth
const CRUISE = 450; // knots, for a guess at the hours
const EXTRA = 30; // minutes for take-off, climb and landing

const isDay = (day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day);
const isFlown = (f) => Boolean(f && isDay(f.day) && [f.from, f.to].every((code) => /^[A-Z0-9]{3,4}$/.test(code)) && f.from !== f.to && /^[A-Z0-9]{0,8}$/.test(f.flight ?? ''));
const idOf = ({ day, from, to, flight }) => [day, from, to, flight ?? ''].join(' ');
const tidy = ({ day, from, to, flight }) => ({ day, from, to, ...(flight && { flight }) });

export function readFlown(storage) {
  try {
    const list = JSON.parse(storage.getItem(KEY));
    return Array.isArray(list) ? list.filter(isFlown) : [];
  } catch {
    return [];
  }
}

function keep(storage, list) {
  const sorted = [...new Map(list.map((flight) => [idOf(flight), flight])).values()].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  try {
    storage.setItem(KEY, JSON.stringify(sorted.slice(0, MOST)));
  } catch {} // private windows may not allow saving
  return readFlown(storage);
}

/** Adds flights as { day: '2026-03-12', from: 'VOMM', to: 'OMDB', flight: 'EK543' }. Returns the whole list, newest first. */
export const addFlown = (storage, ...flights) => keep(storage, [...flights.filter(isFlown).map(tidy), ...readFlown(storage)]);
export const removeFlown = (storage, flight) => keep(storage, readFlown(storage).filter((other) => idOf(other) !== idOf(flight)));

export const flightCode = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

/** The flights with their airports and length. Ones from airports that are not in the list are left out. */
export function flownLegs(flights, airports) {
  const known = new Map(airports.map((airport) => [airport.icao, airport]));
  return flights.map((flight) => ({ flight, from: known.get(flight.from), to: known.get(flight.to) }))
    .filter(({ from, to }) => from && to)
    .map((leg) => ({ ...leg, miles: distanceNm(leg.from, leg.to) }));
}

/** Each way between two airports once, whatever the direction, as [one, other]. */
export const flownWays = (legs) => [...new Map(legs.map(({ from, to }) => [[from.icao, to.icao].sort().join(), [from, to]])).values()];

export function totals(legs) {
  const places = legs.flatMap(({ from, to }) => [from, to]);
  const miles = legs.reduce((sum, leg) => sum + leg.miles, 0);
  return {
    miles,
    minutes: Math.round((miles / CRUISE) * 60) + EXTRA * legs.length,
    airports: new Set(places.map(({ icao }) => icao)).size,
    countries: new Set(places.map(({ country }) => country)).size,
    around: miles / AROUND,
  };
}

const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Like "3 flights, 9,120 nm, about 22 h in the air. 4 airports in 3 countries. That is 0.4 times around the Earth." */
export function totalsText(legs, distanceText) {
  const { miles, minutes, airports, countries, around } = totals(legs);
  const far = around < 0.1 ? '' : ` That is ${around.toFixed(1)} times around the Earth.`;
  return `${count(legs.length, 'flight')}, ${distanceText(miles)}, about ${count(Math.max(1, Math.round(minutes / 60)), 'hour')} in the air. ${count(airports, 'airport')} in ${count(countries, 'country', 'countries')}.${far}`;
}

/** What a picture of all the flights says about them. */
export function flownTexts(legs, distanceText) {
  const { miles, minutes, airports, countries, around } = totals(legs);
  const longest = legs.reduce((far, leg) => (leg.miles > far.miles ? leg : far));
  const years = legs.map(({ flight }) => flight.day.slice(0, 4)).sort();
  return {
    title: 'My flights',
    lines: [years[0] === years.at(-1) ? years[0] : `${years[0]} to ${years.at(-1)}`, around < 0.1 ? '' : `${around.toFixed(1)} times around the Earth`].filter(Boolean),
    facts: [
      ['Flights', legs.length.toLocaleString('en-US')], ['Distance', distanceText(miles)], ['In the air', count(Math.max(1, Math.round(minutes / 60)), 'hour')],
      ['Airports', airports.toLocaleString('en-US')], ['Countries', countries.toLocaleString('en-US')], ['Longest', `${longest.from.iata} to ${longest.to.iata}`],
    ],
  };
}

/** What to say when a name fits no airport, or several. */
export function whichText(name, found) {
  if (!found.length) return `No airport found for "${name.trim()}".`;
  const codes = [...found].sort((a, b) => Boolean(b.large) - Boolean(a.large)).map(({ iata }) => iata);
  return `${name.trim()} has several airports. Enter one of these codes: ${codes.slice(0, 6).join(', ')}.`;
}

/** A file of the flights that also opens in a spreadsheet. */
export const flownFile = (flights) => ['Date,From,To,Flight', ...flights.map(({ day, from, to, flight }) => [day, from, to, flight ?? ''].join())].map((row) => `${row}\r\n`).join('');

/** The flights in such a file, with airports given by either of their codes. `skipped` counts rows that make no sense. */
export function flownFrom(text, airports) {
  const known = new Map(airports.flatMap((airport) => [[airport.iata, airport.icao], [airport.icao, airport.icao]]));
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((row) => row.split(/[,;\t]/).map((cell) => cell.replace(/^"|"$/g, '').trim())).filter((row) => row.some(Boolean));
  if (rows[0]?.[0].toLowerCase() === 'date') rows.shift();
  const flights = rows.map(([day = '', from = '', to = '', flight = '']) => ({ day, from: known.get(from.toUpperCase()), to: known.get(to.toUpperCase()), flight: flightCode(flight) })).filter(isFlown);
  return { flights, skipped: rows.length - flights.length };
}
