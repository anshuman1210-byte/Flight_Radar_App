// Pure flight maths and formatting, shared by the page and the tests.
import { AIRLINES, airlineCodes } from './airlines.js';
import { airlinesOf, flightName, flightNumber } from './flightnumbers.js';
import { TYPES, typeCodes } from './types.js';
import { feetText, heightText, pace, rateText, unitsNow } from './units.js';

const RAD = Math.PI / 180;
const METRES_PER_DEGREE = 111_320;
const MAX_COAST = 60; // seconds to keep moving a plane without a new position

/** Where a plane should be at `time` (seconds), going by its last reported speed and heading. */
export function project(a, time) {
  const age = Math.min(MAX_COAST, Math.max(0, time - (a.positionTime ?? time)));
  if (a.onGround || a.speed == null || a.track == null) return [a.lon, a.lat];
  const distance = (a.speed * age) / METRES_PER_DEGREE;
  const lat = a.lat + distance * Math.cos(a.track * RAD);
  const lon = a.lon + (distance * Math.sin(a.track * RAD)) / Math.max(0.01, Math.cos(a.lat * RAD));
  return [((lon + 540) % 360) - 180, Math.min(90, Math.max(-90, lat))];
}

export const feet = (m) => m * 3.28084;
export const knots = (ms) => ms * 1.94384;

export const BANDS = [
  { id: 'ground', label: () => 'On the ground', color: '#77808a' },
  { id: 'low', label: () => `Below ${feetText(10_000)}`, color: '#2f97b5', below: 10_000 },
  { id: 'mid', label: () => `${feetText(10_000).split(' ')[0]} to ${feetText(25_000)}`, color: '#1f64a8', below: 25_000 },
  { id: 'high', label: () => `Above ${feetText(25_000)}`, color: '#1b2f6b', below: Infinity },
];

export function band(a) {
  if (a.onGround) return 'ground';
  if (a.altitude == null) return 'low';
  return BANDS.find((b) => feet(a.altitude) < b.below).id;
}

// Altitudes assume standard air pressure, so close to the ground they can come out below zero.
export const altitudeText = (a) =>
  a.onGround ? 'Ground' : a.altitude == null ? 'Unknown' : heightText(Math.max(0, a.altitude));

const CLIMBING_OUT = 250; // knots; planes this slow and far from landing are about to speed up

/**
 * What to add to the time that the distance takes at the speed now: before landing, planes slow down and turn on to the
 * runway, and long flights go round weather and closed airspace. Without this, 95 % of the times were too early,
 * by 14 minutes in the middle, at 1,241 moments of recorded flights. With it, half are too early and half too late.
 */
const detour = (miles, speed) => (12 * (1 - Math.exp(-miles / 40)) + miles / 200) * Math.min(1, speed / 300);

/** Minutes left to fly, or null while the speed says nothing about the rest of the flight. */
export function minutesLeft(miles, speed) {
  const now = speed == null ? 0 : knots(speed);
  return now > CLIMBING_OUT || (now > 0 && miles < 100) ? Math.round((miles / now) * 60 + detour(miles, now)) : null;
}
export const speedText = (a) => (a.speed == null ? 'Unknown' : pace(a.speed));
export const headingText = (a) =>
  a.track == null ? 'Unknown' : `${String(Math.round(a.track) % 360).padStart(3, '0')}°`;

export function climbText(a) {
  if (a.onGround) return 'None';
  if (a.climb == null) return 'Unknown';
  return rateText(a.climb) ?? 'Level';
}

/** What the instruments say, for planes that send it. */
export function instrumentsText({ instruments, onGround }) {
  if (!instruments || onGround) return '';
  const { set, mach, airspeed } = instruments;
  return [
    set > 0 && `Pilots have set ${heightText(set, unitsNow().height === 'ft' ? 100 : 50)}`,
    airspeed != null && `airspeed ${pace(airspeed)}`,
    mach >= 0.4 && `Mach ${mach.toFixed(2)}`,
  ].filter(Boolean).join(', ').replace(/^a/, 'A');
}

/** What to call a plane: by its flight number if its callsign tells it, like LH573, or else by the callsign or registration. */
export const nameOf = (plane) => flightName(plane.callsign) || plane.registration || plane.id.toUpperCase();

const airlineOf = (plane) => {
  const code = /^([A-Z]{3})\d/.exec(plane.callsign)?.[1] ?? '';
  return Object.hasOwn(AIRLINES, code) ? AIRLINES[code] : null;
};

/** What a plane is, in one line, like "Air France, Boeing 777-200". */
export const whatText = (plane) =>
  isVehicle(plane) ? 'Airport vehicle' : [airlineOf(plane), TYPES[plane.type] ?? plane.type ?? categoryText(plane)].filter(Boolean).join(', ') || 'Aircraft type unknown';

/** What it does now, in one line, like "12,000 ft, up 1,800 ft/min, 320 kt". */
export function doesText(plane) {
  const rate = plane.onGround || plane.climb == null ? null : rateText(plane.climb);
  return [
    plane.onGround ? 'On the ground' : plane.altitude != null && altitudeText(plane),
    rate && rate[0].toLowerCase() + rate.slice(1),
    plane.speed != null && !(plane.onGround && plane.speed < 1) && speedText(plane),
  ].filter(Boolean).join(', ');
}

/** What can be written next to each plane on the map. */
export const LABELS = {
  flight: { name: 'Flight number', text: nameOf },
  type: { name: 'Flight number and type', text: (a) => [nameOf(a), a.type].filter(Boolean).join('\n') },
  callsign: { name: 'Callsign', text: (a) => a.callsign || nameOf(a) },
  registration: { name: 'Registration', text: (a) => a.registration || nameOf(a) },
  numbers: {
    name: 'Height and speed',
    text: (a) => [nameOf(a), !a.onGround && a.altitude != null && altitudeText(a), a.speed != null && speedText(a)].filter(Boolean).join('\n'),
  },
  none: { name: 'Nothing', text: () => '' },
};

