// Which planes someone could see from where they are, and where to look for them.
import { bearing, compassPoint, distanceNm } from './geo.js';

const RAD = Math.PI / 180;
const EARTH = 6_371_000; // metres
const METRES_PER_MILE = 1852;
const FAR = 40; // nautical miles; beyond that even big planes are specks
const LOW = 4; // degrees; anything lower hides behind houses and trees

/** Where a plane is in the sky: its direction, how many degrees above the horizon, and how far away in nautical miles. */
export function lookAt(from, plane) {
  const miles = distanceNm(from, plane);
  const around = (miles * METRES_PER_MILE) / EARTH;
  const [near, high] = [EARTH + (from.height ?? 0), EARTH + plane.altitude];
  const [across, above] = [high * Math.sin(around), high * Math.cos(around) - near]; // the ground curves away
  return {
    direction: bearing(from, plane),
    up: Math.atan2(above, across) / RAD,
    miles: Math.hypot(across, above) / METRES_PER_MILE,
  };
}

/** The planes in sight, the one highest in the sky first. `positionOf` gives where a plane is right now. */
export function planesInSky(from, planes, positionOf) {
  const seen = [];
  for (const plane of planes) {
    if (plane.onGround || plane.altitude == null || Math.abs(plane.lat - from.lat) > 1) continue; // skip the slower sums
    const [lon, lat] = positionOf(plane);
    const spot = lookAt(from, { lat, lon, altitude: plane.altitude });
    if (spot.miles <= FAR && spot.up >= LOW) seen.push({ plane, ...spot });
  }
  return seen.sort((a, b) => b.up - a.up);
}

export const whereText = ({ direction, up }) => (up > 80 ? 'Straight up' : `${compassPoint(direction)}, ${Math.round(up)}° up`);

/** A place on a picture of the sky with a radius of 100: straight up in the middle, the horizon around the edge. */
export function onDome({ direction, up }) {
  const out = 100 * (1 - Math.max(0, up) / 90);
  return [out * Math.sin(direction * RAD), -out * Math.cos(direction * RAD)];
}
