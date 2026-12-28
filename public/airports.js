// Airports: finding them, the traffic around them, and putting weather reports into words.
import { feet, isVehicle } from './flight.js';
import { bearing, compassPoint, distanceNm } from './geo.js';
import { feetText, heightText, knotsText } from './units.js';

export const toAirport = ([iata, icao, name, city, country, lat, lon, elevation, large, zone]) => ({
  iata, icao, name, city, country, lat, lon, elevation, large: Boolean(large), zone,
});

let loading;
/** The airport list, loaded once. A failure is worth another try next time. */
export function loadAirports() {
  loading ??= fetch('/airports.json')
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error('No airport list'))))
    .then((rows) => rows.map(toAirport))
    .catch(() => {
      loading = null;
      return [];
    });
  return loading;
}

/** Without accents and in capitals, for comparing. */
export const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
export const isCode = (airport, query) => [airport.iata, airport.icao].includes(query.trim().toUpperCase());

/** Best matches first: codes, then names and cities that start with the query, then any word that does. */
export function searchAirports(list, query) {
  const q = plain(query.trim());
  if (q.length < 2) return [];
  const rank = (a) => {
    if (isCode(a, q)) return 0;
    const names = [plain(a.city), plain(a.name)];
    if (names.some((n) => n.startsWith(q))) return 1;
    return q.length > 2 && names.some((n) => n.includes(` ${q}`)) ? 2 : 3;
  };
  return list
    .map((a) => [rank(a), a])
    .filter(([r]) => r < 3)
    .sort((x, y) => x[0] - y[0] || y[1].large - x[1].large || x[1].iata.localeCompare(y[1].iata))
    .map(([, a]) => a);
}

const NEAR = 8; // nautical miles
const LOW = 3000; // feet above the airport

/** The airport a path starts or ends at, going by a report on the ground or low over it. */
export function airportAt(list, point) {
  let best = null;
  let miles = NEAR;
  for (const airport of list) {
    if (Math.abs(airport.lat - point.lat) > 0.2) continue; // skip the slower sums for faraway airports
    const away = distanceNm(airport, point);
    if (away < miles && (point.onGround || (point.altitude != null && feet(point.altitude) - airport.elevation < LOW))) [best, miles] = [airport, away];
  }
  return best;
}

/**
 * Which planes seem to be landing at, leaving or parked at an airport, nearest first. Free data has no
 * timetables, so this goes by height, climb and direction, and can be wrong where airports are close.
 */
export function airportTraffic(airport, planes) {
  const traffic = { arriving: [], departed: [], ground: [] };
  for (const plane of planes) {
    if (isVehicle(plane)) continue;
    if (Math.abs(plane.lat - airport.lat) > 0.7) continue; // skip the slower sums for faraway planes
    const miles = distanceNm(airport, plane);
    if (plane.onGround) {
      if (miles < 3) traffic.ground.push({ plane, miles });
      continue;
    }
    if (miles > 40 || plane.altitude == null || plane.track == null || plane.climb == null) continue;
    const height = feet(plane.altitude) - airport.elevation;
    const off = Math.abs(((plane.track - bearing(plane, airport) + 540) % 360) - 180); // 0 is straight towards it
    // Landing planes come down about 320 ft for each nautical mile, often with a level stretch near the end.
    const descending = plane.climb < -1 && height < 3000 + miles * 350 && off < 100;
    const level = plane.climb < 1 && height < 5000 && miles < 20 && off < 60;
    if (descending || level) traffic.arriving.push({ plane, miles });
    else if (plane.climb > 1 && height < 4000 + miles * 900 && off > 80) traffic.departed.push({ plane, miles });
  }
  for (const list of Object.values(traffic)) list.sort((a, b) => a.miles - b.miles);
  return traffic;
}


/** Reads a list with something about each airport when it is first needed. */
function listOf(file) {
  let list = null;
  const whole = async () => {
    list ??= fetch(`/${file}.json`).then((res) => {
      if (!res.ok) throw new Error(`No ${file}`);
      return res.json();
    });
    try {
      return await list;
    } catch {
      list = null; // worth trying again next time
      return {};
    }
  };
  return Object.assign(async (icao) => (await whole())[icao] ?? [], { whole });
}

/** An airport's runways, longest first, as [one end, other end, length in feet, heading of the first end]. */
export const loadRunways = listOf('runways');

/** An airport's radio frequencies in megahertz, as [who, ...frequencies]. */
export const loadRadio = listOf('radio');

