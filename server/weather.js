// Airport weather reports (METARs), and reports from pilots and warnings for them (PIREPs and SIGMETs), from the Aviation Weather Center.
import { createAviation } from './aviation.js';
import { createCache } from './shared.js';

const KEEP = 10 * 60_000; // airports report every 30 to 60 minutes
const RETRY = 60_000; // how long to keep an answer that is old or incomplete

const number = (v) => (typeof v === 'number' ? v : null);

// How much of the sky clouds cover, least first.
export const COVER = ['SKC', 'CLR', 'CAVOK', 'NSC', 'FEW', 'SCT', 'BKN', 'OVC', 'OVX'];

/** How high the lowest clouds are that cover most of the sky, in feet above the airport. In fog it is how far one can see up. */
export function ceilingOf(clouds, upwards) {
  const low = (clouds ?? []).filter(({ cover, base }) => COVER.indexOf(cover) >= COVER.indexOf('BKN') && base != null).map(({ base }) => base);
  if (number(upwards) !== null) low.push(upwards);
  return low.length ? Math.min(...low) : null;
}

export const toWeather = (m) => ({
  time: number(m.obsTime),
  temperature: number(m.temp),
  windFrom: number(m.wdir), // null when the direction keeps changing
  windSpeed: number(m.wspd),
  windGust: number(m.wgst),
  visibility: m.visib == null || m.visib === '' ? null : String(m.visib), // statute miles, like "3.11" or "6+"
  conditions: m.wxString ?? null, // codes, like "-RA BR"
  cloud: m.cover ?? null,
  ceiling: ceilingOf(m.clouds, m.vertVis),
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

// Pilots grade bumps and ice, like "LGT", "MOD-SEV" or "TRACE". A range counts as its stronger end.
const GRADES = [/TRACE|TRC|LGT|LIGHT/, /MOD/, /SEV|HVY/, /EXT/];
const grade = (...codes) => Math.max(0, ...codes.map((code) => GRADES.findLastIndex((words) => words.test(code ?? '')) + 1));

export function toReport(r) {
  const own = r.pirepType === 'AIREP'; // sent for a named flight, while the others only name the type of plane
  const bumps = grade(r.tbInt1, r.tbInt2);
  const layer = bumps ? [r.tbBas1, r.tbTop1] : [r.icgBas1, r.icgTop1]; // hundreds of feet, like the height
  const feet = (level) => (level > 0 ? level * 100 : null);
  const name = /^[A-Z0-9]{2,8}$/.test(r.acType ?? '') ? r.acType : null;
  return {
    at: [r.lon, r.lat], time: r.obsTime, height: feet(r.fltLvl), low: feet(layer[0]), high: feet(layer[1]),
    turbulence: bumps, ice: grade(r.icgInt1, r.icgInt2), flight: own ? name : null, type: own ? null : name,
  };
}

const newestStart = (list) => (list.length ? Math.max(...list.map((w) => w.validTimeFrom)) : null);

const OLD = 3 * 3600; // seconds after which a report says little about now

/**
 * Sorts airports by how good their weather is for landing, from a CSV file of reports with the newest first. The first
 * column is quoted and may hold commas. The others never do.
 */
export function toSky(csv, now) {
  const [head, ...lines] = csv.trim().split('\n');
  const names = head.split(',').slice(1);
  const [airport, time, category] = ['station_id', 'observation_time', 'flight_category'].map((name) => names.indexOf(name));
  const sky = { VFR: [], MVFR: [], IFR: [], LIFR: [] };
  const seen = new Set();
  for (const line of lines) {
    const values = line.slice(line.startsWith('"') ? line.indexOf('",') + 2 : line.indexOf(',') + 1).split(',');
    const code = values[airport];
    if (seen.has(code) || !/^[A-Z][A-Z0-9]{3}$/.test(code)) continue;
    seen.add(code);
    if (Object.hasOwn(sky, values[category]) && now - Date.parse(values[time]) / 1000 < OLD) sky[values[category]].push(code);
  }
  return sky;
}

export function createWeather({ now = Date.now, ...options } = {}) {
  const { ask, everyReport } = createAviation({ now, ...options });
  const cached = createCache(now);

  return {
    async getWeather(airport) {
      const { weather } = await cached(airport, ({ old }) => (old ? RETRY : KEEP), async () => {
        const { list: [report], old } = await ask('metar', { ids: airport }, ([m]) => m?.obsTime);
        return { weather: report ? toWeather(report) : null, old };
      });
      return { weather };
    },

    /** How good the weather for landing is at every airport that reports it. */
    getSky: () => cached('sky', KEEP, async () => ({ sky: toSky(await everyReport(), now() / 1000) })),

    /** Turbulence and ice that pilots met in the last two hours. */
    async getReports() {
      const { reports } = await cached('reports', ({ old }) => (old ? RETRY : KEEP), async () => {
        const { list, old } = await ask('pirep', { bbox: '-90,-180,90,180', age: 2, inten: 'lgt' }, (all) => (all.length ? Math.max(...all.map((r) => r.obsTime)) : null));
        const reports = list.filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon)).map(toReport).filter((r) => r.turbulence || r.ice);
        return { reports, old };
      });
      return { reports };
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
