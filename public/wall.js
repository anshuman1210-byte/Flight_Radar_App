// What the full-screen boards of airports and flights say.
import { nameOf } from './flight.js';
import { TYPES } from './types.js';

const STAY = 60; // seconds at each stop

/** The airports to show in turn: the open one first, then the saved ones that come after it. */
export function tourOf(open, saved) {
  const at = saved.indexOf(open);
  return at < 0 ? [open, ...saved] : [...saved.slice(at), ...saved.slice(0, at)];
}

/** The flights to show in turn, each once, as { id, callsign, name }. Saved ones have no id until they are found. */
export const flightTour = (stops) => stops.filter(({ callsign, id }, i) => stops.findIndex((stop) => (callsign ? stop.callsign === callsign : stop.id === id)) === i);

/** Which stop of the tour it is, `seconds` after it began, and how long until the next. */
export const stopAt = (seconds, stops) => ({ stop: Math.floor(seconds / STAY) % stops, left: STAY - (Math.floor(seconds) % STAY) });

/** The city at the other end of a flight that lands at an airport or leaves it. Callsigns also fly other routes, so the airport has to be on this one. */
export function otherEnd(route, airport) {
  const isHere = ({ code }) => [airport.iata, airport.icao].includes(code);
  const ends = route ? [route.origin, route.destination] : [];
  return ends.some(isHere) ? ends.find((end) => !isHere(end))?.city ?? '' : '';
}

/** The lines of a board, nearest planes first. */
export const boardRows = (list, most) => list.slice(0, most).map(({ plane, miles }) => ({ plane, miles, name: nameOf(plane), type: TYPES[plane.type] ?? plane.type ?? '' }));
