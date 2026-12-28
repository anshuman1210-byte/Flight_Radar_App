// Spots planes that broke off a landing ("went around"): lined up with a runway, they came down close to it and climbed
// away again without touching it.
import { linedUp } from './airports.js';
import { feet, knots } from './flight.js';
import { bearing, distanceNm } from './geo.js';

const GAP = 95; // seconds between two reports. In a longer one a plane may have landed unseen
const BEFORE = 10 * 60; // seconds in which it came down
const AFTER = 5 * 60; // seconds in which it climbed away
const DOWN = 400; // feet. Often this page only sees the end of the descent
const UP = 800; // feet, which is more than a gust or a level stretch makes
const STEEPEST = 40; // metres a second. Faster changes of height are errors, or two flights taken for one
const CLOSE = 5; // nautical miles from the runway
const LOW = 2500; // feet above the airport. Heights go by air pressure, so they can be several hundred feet off
const SLOWEST = 85; // knots. Small planes that practise in circles around an airfield are slower

/** Like "Broke off its landing on runway 14 in Zurich at 14:32". `clock` puts a time in seconds into words. */
export function brokenText(landings, clock) {
  const { time, airport, runway } = landings.at(-1);
  const place = `${airport.city || airport.name} at ${clock(time)}`;
  return landings.length > 1 ? `Broke off ${landings.length} landings, the last on runway ${runway} in ${place}` : `Broke off its landing on runway ${runway} in ${place}`;
}

/** The airport within reach whose runway the plane was lined up with around its lowest point, as { airport, runway }. */
function aimedAt(points, low, airports, runwaysOf) {
  const lowest = points[low];
  const near = airports.filter(({ lat, lon }) => Math.abs(lat - lowest.lat) < 0.2 && distanceNm({ lat, lon }, lowest) < CLOSE + 2)
    .filter(({ elevation }) => feet(lowest.altitude) - elevation < LOW);
  for (let i = low; i > 0 && lowest.time - points[i].time < 60; i--) {
    if (distanceNm(points[i - 1], points[i]) < 0.05) continue; // too close to tell the direction
    const plane = { ...points[i], track: bearing(points[i - 1], points[i]) };
    for (const airport of near) {
      const spot = linedUp(runwaysOf(airport.icao), plane);
      if (spot && spot.past > -CLOSE && spot.past < spot.length) return { airport, runway: spot.name };
    }
  }
  return null;
}

/**
 * The landings a plane broke off on this path, oldest first, as { time, airport, runway }. The path holds its reports in order
 * of time, and `runwaysOf` gives the runways of an airport by its code.
 */
export function brokenLandings(path, airports, runwaysOf) {
  const found = [];
  const points = path.filter((p) => p.onGround || p.altitude != null);
  for (let i = 1; i < points.length - 1; i++) {
    const { altitude, onGround, time } = points[i];
    // Only the lowest point of a stretch counts, and the last one where it flew level for a while.
    if (onGround || points[i + 1].onGround || points[i - 1].altitude < altitude || points[i + 1].altitude <= altitude) continue;
    const highest = (step, within, enough) => {
      for (let k = i + step; points[k] && !points[k].onGround; k += step) {
        const seconds = Math.abs(points[k].time - points[k - step].time);
        if (seconds > GAP || Math.abs(points[k].time - time) > within || points[k].altitude < altitude) return false;
        if (Math.abs(points[k].altitude - points[k - step].altitude) > STEEPEST * Math.max(5, seconds)) return false;
        if (feet(points[k].altitude - altitude) >= enough) return true;
      }
      return false;
    };
    if (!highest(1, AFTER, UP) || !highest(-1, BEFORE, DOWN)) continue;
    const pace = points[i].speed ?? (distanceNm(points[i - 1], points[i]) * 1852) / (time - points[i - 1].time);
    if (knots(pace) < SLOWEST) continue;
    const aim = aimedAt(points, i, airports, runwaysOf);
    if (aim) found.push({ time, ...aim });
  }
  return found;
}