const SERVICES = [ // how lists of frequencies name them, in the order a departing plane calls them
  ['Information', /^(D-?)?ATIS|^AFIS/i],
  ['Delivery', /^(CLD|CLR|DEL|GCCD)/i],
  ['Ground', /^(GND|GROUND|SMC)/i],
  ['Tower', /^(TWR|TOWER|A\/D|ADC)/i],
  ['Departure', /^DEP/i],
  ['Approach', /^(APP|ARR|DIR)/i],
  ['Pilots', /^(CTAF|UNIC|MF$|ATF)/i], // where they talk to each other, as there is no tower
];
const MOST = 4; // of each, which is plenty even for London

/** The frequencies that matter from [type, megahertz] pairs. Navigation beacons and military radios work outside this band. */
export function radioOf(pairs) {
  const spoken = pairs.filter(([, mhz]) => mhz >= 118 && mhz < 137);
  const found = SERVICES.map(([who, types]) => [who, ...new Set(spoken.filter(([type]) => types.test(type)).map(([, mhz]) => mhz))]).filter((row) => row.length > 1);
  const towered = found.some(([who]) => who === 'Tower');
  return found.filter(([who]) => who !== 'Pilots' || !towered).map(([who, ...mhz]) => [who, ...mhz.sort((a, b) => a - b).slice(0, MOST)]);
}

/** Names the four longest, which is all of them at most airports. */
export function runwaysText(list) {
  const names = list.slice(0, 4).map(([one, other, length]) => `${one}/${other}${length ? ` (${heightText(length * 0.3048, 10)})` : ''}`);
  return `${list.length > 1 ? 'Runways' : 'Runway'} ${names.join(', ')}${list.length > 4 ? ` and ${list.length - 4} more` : ''}`;
}

/** The runway ends that point into the wind, which is how planes take off and land. Null when the wind does not decide. */
export function intoWind(list, { windFrom, windSpeed }) {
  if (windFrom == null || !(windSpeed >= 5)) return null;
  const ends = list.flatMap(([one, other, , heading]) => [[one, heading], [other, heading + 180]])
    .map(([name, heading]) => ({ name, against: Math.cos(((windFrom - heading) * Math.PI) / 180) }));
  const best = Math.max(...ends.map((end) => end.against));
  // Runways that point nearly the same way are used together.
  return ends.filter((end) => end.against > 0 && end.against > best - 0.1).map((end) => end.name);
}

export function runwayWindText(list, weather) {
  const ends = weather && intoWind(list, weather);
  if (ends?.length) return `Wind favours ${ends.join(', ')}`;
  return weather?.windSpeed == null ? '' : 'Too little steady wind to favour one';
}

const RECENT = 30 * 60; // seconds; the wind may have turned since
const APPROACH = 12; // nautical miles in which landing planes are lined up
const RAD = Math.PI / 180;

/** The end of a runway a plane is lined up with, and how far past that end it is, in nautical miles. */
export function linedUp(list, plane) {
  let best = null;
  for (const [one, other, , , lat1, lon1, lat2, lon2] of list) {
    if (lat2 === undefined) continue; // nobody noted where it is
    const ends = [{ lat: lat1, lon: lon1 }, { lat: lat2, lon: lon2 }];
    for (const [name, from, to] of [[one, ...ends], [other, ends[1], ends[0]]]) {
      const heading = bearing(from, to);
      if (Math.abs(((plane.track - heading + 540) % 360) - 180) > 12) continue;
      const length = distanceNm(from, to);
      const away = distanceNm(from, plane);
      const angle = (bearing(from, plane) - heading) * RAD;
      const past = away * Math.cos(angle);
      const aside = Math.abs(away * Math.sin(angle)); // runways side by side can be as close as 0.1
      if (past < -APPROACH || past > length + 4 || aside > 0.1 + Math.max(0, -past) * 0.015) continue;
      if (!best || aside < best.aside) best = { name, past, length, aside };
    }
  }
  return best;
}

/** Which runway ends planes landed on and took off from lately, busiest first. `paths` holds each plane's reports. */
export function runwayUse(airport, list, paths, now) {
  const use = { landing: new Map(), takeoff: new Map() };
  let planes = 0;
  for (const path of paths) {
    const last = {};
    let approached = -Infinity; // when it last came in without touching the ground since
    for (const p of path) {
      if (p.onGround) approached = -Infinity;
      if (p.time > now || now - p.time > RECENT || p.onGround || Math.abs(p.lat - airport.lat) > 0.3) continue;
      if (p.altitude == null || p.track == null || p.climb == null) continue;
      const height = feet(p.altitude) - airport.elevation;
      if (height > 5000) continue;
      const spot = linedUp(list, p);
      if (!spot) continue;
      if (spot.past < 0 && p.climb < 1 && height < 1200 - spot.past * 400) [last.landing, approached] = [spot.name, p.time];
      // Climbing right after an approach is a landing that was broken off, not a take-off.
      if (spot.past > spot.length * 0.3 && p.climb > 2 && p.time - approached > 5 * 60) last.takeoff = spot.name;
    }
    if (last.landing || last.takeoff) planes++;
    for (const [kind, name] of Object.entries(last)) use[kind].set(name, (use[kind].get(name) ?? 0) + 1);
  }
  const names = (counts) => [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([name]) => name);
  return { landing: names(use.landing), takeoff: names(use.takeoff), planes };
}

