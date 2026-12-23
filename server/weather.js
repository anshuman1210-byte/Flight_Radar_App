// Airport weather reports (METARs) from the US Aviation Weather Center. Free, no key, 100 requests a minute.
// Browsers are not allowed to call it directly, so the server does.
import { createCache, createGate, SourceError, USER_AGENT } from './shared.js';

const API = 'https://aviationweather.gov/api/data/metar';
const KEEP = 10 * 60_000; // airports report every 30 to 60 minutes
// About 1 request in 20 stalls or fails, and most take well under a second. Asking again usually works.
const PATIENCE = [3_000, 4_000, 6_000];

const number = (v) => (typeof v === 'number' ? v : null);

export const toWeather = (m) => ({
  time: number(m.obsTime),
  temperature: number(m.temp),
  windFrom: number(m.wdir), // null when the direction keeps changing
  windSpeed: number(m.wspd),
  windGust: number(m.wgst),
  visibility: m.visib == null || m.visib === '' ? null : String(m.visib), // statute miles, like "3.11" or "6+"
  conditions: m.wxString ?? null, // codes, like "-RA BR"
  cloud: m.cover ?? null,
});

/** Fails after `ms`, even where the request itself cannot be cancelled. */
async function inTime(promise, ms) {
  let timer;
  const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('Too slow')), ms)));
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

export function createWeather({ fetch = globalThis.fetch, now = Date.now, patience = PATIENCE } = {}) {
  const cached = createCache(now);
  const gate = createGate(now);

  async function ask(airport) {
    for (const ms of patience) {
      try {
        const options = { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(ms) };
        const res = await inTime(fetch(`${API}?ids=${airport}&format=json`, options), ms);
        if (res.status < 500) return res;
      } catch {}
    }
    throw new SourceError(502, 'The weather service is not answering.', 15);
  }

  async function request(airport) {
    gate.check();
    const res = await ask(airport);
    if (res.status === 204) return { weather: null };
    if (res.status === 429) throw gate.close(502, 'The weather service is busy.', 60);
    if (!res.ok) throw new SourceError(502, `The weather service returned an error (${res.status}).`);
    const [report] = await res.json();
    return { weather: report ? toWeather(report) : null };
  }

  return (airport) => cached(airport, KEEP, () => request(airport));
}
