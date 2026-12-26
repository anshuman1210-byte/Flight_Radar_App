// Spots planes that fly round and round, by adding up how far they turned: waiting to land, looking at something below or practising.
import { bearing, distanceNm } from './geo.js';

const LOOK = 40 * 60; // seconds to look back
const GAP = 95; // seconds between two reports. In a longer one a plane can go all the way round unseen
const WIDE = 30; // nautical miles from where it is now
const ENOUGH = 400; // degrees: once round and a bit, as many planes turn half round before they land
const RECENT = 5 * 60; // seconds in which it must still be turning
const STILL = 60; // degrees in that time
const APART = 0.05; // nautical miles between places that say something about the direction
const METRES = 1852; // in a nautical mile
const JUMP = 450; // metres a second that no airliner reaches
// Senders on the ground that mislead GPS, as in and near war zones, often make planes seem to fly small, slow circles.
const HIGH = 5000; // metres
const SLOW = 70; // metres a second. No plane that turns can stay that high with less

const wrapped = (degrees) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/**
 * How often a plane went round lately, as { rounds, seconds, misled }, or null when it is not circling. Its reports come oldest first.
 * `misled` tells that it cannot really have flown so, and that its GPS must be wrong.
 */
export function circlesOf(points, now) {
  const last = points.at(-1);
  if (!last || last.onGround || now - last.time > GAP) return null;
  let later = last;
  let place = last; // the last one that a direction was taken from
  let way = last.track ?? null; // the direction, followed back in time
  let turned = 0;
  let lately = 0;
  let flown = 0;
  let most = { turned: 0, time: last.time, flown: 0 };
  for (let i = points.length - 2; i >= 0; i--) {
    const point = points[i];
    if (point.onGround || later.time - point.time > GAP || last.time - point.time > LOOK || distanceNm(point, last) > WIDE) break;
    const miles = distanceNm(point, later);
    if (miles > 1 && miles * METRES > JUMP * (later.time - point.time)) break;
    flown += miles;
    // The straight line between two places is a direction of its own, halfway through the turn. So no half turn is mistaken.
    const apart = distanceNm(point, place) > APART;
    const ways = [apart ? bearing(point, place) : null, point.track ?? null];
    if (apart || point.track != null) place = point;
    for (const before of ways) {
      if (before === null) continue;
      if (way !== null) turned += wrapped(way - before);
      way = before;
    }
    if (last.time - point.time <= RECENT) lately = turned;
    if (Math.abs(turned) > Math.abs(most.turned)) most = { turned, time: point.time, flown };
    later = point;
  }
  if (Math.abs(most.turned) < ENOUGH || lately * Math.sign(most.turned) < STILL) return null;
  const seconds = last.time - most.time;
  return { rounds: Math.floor(Math.abs(most.turned) / 360), seconds, misled: last.altitude > HIGH && most.flown * METRES < SLOW * seconds };
}

/** Like "3 rounds in 14 min". */
export const roundsText = ({ rounds, seconds }) => `${rounds} ${rounds === 1 ? 'round' : 'rounds'} in ${Math.max(1, Math.round(seconds / 60))} min`;
