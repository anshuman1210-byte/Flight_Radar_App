// Flights between two airports, from a list of the usual flights in public/routes/.
import { isCode, plain, searchAirports } from './airports.js';
import { routeProgress } from './geo.js';

export const AT_ONCE = 400; // callsigns the server looks up in one go

const cityOf = (airport) => airport.city.replace(/\s*[(,].*/, ''); // some say "Paris (Orly, Val-de-Marne)"

/** One airport for a code or an airport's name, and all airports of a city for the city's name. */
export function placesFor(airports, text) {
  const [best] = searchAirports(airports, text);
  if (!best || isCode(best, text) || !plain(best.city).startsWith(plain(text.trim()))) return best ? [best] : [];
  return airports.filter((airport) => airport.country === best.country && cityOf(airport) === cityOf(best));
}

/** What to call the airports that a search found: a city, or the city and the code where it is about one of its airports. */
export const placeName = (places) => (places.length > 1 ? cityOf(places[0]) : places[0].city || places[0].name);

/** The two ends in a search like "DXB LHR", "DXB-LHR" or "Dubai to London", each as a list of airports. Nothing for other searches. */
export function routeIn(airports, query) {
  const codes = /^\s*([a-z][a-z0-9]{2,3})\s*[\s\-–>/]\s*([a-z][a-z0-9]{2,3})\s*$/i.exec(query)?.slice(1);
  const pair = codes?.map((code) => airports.filter((airport) => isCode(airport, code)));
  const ends = pair?.every((places) => places.length) ? pair : query.split(/\s+(?:to|-|–|>)\s+/i).map((name) => placesFor(airports, name));
  return ends.length === 2 && areApart(ends) ? ends : null;
}

/** Whether both ends of a route were found and are different places. */
export const areApart = ([from, to]) => from.length > 0 && to.length > 0 && !from.some((airport) => to.includes(airport));

/** "BAW105,107 UAE2" lists BAW105, BAW107 and UAE2. */
const unpacked = (text) => text.split(' ').filter(Boolean).flatMap((flights) => flights.slice(3).split(',').map((number) => flights.slice(0, 3) + number));

const files = new Map();

async function flightsOf(from, to) {
  const [first, second] = [from.icao, to.icao].sort();
  const name = first.slice(0, 2);
  if (!files.has(name)) {
    files.set(name, fetch(`/routes/${name}.json`).then((res) => {
      if (res.status === 404) return {}; // no flights from any airport there
      if (!res.ok) throw new Error('The list of flights could not be loaded.');
      return res.json();
    }));
    files.get(name).catch(() => files.delete(name)); // worth another try
  }
  const [there, back] = ((await files.get(name))[first]?.[second] ?? '|').split('|').map(unpacked);
  return from.icao === first ? [there, back] : [back, there];
}

/** The usual flights both ways between two lists of airports, as { from, to, back, callsigns } for each pair that has any. */
export async function usualFlights(starts, ends) {
  const pairs = starts.flatMap((from) => ends.map((to) => [from, to]));
  const legs = await Promise.all(pairs.map(async ([from, to]) => {
    const [there, back] = await flightsOf(from, to);
    return [{ from, to, back: false, callsigns: there }, { from: to, to: from, back: true, callsigns: back }];
  }));
  return legs.flat().filter(({ callsigns }) => callsigns.length);
}

/** Splits a long list into parts the server takes. */
export const inParts = (list) => Array.from({ length: Math.ceil(list.length / AT_ONCE) }, (_, i) => list.slice(i * AT_ONCE, (i + 1) * AT_ONCE));

/**
 * The planes on their way on one of these legs, the one that lands first on top. Callsigns also fly other routes on some
 * days, so planes far from the leg are left out.
 */
export function onTheWay(planes, legs) {
  const found = new Map();
  for (const leg of legs) {
    const usual = new Set(leg.callsigns);
    for (const plane of planes) {
      if (!usual.has(plane.callsign) || found.has(plane.id)) continue;
      const progress = routeProgress({ origin: leg.from, destination: leg.to }, plane);
      if (progress) found.set(plane.id, { plane, leg, left: progress.left, landed: plane.onGround && progress.fraction > 0.5 });
    }
  }
  return [...found.values()].sort((a, b) => a.left - b.left);
}
