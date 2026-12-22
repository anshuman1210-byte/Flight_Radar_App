// OpenSky data source. To add another provider, return an object with the same
// getAircraft / getTrack methods and the same aircraft shape.
const API = 'https://opensky-network.org/api';
const TOKEN_URL =
  'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

export class SourceError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const area = (b) => (b.north - b.south) * (b.east - b.west);

export function creditCost(bbox) {
  const a = area(bbox);
  return a <= 25 ? 1 : a <= 100 ? 2 : a <= 400 ? 3 : 4;
}

/** Grow a view outward to a coarse grid, so small pans reuse the cached answer. */
export function snapBbox({ south, west, north, east }) {
  const span = Math.max(north - south, east - west);
  const step = span < 4 ? 0.5 : span < 12 ? 1 : span < 40 ? 5 : 10;
  const down = (v) => Math.floor(v / step) * step;
  const up = (v) => Math.ceil(v / step) * step;
  return {
    south: Math.max(-90, down(south)),
    west: Math.max(-180, down(west)),
    north: Math.min(90, up(north)),
    east: Math.min(180, up(east)),
  };
}

export function toAircraft(s) {
  return {
    id: s[0],
    callsign: (s[1] ?? '').trim(),
    country: s[2],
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
  const cache = new Map();
  const blockedUntil = new Map(); // OpenSky counts states and tracks separately
  let token = null;
  let tokenRequest = null;
  let remaining = null;

  async function send(url, options) {
    try {
      return await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) });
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
    const wait = Math.ceil(((blockedUntil.get(bucket) ?? 0) - now()) / 1000);
    if (wait > 0) throw new SourceError(429, "Today's OpenSky allowance is used up.", wait);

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
      blockedUntil.set(bucket, now() + seconds * 1000);
      if (bucket === 'states') remaining = 0;
      throw new SourceError(429, "Today's OpenSky allowance is used up.", seconds);
    }
    return res;
  }

  /** Reuse fresh answers, and share one upstream call between simultaneous requests. */
  function cached(key, ttl, load) {
    const hit = cache.get(key);
    if (hit && (hit.pending || hit.expires > now())) return hit.promise;
    const entry = { pending: true, expires: 0 };
    entry.promise = load().then(
      (value) => {
        entry.pending = false;
        entry.expires = now() + ttl;
        return value;
      },
      (error) => {
        if (cache.get(key) === entry) cache.delete(key);
        throw error;
      },
    );
    cache.delete(key);
    cache.set(key, entry);
    if (cache.size > 100) cache.delete(cache.keys().next().value);
    return entry.promise;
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
      return { ...data, bbox, creditsLeft: remaining, nextPoll: pollSeconds(cost) };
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
            .map(([time, lat, lon]) => ({ time, lat, lon })),
        };
      });
    },
  };
}
