// Sorts one plane's day, as adsb.lol keeps it, into the flights it made.
import { cleanCallsign } from './shared.js';

const METRES_PER_FOOT = 0.3048;
const MS_PER_KNOT = 0.514444;
const NEW_FLIGHT = 2; // the flag adsb.lol sets where it sees a new flight start
const TAXI = 20 * 60; // seconds on the ground before take-off and after landing that count as part of a flight
const GAP = 10 * 60; // seconds without a report in which a plane may have landed and left again
const HOP = 30; // seconds; no flight is shorter
const APART = 10; // seconds between two reports, which is plenty to draw a path

const round = (value, digits) => Number(value.toFixed(digits));

function toPoint([after, lat, lon, height, speed, , flags, , details], start) {
  const onGround = height === 'ground';
  return {
    time: Math.round(start + after), lat: round(lat, 5), lon: round(lon, 5),
    altitude: typeof height === 'number' ? Math.round(height * METRES_PER_FOOT) : null,
    speed: speed == null ? null : round(speed * MS_PER_KNOT, 1),
    onGround, callsign: cleanCallsign(details?.flight), marked: Boolean(flags & NEW_FLIGHT),
  };
}

/** Planes that slow down after landing can seem to be in the air again for a moment. They are not. */
function withoutHops(points) {
  points.forEach((p, i) => {
    if (p.onGround || !points[i - 1]?.onGround) return;
    let next = i;
    while (next < points.length && !points[next].onGround && points[next].time - p.time < HOP) next++;
    if (!points[next]?.onGround || points[next].time - p.time >= HOP) return;
    for (const hop of points.slice(i, next)) Object.assign(hop, { onGround: true, altitude: null });
  });
  return points;
}

const flew = (flight) => flight.points.some((p) => !p.onGround);

/** Leaves out the hours a plane stood parked. The first report after a landing stays, however late it comes. */
function withoutParking(points) {
  const leaves = points.find((p) => !p.onGround).time - TAXI;
  const last = points.findLastIndex((p) => !p.onGround);
  return points.filter((p, i) => p.time >= leaves && (i <= last + 1 || p.time <= points[last].time + TAXI));
}

/** Fewer reports where they come thick and fast. The first, the last and any touch of the ground stay. */
function thinned(points) {
  let last = null;
  return points.filter((p, i) => {
    const keep = !last || i === points.length - 1 || p.onGround !== last.onGround || p.time - last.time >= APART;
    if (keep) last = p;
    return keep;
  });
}

/** Takes one or more traces of the same plane, oldest first, and gives its flights, oldest first. */
export function flightsFrom(traces) {
  const reports = [];
  for (const { timestamp, trace } of traces) {
    for (const row of trace ?? []) {
      if (row[1] == null || row[2] == null) continue;
      const point = toPoint(row, timestamp);
      if (!(point.time <= reports.at(-1)?.time)) reports.push(point); // the traces overlap
    }
  }

  const flights = [];
  let flight = null;
  const begin = (points = []) => flights.push((flight = { callsign: '', points }));
  for (const point of withoutHops(reports)) {
    if (!flight) begin();
    const before = flight.points.at(-1);
    const tookOff = before?.onGround && !point.onGround;
    // Flights out of sight of any receiver land unseen, and then only the callsign tells them apart.
    const renamed = point.callsign && flight.callsign && point.callsign !== flight.callsign;
    if (flew(flight) && tookOff) {
      begin(flight.points.slice(flight.points.findLastIndex((p) => !p.onGround) + 1).filter((p) => p.time >= point.time - TAXI));
    } else if (flew(flight) && !point.onGround && (point.marked || renamed)) {
      // The new name can come a little after the plane was seen again.
      const { points, callsign } = flight;
      const seen = points.findLastIndex((p, i) => i && p.time - points[i - 1].time > GAP);
      begin(seen > points.findLastIndex((p) => p.callsign === callsign) ? points.splice(seen) : []);
    }
    if (point.callsign && !point.onGround) flight.callsign = point.callsign;
    flight.points.push(point);
  }
  return flights.filter(flew).map(({ callsign, points }) => ({
    callsign, path: thinned(withoutParking(points)).map(({ callsign: _, marked: __, ...point }) => point),
  }));
}
