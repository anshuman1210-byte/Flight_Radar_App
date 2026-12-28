// OpenSky: covers areas of any size and has flight paths. Its live data is for research and
// non-commercial use.
import { cleanCallsign, createCache, createGate, SourceError, USER_AGENT } from './shared.js';

const API = 'https://opensky-network.org/api';
const TOKEN_URL =
  'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

const WORLD = { south: -90, west: -180, north: 90, east: 180 };
const area = (b) => (b.north - b.south) * (b.east - b.west);

export function creditCost(bbox) {
  const a = area(bbox);
  return a <= 25 ? 1 : a <= 100 ? 2 : a <= 400 ? 3 : 4;
}

/**
 * Grow a view outward to a coarse grid, so small pans reuse the cached answer. The widest views cost
 * the same as the whole world, so load all of it and scrolling needs nothing more.
 */
export function snapBbox({ south, west, north, east }) {
  const span = Math.max(north - south, east - west);
  const step = span < 4 ? 0.5 : span < 12 ? 1 : span < 40 ? 5 : 10;
  const down = (v) => Math.floor(v / step) * step;
  const up = (v) => Math.ceil(v / step) * step;
  const bbox = {
    south: Math.max(-90, down(south)),
    west: Math.max(-180, down(west)),
    north: Math.min(90, up(north)),
    east: Math.min(180, up(east)),
  };
  return creditCost(bbox) === creditCost(WORLD) ? { ...WORLD } : bbox;
}

export function toAircraft(s) {
  return {
    id: s[0],
    callsign: cleanCallsign(s[1]),
    registration: null,
    type: null,
    positionTime: s[3],
    lastContact: s[4],
    lon: s[5],
    lat: s[6],
    altitude: s[7] ?? s[13] ?? null, // metres
    onGround: s[8],
    speed: s[9], // m/s
    track: s[10], // degrees
    climb: s[11], // m/s
    squawk: s[14],
    category: s[17] ?? 0,
  };
}

export function createOpenSky({ clientId, clientSecret, fetch = globalThis.fetch, now = Date.now } = {}) {
  const authed = Boolean(clientId && clientSecret);
  const cached = createCache(now);
  const gates = { states: createGate(now), tracks: createGate(now) }; // counted separately by OpenSky
  let token = null;
  let tokenRequest = null;
  let remaining = null;

  async function send(url, { headers, ...options } = {}) {
    try {
      return await fetch(url, {
        ...options,
        redirect: 'manual', // the client secret would go along to wherever that leads
        headers: { 'User-Agent': USER_AGENT, ...headers },
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new SourceError(502, 'OpenSky could not be reached.');
    }
  }

  async function getToken() {
    if (token && token.expires > now()) return token.value;
    tokenRequest ??= (async () => {
      const res = await send(TOKEN_URL, {
        method: 'POST',
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret,
        }),
      });
      if (!res.ok) throw new SourceError(502, 'OpenSky rejected the client ID or secret in .env.');
      const body = await res.json();
      token = { value: body.access_token, expires: now() + (body.expires_in - 60) * 1000 };
      return token.value;
    })().finally(() => (tokenRequest = null));
    return tokenRequest;
  }

  async function request(bucket, path) {
    gates[bucket].check();
    const attempt = async () =>
      send(API + path, { headers: authed ? { Authorization: `Bearer ${await getToken()}` } : {} });
    let res = await attempt();
    if (res.status === 401 && authed) {
      token = null;
      res = await attempt();
    }
    if (bucket === 'states') {
      const left = res.headers.get('x-rate-limit-remaining');
      if (left !== null) remaining = Number(left);
    }
    if (res.status === 429) {
      const seconds = Number(res.headers.get('x-rate-limit-retry-after-seconds')) || 60;
      if (bucket === 'states') remaining = 0;
      throw gates[bucket].close(429, 'The free flight data allowance is used up for now.', seconds);
    }
    return res;
  }

  /** Slow down for costly views and when the daily allowance runs low. */
  function pollSeconds(cost) {
    if (authed) return remaining !== null && remaining < 200 ? 60 : Math.max(10, cost * 5);
    const base = Math.max(15, cost * 10);
    if (remaining === null || remaining >= 100) return base;
    return remaining >= 40 ? base * 2 : base * 4;
  }

  return {
    async getAircraft(view) {
      const bbox = snapBbox(view);
      const cost = creditCost(bbox);
      const query = new URLSearchParams({
        lamin: bbox.south, lomin: bbox.west, lamax: bbox.north, lomax: bbox.east, extended: 1,
      });
      const data = await cached(`states?${query}`, authed ? 5_000 : 10_000, async () => {
        const res = await request('states', `/states/all?${query}`);
        if (!res.ok) throw new SourceError(502, `OpenSky returned an error (${res.status}).`);
        const body = await res.json();
        return {
          time: body.time,
          aircraft: (body.states ?? []).filter((s) => s[5] != null && s[6] != null).map(toAircraft),
        };
      });
      return { ...data, area: bbox, source: 'OpenSky', nextPoll: pollSeconds(cost) };
    },

    getTrack(id) {
      return cached(`track/${id}`, 60_000, async () => {
        const res = await request('tracks', `/tracks/all?icao24=${id}&time=0`);
        if (res.status === 404) return { path: [] };
        if (!res.ok) throw new SourceError(502, `OpenSky returned an error (${res.status}).`);
        const body = await res.json();
        return {
          path: (body?.path ?? [])
            .filter((p) => p[1] != null && p[2] != null)
            .map(([time, lat, lon, altitude, , onGround]) => ({ time, lat, lon, altitude: onGround ? 0 : altitude ?? null })),
        };
      });
    },
  };
}
