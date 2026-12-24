// Airport weather reports (METARs) and warnings for pilots (SIGMETs), from the Aviation Weather Center.
import { createAviation } from './aviation.js';
import { createCache } from './shared.js';

const KEEP = 10 * 60_000; // airports report every 30 to 60 minutes
const RETRY = 60_000; // how long to keep an answer that is old or incomplete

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

/** Volcanoes come as "ERUPTION MT SEMERU" or just "FUEGO". */
const volcano = (text) => (text ?? '').replace(/^ERUPTION\s+/, '').replace(/^MT\s+/, '') || null;

export const toWarning = (w) => ({
  hazard: w.hazard ?? null, // a code, like "TURB"
  volcano: w.hazard === 'VA' ? volcano(w.qualifier) : null,
  low: number(w.base ?? w.altitudeLow1), // feet
  high: number(w.top ?? w.altitudeHi1),
  until: w.validTimeTo,
  // One area, or a list of them, each a ring of [longitude, latitude].
  areas: (Array.isArray(w.coords[0]) ? w.coords : [w.coords]).map((ring) => ring.map(({ lon, lat }) => [lon, lat])),
});

const newestStart = (list) => (list.length ? Math.max(...list.map((w) => w.validTimeFrom)) : null);

export function createWeather({ now = Date.now, ...options } = {}) {
  const ask = createAviation({ now, ...options });
  const cached = createCache(now);

  return {
    async getWeather(airport) {
      const { weather } = await cached(airport, ({ old }) => (old ? RETRY : KEEP), async () => {
        const { list: [report], old } = await ask('metar', { ids: airport }, ([m]) => m?.obsTime);
        return { weather: report ? toWeather(report) : null, old };
      });
      return { weather };
    },

    /** Storms, turbulence, ice and volcanic ash that pilots are being warned about right now. */
    async getWarnings() {
      const { warnings } = await cached('warnings', ({ complete }) => (complete ? KEEP : RETRY), async () => {
        // The United States has a list of its own.
        const answers = await Promise.allSettled(['isigmet', 'airsigmet'].map((kind) => ask(kind, {}, newestStart)));
        const good = answers.filter((a) => a.status === 'fulfilled').map((a) => a.value);
        if (!good.length) throw answers[0].reason;
        const time = now() / 1000;
        const current = good.flatMap(({ list }) => list).filter((w) => w.coords?.length && w.validTimeFrom <= time && w.validTimeTo > time);
        return { warnings: current.map(toWarning), complete: good.length === answers.length && !good.some(({ old }) => old) };
      });
      return { warnings };
    },
  };
}
