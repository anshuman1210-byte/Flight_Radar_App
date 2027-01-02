// adsb.lol: open community data under ODbL 1.0. One request covers a circle of up to 250 nm.
import { circleFor } from '../public/geo.js';
import { LISTS } from '../public/world.js';
import { cleanCallsign, createCache, createGate, SourceError, USER_AGENT } from './shared.js';
import { flightsFrom } from './trace.js';

const API = 'https://api.adsb.lol';
const LOW = 100; // requests left for the day at which only the live map may still ask
const BURST = 5 * 60; // a wait in seconds this short means too many requests at once, not a used-up day
const LATE = 5 * 60; // seconds a plane's whole trace may lag before its recent one is worth asking for too
const METRES_PER_FOOT = 0.3048;
const MS_PER_KNOT = 0.514444;

/** adsb.lol uses codes like A3; the app uses OpenSky's numbers for the same list. */
function category(code) {
  const [, group, digit] = /^([ABC])([1-7])$/.exec(code ?? '') ?? [];
  return group ? Number(digit) + { A: 1, B: 8, C: 15 }[group] : 0;
}

const scaled = (value, factor) => (typeof value === 'number' ? value * factor : null);

const tidy = (value, digits) => (typeof value === 'number' ? Number(value.toFixed(digits)) : undefined);

/** What newer planes also send about their instruments. Leaves out whatever is missing, or gives nothing at all. */
function instruments(a) {
  const { nav_altitude_mcp: panel, nav_altitude_fms: computer, mach, ias, ws, wd, oat } = a;
  const known = Object.entries({
    set: tidy(scaled(panel ?? computer, METRES_PER_FOOT), 0),
    mach: tidy(mach, 2),
    airspeed: tidy(scaled(ias, MS_PER_KNOT), 1),
    wind: typeof ws === 'number' && typeof wd === 'number' ? [tidy(ws * MS_PER_KNOT, 1), wd] : undefined,
    outside: tidy(oat, 0),
  }).filter(([, value]) => value !== undefined);
  return known.length && a.alt_baro !== 'ground' ? { instruments: Object.fromEntries(known) } : null;
}

const SURE = 8; // the accuracy grade that means a position good to about 90 metres

/** Whether a plane's GPS works. Only newer planes say how sure they are of their position. */
function gps(a) {
  if (a.gpsOkBefore != null) return { gps: 'bad' }; // it stopped sending a position it had before
  if (!a.type?.startsWith('adsb') || typeof a.nac_p !== 'number') return null;
  return { gps: a.nac_p < SURE ? 'bad' : 'good' };
}

export function toAircraft(a, now) {
  const onGround = a.alt_baro === 'ground';
  return {
    id: a.hex,
    callsign: cleanCallsign(a.flight),
    registration: a.r ?? null,
    type: a.t ?? null,
    positionTime: now - (a.seen_pos ?? 0),
    lastContact: now - (a.seen ?? 0),
    lon: a.lon,
    lat: a.lat,
    altitude: onGround ? null : scaled(a.alt_baro ?? a.alt_geom, METRES_PER_FOOT),
    onGround,
    speed: scaled(a.gs, MS_PER_KNOT),
    track: a.track ?? a.true_heading ?? null,
    climb: scaled(a.baro_rate ?? a.geom_rate, METRES_PER_FOOT / 60),
    squawk: a.squawk ?? null,
    category: category(a.category),
    ...instruments(a),
    ...gps(a),
  };
}

/**
 * Set `sharedAddress` when requests leave from addresses used by other people too. One address being
 * over its limit then says little about the next, so check back sooner than the daily reset.
 */
