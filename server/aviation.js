// The US Aviation Weather Center: airport reports and flight warnings for the whole world, free and
// without a key. Its answers do not allow calls straight from a web page.
import { createGate, SourceError, USER_AGENT } from './shared.js';

const API = 'https://aviationweather.gov/api/data/';
const EVERY_REPORT = 'https://aviationweather.gov/data/cache/metars.cache.csv.gz'; // made anew each minute
// About 1 request in 20 stalls or fails, and most take well under a second. Asking again usually works.
const PATIENCE = [3_000, 4_000, 6_000];
// Its cache can hold on to an answer for hours, so ask past the cache when an answer is older than this.
const FRESH = 90 * 60;
const STEP = 10 * 60_000;

/** Some hosts pass the request on without our time limit, so also stop waiting here. */
function inTime(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(reject, ms, new Error('No answer in time'));
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

export function createAviation({ fetch = globalThis.fetch, now = Date.now, patience = PATIENCE } = {}) {
  const gate = createGate(now);

  /** One try. Gives nothing when it is worth another. */
  async function get(url, ms) {
    let res;
    try {
      res = await inTime(fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(ms) }), ms);
    } catch {
      return null;
    }
    if (res.status === 429) throw gate.close(502, 'The weather service is busy.', 60);
    if (res.status >= 500) return null;
    if (!res.ok) throw new SourceError(502, `The weather service returned an error (${res.status}).`);
    return res;
  }

  const silent = () => new SourceError(502, 'The weather service is not answering.', 15);

  /**
   * The answer from one of its lists, like "metar". `timeOf` says when an answer is from, in seconds, or gives nothing
   * when there is no telling. The newest of the tries wins, and `old` is set when even that is not fresh.
   */
  async function ask(kind, params, timeOf) {
    gate.check();
    let best = null;
    let query = { ...params, format: 'json' }; // the first try may use the cache, which is quick
    for (const ms of patience) {
      const url = `${API}${kind}?${new URLSearchParams(query)}`;
      // Naming the time makes a new address every ten minutes, so the cache cannot answer with an older one.
      query = { ...query, date: new Date(Math.ceil(now() / STEP) * STEP).toISOString().replace('.000', '') };
      const res = await get(url, ms);
      if (!res) continue;
      const list = res.status === 204 ? [] : await res.json();
      const time = timeOf(list) ?? null;
      const old = time !== null && now() / 1000 - time > FRESH;
      if (!best || time > best.time) best = { list, time, old };
      if (!old) break;
    }
    if (!best) throw silent();
    return best;
  }

  /** The newest reports of all airports, as the text of a CSV file. About 300 KB to download. */
  async function everyReport() {
    gate.check();
    for (const ms of patience) {
      const res = await get(EVERY_REPORT, ms);
      try {
        if (res) return await inTime(new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).text(), ms);
      } catch {} // cut off halfway
    }
    throw silent();
  }

  return { ask, everyReport };
}
