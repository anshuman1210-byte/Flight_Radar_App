// What the full-screen board of an airport says.
import { nameOf } from './flight.js';
import { TYPES } from './types.js';

const STAY = 60; // seconds at each airport

/** The airports to show in turn: the open one first, then the saved ones that come after it. */
export function tourOf(open, saved) {
  const at = saved.indexOf(open);
  return at < 0 ? [open, ...saved] : [...saved.slice(at), ...saved.slice(0, at)];
}

/** Which stop of the tour it is, `seconds` after it began, and how long until the next. */
export const stopAt = (seconds, stops) => ({ stop: Math.floor(seconds / STAY) % stops, left: STAY - (Math.floor(seconds) % STAY) });

/** Where a flight comes from or goes to. Callsigns also fly other routes, so this has to fit the airport. */
export function otherEnd(route, airport, arriving) {
  if (!route) return '';
  const [here, there] = arriving ? [route.destination, route.origin] : [route.origin, route.destination];
  return [airport.iata, airport.icao].includes(here.code) ? there.city : '';
}

/** The lines of a board, nearest planes first. */
export const boardRows = (list, most) => list.slice(0, most).map(({ plane, miles }) => ({ plane, miles, name: nameOf(plane), type: TYPES[plane.type] ?? plane.type ?? '' }));