export function createAdsbLol({ apiKey, sharedAddress = false, fetch = globalThis.fetch, now = Date.now } = {}) {
  const cached = createCache(now);
  const gate = createGate(now);
  let remaining = null;
  let activeKey = apiKey;

  /** With `extra`, a failure says nothing about the live map, so that carries on. Gives null where there is no answer. */
  async function download(path, extra = false) {
    gate.check();
    if (extra && remaining !== null && remaining < LOW) throw new SourceError(429, 'The free flight data for today is nearly used up, so the rest is kept for the map.', 3600);
    const failed = (message) => (extra ? new SourceError(502, message, 60) : gate.close(502, message, 60));
    const key = activeKey;
    let res;
    try {
      res = await fetch(API + path, {
        headers: { 'User-Agent': USER_AGENT, ...(key && { 'x-api-key': key }) },
        redirect: 'manual', // the key would go along to wherever that leads
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw failed('adsb.lol could not be reached.');
    }
    if ((res.status === 401 || res.status === 403) && key) {
      // Keys expire, and adsb.lol refuses anonymous ones from Cloudflare. The keyless allowance is
      // better than no planes at all.
      const reason = (await res.text()).replaceAll(key, '(key)').slice(0, 200).trim();
      console.warn(`adsb.lol refused the API key (${reason}), so carrying on without it. Run "npm run set-key" to replace it.`);
      activeKey = null;
      return download(path, extra);
    }
    const left = res.headers.get('x-ratelimit-remaining');
    if (left !== null) remaining = Number(left);
    if (res.status === 429) {
      const seconds = Number(res.headers.get('retry-after')) || 60;
      // Asking a lot in one go is refused too, but only for a moment.
      if (seconds <= BURST) throw gate.close(429, 'Too many requests at once for the free flight data.', seconds);
      remaining = 0;
      const wait = sharedAddress && !key ? Math.min(seconds, 300) : seconds;
      throw gate.close(429, 'The free flight data allowance is used up for now.', wait);
    }
    if (res.status === 404 && extra) return null;
    if (res.status >= 500) throw failed(`adsb.lol returned an error (${res.status}).`);
    if (!res.ok) throw new SourceError(502, `adsb.lol returned an error (${res.status}).`);
    return res.json();
  }

  async function request(path, extra) {
    const body = (await download(`/v2${path}`, extra)) ?? { now: now() };
    const time = body.now / 1000;
    return {
      time,
      aircraft: (body.ac ?? []).filter((a) => a.lat != null && a.lon != null).map((a) => toAircraft(a, time)),
    };
  }

  /** Every request costs the same, so only slow down as the daily allowance runs low. */
  function pollSeconds() {
    if (remaining === null || remaining >= LOW) return 20;
    return remaining >= 40 ? 40 : 80;
  }

  return {
    async getAircraft(view) {
      const area = circleFor(view);
      const path = `/point/${area.lat}/${area.lon}/${area.radius}`;
      const data = await cached(path, () => (pollSeconds() - 1) * 1000, () => request(path));
      return { ...data, area, source: 'adsb.lol', nextPoll: pollSeconds() };
    },
    /** Exact callsigns only: adsb.lol has no partial search. Several together cost one request. */
    async findCallsigns(callsigns) {
      const path = `/callsign/${callsigns.join(',')}`;
      return (await cached(path, 15_000, () => request(path))).aircraft;
    },
    /** Planes picked one by one, wherever they are. Together they cost one request. */
    /** Which of many callsigns are in the air or on the ground right now. They all fit in one request. */
    getFlights(callsigns) {
      const path = `/callsign/${[...new Set(callsigns)].sort().join(',')}`;
      return cached(path, 60_000, () => request(path, true));
    },
    getPlanes(ids) {
      const path = `/hex/${[...new Set(ids)].sort().join(',')}`;
      return cached(path, 50_000, () => request(path, true));
    },
    /** One of the lists in public/world.js. Planes that send no position are left out. */
    getWorld(list) {
      return cached(`world/${list}`, 2 * 60_000, async () => {
        const answers = await Promise.all(LISTS[list].paths.map((path) => request(path, true)));
        return { time: answers[0].time, aircraft: answers.flatMap((answer) => answer.aircraft) };
      });
    },
    /** The plane with this registration, while it is on air. */
    getRegistered(registration) {
      return cached(`reg/${registration}`, 50_000, () => request(`/reg/${registration}`, true));
    },
    /** What one plane did in the past day: the flight it is on, the ones before, and when it was built where known. */
    getTrack(id) {
      const keep = ({ partial }) => (partial ? 15_000 : 5 * 60_000);
      return cached(`track/${id}`, keep, async () => {
        const full = await download(`/1/trace/full/${id}`, true);
        if (!full) return { path: [], earlier: [] };
        const end = full.timestamp + (full.trace?.at(-1)?.[0] ?? 0);
        const late = now() / 1000 - end > LATE;
        let partial = false; // without the last minutes, the rest is still worth having
        const recent = late ? await download(`/1/trace/recent/${id}`, true).catch(() => void (partial = true)) : null;
        const flights = flightsFrom([full, recent].filter(Boolean));
        const last = flights.pop();
        return { path: last?.path ?? [], callsign: last?.callsign ?? '', earlier: flights.slice(-6), registration: full.r ?? null, type: full.t ?? null, model: full.desc ?? null, built: Number(full.year) || null, partial };
      });
    },
  };
}
