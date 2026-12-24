// The US Federal Aviation Administration: tracks over the North Atlantic and delays at US airports, free and without a
// key. Its answers do not allow calls straight from a web page.
import { createCache, createGate, USER_AGENT } from './shared.js';

const TRACKS = 'https://nms.aim.faa.gov/datanat/nat.json';
const DELAYS = 'https://nasstatus.faa.gov/api/airport-events';
const PATIENCE = 10_000; // milliseconds
const KEEP_TRACKS = 15 * 60_000; // new ones come twice a day
const KEEP_DELAYS = 3 * 60_000;

const seconds = (text) => {
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? ms / 1000 : null;
};

const degrees = (text) => Number(text.slice(0, 2)) + Number(text.slice(2) || 0) / 60;

/** "54/50" is 54° north and 50° west, "5030/50" is half a degree further north, and anything else is a named point. */
function toPoint(text) {
  const [lat, lon] = text.split('/');
  return lon ? [-degrees(lon), degrees(lat)] : text;
}

const levels = (text, way) => (new RegExp(`^${way} LVLS ([\\d ]+)$`, 'm').exec(text)?.[1] ?? '').split(' ').filter(Boolean).map(Number);

/** Reads the tracks out of the messages that pilots get, leaving out those that are over. `now` is in seconds. */
export function toTracks(messages, now) {
  return messages.flatMap(({ condition_message: message, start_datetime: start, end_datetime: end }) => {
    const [from, until] = [seconds(start), seconds(end)];
    if (typeof message !== 'string' || !from || !until || until <= now) return [];
    const text = message.replaceAll('\r', '');
    // A track is a line like "R NEEKO 54/50 55/40 55/30 55/20 RESNO NETKI", with its heights in the lines below.
    const starts = [...text.matchAll(/^([A-Z]) ((?:[A-Z]{2,5} )*(?:\d{2,4}\/\d{2,4} ?){2,}(?: ?[A-Z]{2,5})*) *$/gm)];
    return starts.map(({ 1: name, 2: route, index }, i) => {
      const about = text.slice(index, starts[i + 1]?.index);
      return { name, from, until, points: route.trim().split(/ +/).map(toPoint), east: levels(about, 'EAST'), west: levels(about, 'WEST') };
    });
  });
}

/** "1 hour and 33 minutes" in minutes. */
function minutes(text) {
  const [hours, rest] = ['hour', 'minute'].map((unit) => Number(new RegExp(`(\\d+) ${unit}`).exec(text ?? '')?.[1] ?? 0));
  return hours * 60 + rest || null;
}

/** Sorts what the FAA announces by airport, leaving out what is over or has yet to begin. `now` is in seconds. */
export function toDelays(events, now) {
  const delays = {};
  for (const { airportId, airportClosure, groundStop, groundDelay, arrivalDelay, departureDelay, deicing } of events) {
    const late = (kind, { reason, arrivalDeparture: range, trend }) => (
      { kind, reason, least: minutes(range?.min), most: minutes(range?.max), trend: (range?.trend ?? trend)?.toLowerCase() });
    const during = (from, until, item) => ((seconds(from) ?? 0) <= now && (seconds(until) ?? Infinity) > now ? { ...item, until: seconds(until) } : null);
    const list = [
      // With a text, it is only closed to some, like small planes without a permit.
      airportClosure && !airportClosure.text && during(airportClosure.startTime, airportClosure.endTime, { kind: 'closed' }),
      groundStop && during(groundStop.startTime, groundStop.endTime, { kind: 'stopped', reason: groundStop.impactingCondition }),
      groundDelay && during(groundDelay.startTime, groundDelay.endTime, {
        kind: 'held', reason: groundDelay.impactingCondition, average: Math.round(groundDelay.avgDelay) || null, most: Math.round(groundDelay.maxDelay) || null,
      }),
      arrivalDelay && late('arrivals', arrivalDelay),
      departureDelay && late('departures', departureDelay),
      deicing && during(deicing.eventTime, deicing.expTime, { kind: 'deicing' }),
    ].filter(Boolean);
    if (list.length && /^[A-Z0-9]{3,4}$/.test(airportId)) delays[airportId] = list;
  }
  return delays;
}

export function createFaa({ fetch = globalThis.fetch, now = Date.now } = {}) {
  const cached = createCache(now);

  /** One service failing says nothing about the others, so each has a gate of its own. */
  function reader(url, what) {
    const gate = createGate(now);
    return async () => {
      gate.check();
      try {
        const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(PATIENCE) });
        const list = res.ok && (await res.json());
        if (Array.isArray(list)) return list;
      } catch {} // no answer in time, or half of one
      throw gate.close(502, `The FAA is not sending ${what} right now.`, 60);
    };
  }
  const readTracks = reader(TRACKS, 'the ocean tracks');
  const readDelays = reader(DELAYS, 'airport delays');

  return {
    async getTracks() {
      const messages = await cached('tracks', KEEP_TRACKS, readTracks);
      return { tracks: toTracks(messages, now() / 1000) };
    },
    async getDelays() {
      const events = await cached('delays', KEEP_DELAYS, readDelays);
      return { delays: toDelays(events, now() / 1000) };
    },
  };
}
