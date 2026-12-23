// adsb.lol: open community data under ODbL 1.0. One request covers a circle of up to 250 nm.
import { centreOf, reachNm } from '../public/geo.js';
import { createCache, createGate, SourceError, USER_AGENT } from './shared.js';

const API = 'https://api.adsb.lol/v2';
// Radius in nautical miles, and the grid in degrees that circle centres snap to.
const CIRCLES = [[40, 0.1], [80, 0.2], [150, 0.4], [250, 0.5]];
const METRES_PER_FOOT = 0.3048;
const MS_PER_KNOT = 0.514444;

/** The smallest standard circle around a view, so people looking at one place share an answer. */
export function circleFor(view) {
  const mid = centreOf(view);
  let circle;
  for (const [radius, grid] of CIRCLES) {
    const snap = (v) => Number((Math.round(v / grid) * grid).toFixed(1));
    circle = { lat: snap(mid.lat), lon: snap(mid.lon), radius };
    if (reachNm(circle, view) <= radius) return circle;
  }
  return { ...circle, partial: true };
}

/** adsb.lol uses codes like A3; the app uses OpenSky's numbers for the same list. */
function category(code) {
  const [, group, digit] = /^([ABC])([1-7])$/.exec(code ?? '') ?? [];
  return group ? Number(digit) + { A: 1, B: 8, C: 15 }[group] : 0;
}

const scaled = (value, factor) => (typeof value === 'number' ? value * factor : null);

export function toAircraft(a, now) {
  const onGround = a.alt_baro === 'ground';
  return {
    id: a.hex,
    callsign: (a.flight ?? '').trim(),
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

  async function request(path) {
    gate.check();
    const key = activeKey;
    let res;
    try {
      res = await fetch(API + path, {
        headers: { 'User-Agent': USER_AGENT, ...(key && { 'x-api-key': key }) },
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw gate.close(502, 'adsb.lol could not be reached.', 60);
    }
    if (res.status === 401 && key) {
      // Free keys expire monthly. The keyless allowance is better than no planes at all.
      console.warn('adsb.lol refused the API key, so carrying on without it. Run "npm run set-key" to replace it.');
      activeKey = null;
      return request(path);
    }
    const left = res.headers.get('x-ratelimit-remaining');
    if (left !== null) remaining = Number(left);
    if (res.status === 429) {
      remaining = 0;
      const seconds = Number(res.headers.get('retry-after')) || 60;
      const wait = sharedAddress && !key ? Math.min(seconds, 300) : seconds;
      throw gate.close(429, 'The free flight data allowance is used up for now.', wait);
    }
    if (res.status >= 500) throw gate.close(502, `adsb.lol returned an error (${res.status}).`, 60);
    if (!res.ok) throw new SourceError(502, `adsb.lol returned an error (${res.status}).`);
    const body = await res.json();
    const time = body.now / 1000;
    return {
      time,
      aircraft: (body.ac ?? []).filter((a) => a.lat != null && a.lon != null).map((a) => toAircraft(a, time)),
    };
  }

  /** Every request costs the same, so only slow down as the daily allowance runs low. */
  function pollSeconds() {
    if (remaining === null || remaining >= 100) return 20;
    return remaining >= 40 ? 40 : 80;
  }

  return {
    async getAircraft(view) {
      const area = circleFor(view);
      const path = `/point/${area.lat}/${area.lon}/${area.radius}`;
      const data = await cached(path, () => (pollSeconds() - 1) * 1000, () => request(path));
      return { ...data, area, source: 'adsb.lol', nextPoll: pollSeconds() };
    },
    /** Exact callsigns only: adsb.lol has no partial search. */
    async findCallsign(callsign) {
      const path = `/callsign/${callsign}`;
      return (await cached(path, 15_000, () => request(path))).aircraft;
    },
  };
}
