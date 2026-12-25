// Pieces every data source needs: errors, caching and backing off.
export const USER_AGENT = 'flight-radar-app/0.2';

/** Aircraft that send no callsign fill the space with @ signs or blanks. */
export const cleanCallsign = (text) => (text ?? '').replaceAll('@', '').trim();

export class SourceError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/** Reuse fresh answers, and share one upstream call between simultaneous requests. */
export function createCache(now) {
  const entries = new Map();
  return function cached(key, ttl, load) {
    const hit = entries.get(key);
    if (hit && (hit.pending || hit.expires > now())) return hit.promise;
    const entry = { pending: true, expires: 0 };
    entry.promise = load().then(
      (value) => {
        entry.pending = false;
        entry.expires = now() + (typeof ttl === 'function' ? ttl(value) : ttl);
        return value;
      },
      (error) => {
        if (entries.get(key) === entry) entries.delete(key);
        throw error;
      },
    );
    entries.delete(key);
    entries.set(key, entry);
    if (entries.size > 100) entries.delete(entries.keys().next().value);
    return entry.promise;
  };
}

/** After a failure, refuse calls until it is worth asking the provider again. */
export function createGate(now) {
  let until = 0;
  let reason;
  return {
    check() {
      const wait = Math.ceil((until - now()) / 1000);
      if (wait > 0) throw new SourceError(reason.status, reason.message, wait);
    },
    close(status, message, seconds) {
      until = now() + seconds * 1000;
      reason = { status, message };
      return new SourceError(status, message, seconds);
    },
  };
}

/** For services that answer in JSON. Each reader has a gate of its own, as one failing says nothing about the others. */
export function createReader(fetch, now) {
  return (problem, isRight) => {
    const gate = createGate(now);
    return async (url) => {
      gate.check();
      try {
        const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) });
        const body = res.ok && (await res.json());
        if (isRight(body)) return body;
      } catch {} // no answer in time, or half of one
      throw gate.close(502, problem, 60);
    };
  };
}