export function runwayUseText({ landing, takeoff, planes }) {
  if (!planes) return '';
  const same = landing.length && landing.join() === takeoff.join();
  const parts = same
    ? [`${landing.join(', ')} for landing and take-off`]
    : [landing.length && `${landing.join(', ')} for landing`, takeoff.length && `${takeoff.join(', ')} for take-off`].filter(Boolean);
  return `In use: ${parts.join('; ')} (${planes} ${planes === 1 ? 'plane' : 'planes'} seen)`;
}

/** How good the weather is for landing, as pilots grade it: by how far one can see and how low the clouds are. */
export const LANDING = {
  VFR: { name: 'Good', color: '#2e8b6f' },
  MVFR: { name: 'Fair', color: '#e3ac1b', glyph: '#14264f' },
  IFR: { name: 'Poor', color: '#cf5a1f' },
  LIFR: { name: 'Very poor', color: '#5d1846' },
  none: { name: 'No report', color: '#fff', glyph: '#14264f' },
};

const CONDITIONS = {
  TS: 'thunderstorm', RA: 'rain', DZ: 'drizzle', SN: 'snow', SG: 'snow grains', PL: 'ice pellets', GR: 'hail', GS: 'small hail',
  FG: 'fog', BR: 'mist', HZ: 'haze', FU: 'smoke', DU: 'dust', SA: 'sand', SS: 'sandstorm', DS: 'dust storm', SQ: 'squalls',
  VA: 'volcanic ash', FC: 'funnel cloud', UP: 'rain or snow',
};
const CLOUD = {
  CLR: 'Clear', SKC: 'Clear', CAVOK: 'Clear', NSC: 'Clear', NCD: 'Clear', FEW: 'A few clouds', SCT: 'Scattered clouds',
  BKN: 'Mostly cloudy', OVC: 'Overcast', OVX: 'Sky hidden',
};

/** Turns codes like "-SHRA BR" into "Light rain showers, mist". */
export function conditionsText({ conditions, cloud }) {
  const parts = (conditions ?? '').split(/\s+/).filter(Boolean).flatMap((code) => {
    const [, strength, near, body] = /^([-+]?)(VC)?([A-Z]*)$/.exec(code) ?? [];
    const kinds = (body?.match(/../g) ?? []).filter((k) => CONDITIONS[k]);
    if (!kinds.length) return [];
    let text = kinds.map((k) => CONDITIONS[k]).join(' and ');
    if (body.startsWith('SH')) text += ' showers';
    if (body.startsWith('FZ')) text = `freezing ${text}`;
    return [`${{ '-': 'light ', '+': 'heavy ' }[strength] ?? ''}${text}${near ? ' nearby' : ''}`];
  });
  const text = parts.join(', ');
  return text ? text[0].toUpperCase() + text.slice(1) : (CLOUD[cloud] ?? 'Not reported');
}

/** The same with how high the clouds are, like "Overcast at 400 ft" or "Light rain, clouds at 1,200 ft". */
export const skyText = (report) =>
  conditionsText(report) + (report.ceiling == null ? '' : `${report.conditions ? ', clouds' : ''} at ${feetText(report.ceiling)}`);

export function windText({ windFrom, windSpeed, windGust }) {
  if (windSpeed == null) return 'Not reported';
  if (!windSpeed) return 'Calm';
  const from = windFrom == null ? '' : ` from ${compassPoint(windFrom)}`;
  return `${knotsText(windSpeed)}${from}${windGust ? `, gusts ${knotsText(windGust).split(' ')[0]}` : ''}`;
}

export function visibilityText({ visibility }) {
  if (visibility == null) return 'Not reported';
  const km = parseFloat(visibility) * 1.609;
  if (visibility.endsWith('+') || km >= 9.6) return '10 km or more';
  return `${km < 5 ? Number(km.toFixed(1)) : Math.round(km)} km`;
}

/** Like "Visibility 3 km, clouds at 400 ft", as far as either is known. */
export function sightText({ visibility, ceiling }) {
  const text = [visibility != null && `visibility ${visibilityText({ visibility })}`, ceiling != null && `clouds at ${feetText(ceiling)}`].filter(Boolean).join(', ');
  return text && text[0].toUpperCase() + text.slice(1);
}

export const temperatureText = ({ temperature }) => (temperature == null ? 'Not reported' : `${Math.round(temperature)} °C`);
