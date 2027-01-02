// The part of its route that a plane is on. adsbdb knows two airports for each callsign, which for a flight with stops
// is often just one part of the way. The app's own lists, in public/flights/, have all the stops.
import { AIRLINES } from './airlines.js';
import { findRoute } from './details.js';
import { numberIn } from './flightnumbers.js';
import { bearing, distanceNm, routeProgress } from './geo.js';
import { legsIn, loadFlights } from './myplane.js';

const NEAR = 40; // nautical miles from an airport within which a path that starts there is taken to have left it
const AWAY = 30; // nautical miles that a plane has to fly from there before that is sure
const TURNED = 120; // nautical miles of detour that count as much as flying the opposite way

const end = ({ iata, icao, city, name, lat, lon }) => ({ code: iata || icao, city: city || name, lat, lon });

async function listed(callsign, airports) {
  const [, airline] = /^([A-Z]{3})\d\w*$/.exec(callsign) ?? [];
  if (!airline) return [];
  const flights = await loadFlights(airline).catch(() => new Map()); // adsbdb may still know it
  const stops = (flights.get(numberIn(callsign)) ?? []).map((icao) => airports.find((place) => place.icao === icao));
  return stops.every(Boolean) ? stops.map(end) : [];
}

/**
 * Where a callsign usually goes, as { airline, routes }. Each of the routes is a list of legs, as { origin, destination },
 * and the first one that fits the plane is the best guess.
 */
export async function routesOf(callsign, airports) {
  const [known, places] = await Promise.all([findRoute(callsign), listed(callsign, airports)]);
  const stops = places.map((place) => [known?.origin, known?.destination].find((one) => one?.code === place.code) ?? place); // it names the city people know
  const own = legsIn(stops).map(({ from, to }) => ({ origin: from, destination: to }));
  const pair = known ? [{ origin: known.origin, destination: known.destination }] : [];
  // The lists contradict each other at times. With all the airports of the other one, the longer list knows more.
  const more = stops.length > 2 && pair.every((leg) => [leg.origin, leg.destination].every(({ code }) => stops.some((stop) => stop.code === code)));
  return { airline: known?.airline ?? (own.length && AIRLINES[callsign.slice(0, 3)] || ''), routes: more ? [own, pair] : [pair, own] };
}

/** How far a plane is from flying a leg, in nautical miles: its detour, and more the further it heads away from the end. */
function misfit({ origin, destination }, plane) {
  const left = distanceNm(plane, destination);
  const detour = distanceNm(origin, plane) + left - distanceNm(origin, destination);
  if (plane.onGround || plane.track == null) return detour;
  const turn = ((plane.track - bearing(plane, destination)) * Math.PI) / 180;
  return detour + (TURNED * (1 - Math.cos(turn)) * Math.min(1, left / 100)) / 2; // planes turn a lot before they land
}

function leftFrom(airport, start, plane) {
  const away = start ? distanceNm(airport, start) : Infinity;
  return away < NEAR && (start.onGround || distanceNm(airport, plane) > away + AWAY);
}

/** The leg a plane is on, or null when it is nowhere near any. `start` is where its path begins, if known. */
export function legOn(routes, plane, start = null) {
  for (const legs of routes) {
    const [best] = legs.filter((leg) => routeProgress(leg, plane))
      .map((leg) => ({ leg, left: leftFrom(leg.origin, start, plane), misfit: misfit(leg, plane) }))
      .sort((a, b) => b.left - a.left || a.misfit - b.misfit);
    if (best) return best.leg;
  }
  return null;
}
