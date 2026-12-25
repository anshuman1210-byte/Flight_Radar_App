// Measures the way between places on the map, along the shortest line over the globe.
import { bearing, compassPoint, distanceNm, greatCircle } from './geo.js';
import { distanceText, pace } from './units.js';

const CRUISE = 240; // metres per second, the usual speed of an airliner over the ground (about 465 kt)
const METRES_PER_MILE = 1852;

/** The parts between the points, as { from, to, miles, towards }, where `towards` is the direction at the start in degrees. */
export const legsOf = (points) => points.slice(1).map((to, i) => ({ from: points[i], to, miles: distanceNm(points[i], to), towards: bearing(points[i], to) }));

/** Like "4,008 nm to the NW (314°)". */
export const legText = ({ miles, towards }) => `${distanceText(miles)} to the ${compassPoint(towards)} (${String(Math.round(towards) % 360).padStart(3, '0')}°)`;

/** The whole way, with how long an airliner takes for it. `length` writes a number of minutes. */
export function wholeText(legs, length) {
  const miles = legs.reduce((sum, leg) => sum + leg.miles, 0);
  const minutes = Math.round((miles * METRES_PER_MILE) / CRUISE / 60 / 5) * 5;
  const time = minutes ? `, about ${length(minutes)} at ${pace(CRUISE)}` : '';
  return `${legs.length > 1 ? 'Altogether ' : ''}${distanceText(miles)}${time}.`;
}

/** The lines to draw, each as a list of places, and where the middle of each is. */
export const measuredLines = (legs) => legs.map((leg) => {
  const line = greatCircle(leg.from, leg.to);
  return { line, middle: line[line.length >> 1], text: distanceText(leg.miles) };
});
