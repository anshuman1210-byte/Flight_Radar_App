// When the sun comes up and goes down, at an airport and as seen from a plane on its way.
import { bearing, distanceNm, greatCircle } from './geo.js';
import { sunAt } from './layers.js';

const RAD = Math.PI / 180;
const EDGE = -0.833; // degrees above the horizon at sunrise: half the sun's width, and air that bends its light
const DIP = 0.0293; // degrees that the horizon sinks for the root of each metre of height
const STEP = 5 * 60; // seconds between two looks at the sun
const DAY = 86_400;

/** How high the sun stands at a place and in which direction, both in degrees. */
export function sunFrom({ lat, lon }, seconds) {
  const sun = sunAt(seconds * 1000);
  const [a, b, turn] = [lat * RAD, sun.lat * RAD, (sun.lon - lon) * RAD];
  const height = Math.asin(Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(turn)) / RAD;
  return { height, towards: bearing({ lat, lon }, sun) };
}

/** The times between two moments when the sun crosses the horizon. `placeAt` gives the place at a moment, with its altitude in metres. */
function crossings(placeAt, from, until) {
  const above = (time) => {
    const place = placeAt(time);
    return sunFrom(place, time).height - EDGE + DIP * Math.sqrt(Math.max(0, place.altitude ?? 0));
  };
  const found = [];
  let [start, before] = [from, above(from)];
  while (start < until) {
    const end = Math.min(until, start + STEP);
    const after = above(end);
    if (before < 0 !== after < 0) {
      let [low, high] = [start, end];
      while (high - low > 10) {
        const middle = (low + high) / 2;
        if (above(middle) < 0 === before < 0) low = middle;
        else high = middle;
      }
      found.push({ time: high, up: after >= 0 });
    }
    [start, before] = [end, after];
  }
  return found;
}

/** The next sunrise and sunset at an airport, as { time, up }, soonest first. Near the poles there may be none for months. */
export const sunTimes = ({ lat, lon }, now) => [true, false]
  .map((up) => crossings(() => ({ lat, lon }), now, now + 1.02 * DAY).find((event) => event.up === up))
  .filter(Boolean).sort((a, b) => a.time - b.time);

/** Like "Sunset 16:31, sunrise 7:16". `clock` writes a time there. */
export function sunTimesText(airport, now, clock) {
  const times = sunTimes(airport, now);
  if (!times.length) return sunFrom(airport, now).height > EDGE ? 'The sun stays up all day' : 'The sun stays down all day';
  const text = times.map(({ time, up }) => `${up ? 'sunrise' : 'sunset'} ${clock(time)}`).join(', ');
  return text[0].toUpperCase() + text.slice(1);
}

const LANDING = 25 * 60; // seconds before landing in which a plane comes down

/** Sunrises and sunsets that people on board will see before landing, with the side of the plane to look out of. */
export function sunAhead(plane, destination, now) {
  const miles = distanceNm(plane, destination);
  const perSecond = plane.speed / 1852;
  const left = miles / perSecond;
  if (!(perSecond > 0.03) || left < 600 || left > DAY) return [];
  const steps = Math.min(400, Math.max(2, Math.ceil(left / 120)));
  const way = greatCircle(plane, destination, steps);
  const placeAt = (time) => {
    const k = Math.min(steps, Math.max(0, ((time - now) / left) * steps));
    const i = Math.min(steps - 1, Math.floor(k));
    const [[aLon, aLat], [bLon, bLat]] = [way[i], way[i + 1]];
    const across = ((((bLon - aLon + 180) % 360) + 360) % 360) - 180; // the short way over the date line
    const down = Math.min(1, (now + left - time) / LANDING);
    return { lat: aLat + (bLat - aLat) * (k - i), lon: aLon + across * (k - i), altitude: (plane.altitude ?? 0) * down };
  };
  return crossings(placeAt, now, now + left).map(({ time, up }) => {
    const place = placeAt(time);
    const next = placeAt(Math.min(now + left, time + 300));
    const ahead = distanceNm(place, next) > 0.1 ? bearing(place, next) : bearing(plane, destination);
    const aside = ((((sunFrom(place, time).towards - ahead + 180) % 360) + 360) % 360) - 180;
    return { time, up, side: Math.abs(aside) < 20 ? 'ahead' : Math.abs(aside) > 160 ? 'behind' : aside > 0 ? 'right' : 'left' };
  });
}

const SIDES = { ahead: 'straight ahead', behind: 'behind the plane', right: 'on the right', left: 'on the left' };

/** Like "Sunset on board in 1 h 20 min, on the left. Sunrise in 6 h, on the right". `length` writes a number of minutes. */
export const sunAheadText = (events, now, length) => events.slice(0, 2).map(({ time, up, side }, i) => {
  const minutes = Math.round((time - now) / 60);
  return `${up ? 'Sunrise' : 'Sunset'}${i ? '' : ' on board'} ${minutes < 1 ? 'now' : `in ${length(minutes)}`}, ${SIDES[side]}`;
}).join('. ');