const CATEGORIES = {
  2: 'Light aircraft', 3: 'Small aircraft', 4: 'Large aircraft', 5: 'Large aircraft',
  6: 'Heavy aircraft', 7: 'High performance', 8: 'Helicopter', 9: 'Glider', 10: 'Balloon or airship',
  11: 'Parachutist', 12: 'Ultralight', 14: 'Drone', 15: 'Space vehicle',
  16: 'Emergency vehicle', 17: 'Service vehicle', 18: 'Obstacle', 19: 'Obstacle', 20: 'Obstacle',
};
export const categoryText = (a) => CATEGORIES[a.category] ?? null;

export function shape(a) {
  if (a.category === 8) return 'rotor';
  return [2, 9, 12].includes(a.category) ? 'light' : 'jet';
}

export const emergencyText = (a) =>
  ({ 7500: 'Hijack code (7500)', 7600: 'Radio failure code (7600)', 7700: 'Emergency code (7700)' })[a.squawk] ?? null;

/** Fire engines, tugs and control towers send positions too. */
export const isVehicle = (a) => a.category >= 16 || ['GND', 'TWR'].includes(a.type);

/** The commonest airlines and aircraft types as [code, how many], and the planes that are highest and fastest. */
export function summaryOf(planes, length = 3) {
  const airlines = new Map();
  const types = new Map();
  const best = { altitude: null, speed: null };
  const count = (tally, code) => tally.set(code, (tally.get(code) ?? 0) + 1);
  for (const plane of planes) {
    if (isVehicle(plane)) continue;
    if (airlineOf(plane)) count(airlines, plane.callsign.slice(0, 3));
    if (plane.type) count(types, plane.type);
    if (plane.onGround) continue;
    for (const key of Object.keys(best)) if (plane[key] != null && !(best[key]?.[key] >= plane[key])) best[key] = plane;
  }
  const top = (tally) => [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, length);
  return { airlines: top(airlines), types: top(types), highest: best.altitude, fastest: best.speed };
}

/** Planes worth pointing out: those sending an emergency code first, then saved flights. */
export function alertsFor(planes, savedCallsigns) {
  const urgent = [];
  const saved = [];
  for (const plane of planes) {
    const text = emergencyText(plane);
    if (text) urgent.push({ plane, text, urgent: true });
    else if (savedCallsigns.has(plane.callsign)) saved.push({ plane, text: plane.onGround ? 'Saved, on the ground' : 'Saved, flying now', urgent: false });
  }
  return [...urgent, ...saved];
}

/** Best matches first: flight numbers that start with the query, then callsigns that do, then any that contain it. */
export function searchAircraft(list, query) {
  const q = query.replace(/\s+/g, '').toUpperCase();
  if (!q) return [];
  const number = flightNumber(q) ?? q; // tickets may say LH0573
  const rank = (a) => {
    const c = a.callsign.toUpperCase();
    const name = flightName(c);
    if (name.startsWith(number) || a.id.toUpperCase() === q || a.registration?.replace('-', '') === q.replace('-', '')) return 0;
    return c.startsWith(q) ? 1 : name.includes(q) || c.includes(q) ? 2 : 3;
  };
  return list
    .map((a) => [rank(a), a])
    .filter(([r]) => r < 3)
    .sort((x, y) => x[0] - y[0] || nameOf(x[1]).localeCompare(nameOf(y[1])))
    .map(([, a]) => a);
}

const within = (value, from, to) =>
  (from == null && to == null) || (value != null && value >= (from ?? -Infinity) && value <= (to ?? Infinity));

const startsType = (word) => Object.keys(TYPES).some((type) => type.startsWith(word));
/** "A3" and "B7" are airlines too, but in a filter they mean planes of Airbus and Boeing. */
const meansType = (word) => startsType(word) && /\d/.test(word);

/** What callsigns, types or registrations can start with to fit a word, which may be a code or a name. */
function startsFor(word) {
  if (word.length < 3) return [word, ...(meansType(word) ? [] : airlinesOf(word))];
  // "A320" is a code of its own, so it leaves out the A320neo. "A380" is only a name.
  const types = !Object.hasOwn(TYPES, word) && (word.length > 3 || /\d/.test(word));
  return [word, ...airlineCodes(word), ...(types ? typeCodes(word) : [])];
}

/**
 * A test for which planes to show. `text` takes airlines, flights, aircraft types and registrations, separated
 * by commas. Altitudes are in feet and speeds in knots. Returns null when nothing is filtered.
 */
export function filterFrom({ text = '', kind = '', lowest, highest, slowest, fastest }) {
  const words = text.toUpperCase().split(',').map((w) => w.trim()).filter(Boolean);
  const starts = words.flatMap(startsFor);
  const flights = words.filter((word) => !meansType(word) && !meansType(word.slice(0, 2))).map(flightNumber).filter(Boolean);
  if (!starts.length && !kind && [lowest, highest, slowest, fastest].every((v) => v == null)) return null;
  return (a) =>
    (!kind || shape(a) === kind) &&
    within(a.onGround ? 0 : a.altitude == null ? null : feet(a.altitude), lowest, highest) &&
    within(a.speed == null ? null : knots(a.speed), slowest, fastest) &&
    (!starts.length || starts.some((w) => [a.callsign, a.type, a.registration].some((v) => v?.toUpperCase().startsWith(w))) ||
      flights.some((number) => flightName(a.callsign)?.startsWith(number)));
}
