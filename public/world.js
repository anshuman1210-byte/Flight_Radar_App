// Lists of planes from the whole world, shared by the page and the server. Each one costs a request or two of the
// free allowance, so only these can be asked for.
import { altitudeText, emergencyText } from './flight.js';
import { centreOf, distanceNm } from './geo.js';

const type = (code, name) => ({ name, paths: [`/type/${code}`], none: `No ${name} is in the air within reach right now.` });

export const LISTS = {
  emergency: { name: 'Emergency codes', paths: ['/sqk/7700', '/sqk/7600'], none: 'No plane is sending an emergency code right now.' },
  military: { name: 'Military aircraft', paths: ['/mil'], none: 'No military aircraft are in reach right now.' },
  A388: type('A388', 'Airbus A380'),
  B748: type('B748', 'Boeing 747-8'),
  B744: type('B744', 'Boeing 747-400'),
  MD11: type('MD11', 'McDonnell Douglas MD-11'),
  A124: type('A124', 'Antonov An-124'),
  A337: type('A337', 'Airbus Beluga XL'),
  BLCF: type('BLCF', 'Boeing Dreamlifter'),
};

const CLOSE = 250; // nautical miles

/** The city a plane is near, or null over oceans and other empty places. */
export function cityNear(airports, plane) {
  let best = null;
  let miles = CLOSE;
  for (const airport of airports) {
    if (!airport.large || Math.abs(airport.lat - plane.lat) > CLOSE / 60) continue; // skip the slower sums for faraway places
    const away = distanceNm(airport, plane);
    if (away < miles) [best, miles] = [airport, away];
  }
  return best && (best.city.split(/[(/]/)[0].trim() || best.name); // some come with the airport's own name after them
}

/** The planes of a list that are in the air, nearest to the middle of the map first, each with a few words about it. */
export function worldRows(list, aircraft, airports, view) {
  const middle = centreOf(view);
  return aircraft
    .filter((plane) => !plane.onGround)
    .map((plane) => ({ plane, miles: distanceNm(middle, plane) }))
    .sort((a, b) => a.miles - b.miles)
    .map(({ plane }) => {
      const what = list === 'emergency' ? emergencyText(plane)?.split(' code')[0] : list === 'military' ? plane.type : altitudeText(plane);
      const city = cityNear(airports, plane);
      return { plane, text: [what, city && `near ${city}`].filter(Boolean).join(', ') };
    });
}

const RARE = ['A388', 'B748', 'B744', 'MD11', 'A124'];
const AROUND = 2; // degrees around an airport

/** Where to look for a surprise, one after the other until there is one: lists of rare planes and faraway airports, mixed. */
export function surprises(airports, random = Math.random) {
  const large = airports.filter((airport) => airport.large);
  const any = (list) => list[Math.floor(random() * list.length)];
  const lists = Array.from({ length: 2 }, () => ({ path: '/api/world', query: { list: any(RARE) } }));
  const places = Array.from({ length: 2 }, () => {
    const { lat, lon } = any(large);
    return { path: '/api/aircraft', query: { south: lat - AROUND, north: lat + AROUND, west: Math.max(-180, lon - AROUND), east: Math.min(180, lon + AROUND) } };
  });
  return random() < 0.5 ? [lists[0], places[0], lists[1], places[1]] : [places[0], lists[0], places[1], lists[1]];
}

/** Any airline flight in the air that is not in `seen` yet, or undefined. */
export function surpriseOf(aircraft, seen, random = Math.random) {
  const flights = aircraft.filter(({ id, callsign, onGround }) => !onGround && !seen.has(id) && /^[A-Z]{3}\d/.test(callsign ?? ''));
  return flights[Math.floor(random() * flights.length)];
}
