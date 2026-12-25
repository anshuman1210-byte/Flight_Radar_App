// How bumpy the way ahead may be, estimated from Open-Meteo's wind forecast. Winds that change quickly with height and
// from place to place shake planes, which weather services measure with the Ellrod index. It is only a rough guide.
import { distanceNm, greatCircle } from './geo.js';
import { levelsAround, pressureAt } from './wind.js';

const STEP = 70; // nautical miles between places to look at
const MOST = 20; // places ahead, each asked for with two neighbours
const HOURS = 3; // further ahead a flight changes its height too much
const DESCENT = 110; // miles before landing where planes leave their height
export const LOWEST = 5500; // metres, below which the index says little
const MAY_BE = 8; // a quarter of everyday flying places reach this, and half of those where pilots report moderate bumps
const LIKELY = 16;
const RAD = Math.PI / 180;
const DEGREE = 111_195; // metres

/** Metres above the sea for an air pressure, the other way round from pressureAt. */
export const heightAt = (pressure) =>
  pressure > pressureAt(11_000) ? 44_330.8 * (1 - (pressure / 1013.25) ** (1 / 5.2559)) : 11_000 + 6341.6 * Math.log(226.32 / pressure);

/** Places on the way ahead that are flown at the present height, with the time in seconds that a plane gets to each. */
export function placesAhead(plane, destination, time) {
  const left = distanceNm(plane, destination);
  const perHour = plane.speed * (3600 / 1852);
  const reach = Math.min(left - DESCENT, HOURS * perHour, MOST * STEP);
  if (!(perHour > 100) || reach < STEP) return [];
  const steps = Math.ceil(left / STEP);
  return greatCircle(plane, destination, steps)
    .map(([lon, lat], i) => ({ lon, lat, miles: (left * i) / steps }))
    .filter(({ miles }) => miles <= reach)
    .slice(0, MOST)
    .map(({ lon, lat, miles }) => ({ lon, lat, time: time + (miles / perHour) * 3600 }));
}

const wrapped = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
/** A place, one to its north and one to its east, all about as far apart as the index was tried with. */
const trio = ({ lat, lon }) => {
  const aside = Math.min(5, 1 / Math.cos(lat * RAD));
  return [[lat, lon], [lat + (lat > 88 ? -1 : 1), lon], [lat, wrapped(lon + aside)]];
};

/** The index from the winds, as [east, north] in metres a second, on two levels at a place, north and east of it. */
export function indexOf([here, north, east], { share, thick }) {
  const at = ([below, above]) => below.map((v, i) => v + (above[i] - v) * share);
  const [h, n, e] = [at(here), at(north), at(east)];
  const shear = Math.hypot(here[1][0] - here[0][0], here[1][1] - here[0][1]) / thick;
  const stretch = (e[0] - h[0] - (n[1] - h[1])) / DEGREE;
  const twist = (e[1] - h[1] + (n[0] - h[0])) / DEGREE;
  return shear * Math.hypot(stretch, twist) * 1e7;
}

/** The places with a level each: 0 for smooth, 1 where it may be bumpy and 2 where that is likely. */
export async function findBumps(places, altitude, fetch = (...args) => globalThis.fetch(...args)) {
  const { low, high, share } = levelsAround(altitude);
  const thick = heightAt(high) - heightAt(low);
  const all = places.flatMap(trio);
  const names = [low, high].flatMap((level) => [`wind_speed_${level}hPa`, `wind_direction_${level}hPa`]);
  const list = (i) => all.map((place) => place[i].toFixed(2)).join();
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${list(0)}&longitude=${list(1)}&hourly=${names}&wind_speed_unit=ms&timeformat=unixtime&forecast_hours=${HOURS + 2}`,
    { signal: AbortSignal.timeout(15_000) },
  );
  if (!res.ok) throw new Error('No forecast');
  const answers = await res.json();
  return places.flatMap((place, i) => {
    const winds = answers.slice(i * 3, i * 3 + 3).map(({ hourly }) => {
      const hour = Math.max(0, hourly.time.findLastIndex((time) => time <= place.time));
      return [0, 2].map((k) => {
        const [speed, from] = [hourly[names[k]][hour], hourly[names[k + 1]][hour] * RAD];
        return speed == null ? [NaN, NaN] : [-speed * Math.sin(from), -speed * Math.cos(from)];
      });
    });
    const index = indexOf(winds, { share, thick });
    return Number.isFinite(index) ? [{ ...place, level: index >= LIKELY ? 2 : index >= MAY_BE ? 1 : 0 }] : [];
  });
}

/** Neighbouring places of the same level as one stretch, each up to where the next begins. */
export function stretches(places) {
  const found = [];
  places.forEach((place, i) => {
    const next = places[i + 1] ?? place;
    const last = found.at(-1);
    if (last?.level === place.level) Object.assign(last, { until: next.time, points: [...last.points, [next.lon, next.lat]] });
    else found.push({ level: place.level, from: place.time, until: next.time, points: [[place.lon, place.lat], [next.lon, next.lat]] });
  });
  return found.filter(({ from, until }) => until > from);
}

/** Like "May be bumpy in 40 min for about 20 min". `words` writes a number of minutes. */
export function bumpsText(ahead, now, words) {
  const left = ahead.filter(({ until }) => until > now);
  if (!left.length) return '';
  const minutes = (seconds) => Math.max(5, Math.round(seconds / 300) * 5);
  const bumpy = []; // where one bumpy stretch follows another, they are told as one
  for (const { level, from, until } of left.filter((stretch) => stretch.level)) {
    const last = bumpy.at(-1);
    if (last?.until === from) Object.assign(last, { until, level: Math.max(last.level, level) });
    else bumpy.push({ level, from, until });
  }
  if (!bumpy.length) return `Looks smooth for the next ${words(minutes(left.at(-1).until - now))}`;
  const parts = bumpy.slice(0, 2).map(({ level, from, until }, i) => {
    const when = from - now < 150 ? 'now' : `in ${words(minutes(from - now))}`;
    return `${i ? (level === 2 ? 'likely ' : 'maybe ') : level === 2 ? 'Likely bumpy ' : 'May be bumpy '}${when} for about ${words(minutes(until - Math.max(from, now)))}`;
  });
  return parts.join(', ') + (bumpy.length > 2 ? ', and again later' : '');
}
