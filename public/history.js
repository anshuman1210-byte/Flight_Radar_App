// Everything this page has seen lately, so it can be replayed and drawn as a graph. Free sources do not
// offer past traffic, so this starts empty and is gone when the page closes.
import { project } from './flight.js';

const BRIDGE = 100; // seconds between two reports that still count as one flight path
const CARRY = 60; // seconds to keep a plane going after its last report

const between = (a, b, k) => (typeof a === 'number' && typeof b === 'number' ? a + (b - a) * k : (a ?? null));

/** The last item at or before a time, or -1. Items are in order of time. */
function lastBefore(points, time) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle].time <= time) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** Remembers up to `keep` seconds, or less when so many planes are in view that it would pass `limit` reports. */
export function createHistory({ keep = 3600, limit = 250_000 } = {}) {
  const seen = new Map(); // id -> { plane, points }
  let size = 0;
  let start = null;

  function forgetBefore(time) {
    start = Math.max(start, time);
    for (const [id, entry] of seen) {
      // Keep one report from before, so the plane is there from the first moment.
      const old = Math.max(0, lastBefore(entry.points, time));
      if (entry.points.at(-1).time < time) {
        size -= entry.points.length;
        seen.delete(id);
      } else if (old) {
        size -= old;
        entry.points.splice(0, old);
      }
    }
  }

  return {
    get start() {
      return start;
    },

    add(aircraft, now) {
      start ??= now;
      for (const plane of aircraft) {
        const { positionTime, lat, lon, altitude, speed, track, climb, onGround } = plane;
        const entry = seen.get(plane.id);
        if (entry && positionTime <= entry.points.at(-1).time) continue;
        const point = { time: positionTime, lat, lon, altitude, speed, track, climb, onGround };
        if (entry) {
          entry.plane = plane;
          entry.points.push(point);
        } else seen.set(plane.id, { plane, points: [point] });
        size++;
      }
      forgetBefore(now - keep);
      while (size > limit && now - start > 60) forgetBefore(start + (now - start) / 4);
    },

    /** One plane's reports, oldest first. */
    path: (id) => seen.get(id)?.points ?? [],

    /** The reports of every plane, one plane at a time. */
    *paths() {
      for (const { points } of seen.values()) yield points;
    },

    /** Every plane with its reports. */
    flights: () => seen.values(),

    /** Every plane as it was at a moment, by id. */
    at(time) {
      const then = new Map();
      for (const [id, { plane, points }] of seen) {
        const i = lastBefore(points, time);
        if (i < 0) continue;
        const a = points[i];
        const b = points[i + 1];
        let now;
        if (b && b.time - a.time <= BRIDGE && Math.abs(b.lon - a.lon) < 180) {
          const k = (time - a.time) / (b.time - a.time);
          now = {
            ...a, lat: between(a.lat, b.lat, k), lon: between(a.lon, b.lon, k),
            altitude: between(a.altitude, b.altitude, k), speed: between(a.speed, b.speed, k),
          };
        } else if (time - a.time <= CARRY) {
          const [lon, lat] = project({ ...a, positionTime: a.time }, time);
          now = { ...a, lon, lat };
        } else continue;
        // Nothing is left to work out: this is exactly where the plane was.
        then.set(id, { ...plane, ...now, instruments: null, gps: null, ease: null, still: true, positionTime: time, lastContact: a.time });
      }
      return then;
    },
  };
}
