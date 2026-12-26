// Forecasts from the Aviation Weather Center: for airports (TAFs), and areas of ice and turbulence over the US (G-AIRMETs).
import { createAviation } from './aviation.js';
import { createCache } from './shared.js';

const KEEP = 20 * 60_000;
const RETRY = 2 * 60_000; // how long to keep an answer that may be out of date
const ROUND = 5.5 * 3600; // seconds between new forecasts, more or less. Answers count as old some time after it

const number = (v) => (typeof v === 'number' ? v : null);
const COVER = ['SKC', 'CLR', 'CAVOK', 'NSC', 'FEW', 'SCT', 'BKN', 'OVC', 'OVX'];

/** One stretch of an airport's forecast, in the same words as a report from it. Leaves out what it says nothing about. */
function toPart(f) {
  const clouds = (f.clouds ?? []).filter(({ cover }) => COVER.includes(cover));
  const low = clouds.filter(({ cover, base }) => COVER.indexOf(cover) >= COVER.indexOf('BKN') && base != null).map(({ base }) => base);
  if (number(f.vertVis) !== null) low.push(f.vertVis);
  return {
    from: f.timeFrom, until: f.timeTo,
    maybe: /TEMPO|PROB|INTER/.test(f.fcstChange ?? '') || number(f.probability) !== null, // only at times, or only perhaps
    chance: number(f.probability),
    ...(f.wspd != null && { windFrom: number(f.wdir), windSpeed: number(f.wspd), windGust: number(f.wgst) }),
    ...(f.visib != null && f.visib !== '' && { visibility: String(f.visib) }),
    // Weather ends with the code NSW, or when only a new visibility is given.
    ...((f.wxString || f.visib != null) && { conditions: f.wxString && f.wxString !== 'NSW' ? f.wxString : null }),
    ...(clouds.length && { cloud: clouds.reduce((most, { cover }) => (COVER.indexOf(cover) > COVER.indexOf(most) ? cover : most), 'SKC'), ceiling: low.length ? Math.min(...low) : null }),
  };
}

export const toForecast = (t) => ({
  issued: Date.parse(t.issueTime) / 1000,
  parts: t.fcsts.filter((f) => f.timeFrom < f.timeTo).map(toPart),
});

const KINDS = { ICE: 'ice', 'TURB-HI': 'turbulence', 'TURB-LO': 'turbulence' };

/** An area with moderate ice or turbulence. Heights are in feet, and `low` is "ice" where it begins at the freezing level. */
export const toUsArea = (a) => ({
  kind: KINDS[a.hazard], time: Date.parse(a.validTime) / 1000,
  low: a.base === 'FZL' ? 'ice' : a.base === 'SFC' ? 0 : Number(a.base) * 100,
  high: Number(a.top) * 100,
  ring: a.coords.map(({ lon, lat }) => [Number(lon), Number(lat)]),
});

export function createForecasts({ now = Date.now, ...options } = {}) {
  const { ask } = createAviation({ now, ...options });
  const cached = createCache(now);
  const keep = ({ old }) => (old ? RETRY : KEEP);

  return {
    /** What an airport's weather will be like for the next day or so, or null for the many that have no forecast. */
    async getForecast(airport) {
      const { forecast } = await cached(`forecast/${airport}`, keep, async () => {
        const { list: [report], old } = await ask('taf', { ids: airport }, ([t]) => t && Math.min(now() / 1000, Date.parse(t.issueTime) / 1000 + ROUND));
        return { forecast: report?.fcsts?.length ? toForecast(report) : null, old };
      });
      return { forecast };
    },

    /** Where forecasters expect moderate ice or turbulence over the US about now. */
    async getUsAreas() {
      const { areas } = await cached('us-areas', keep, async () => {
        const { list, old } = await ask('gairmet', {}, (all) => (all.length ? Math.min(now() / 1000, Math.max(...all.map((a) => a.issueTime)) + ROUND) : null));
        const areas = list.filter((a) => KINDS[a.hazard] && a.geom === 'AREA' && a.coords?.length > 2).map(toUsArea);
        return { areas: areas.filter((a) => a.high > 0 && a.ring.flat().every(Number.isFinite)), old };
      });
      return { areas };
    },
  };
}
