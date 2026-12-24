// The wind and temperature around a flying plane: as the plane measures them where it says so, and otherwise from
// Open-Meteo's worldwide forecast for the current hour.
import { temperatureText } from './airports.js';
import { compassPoint, distanceNm } from './geo.js';
import { pace } from './units.js';

const RAD = Math.PI / 180;
// The forecast comes at fixed air pressures, in hPa, from near the ground up.
const LEVELS = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100, 70, 50, 30];

/** Planes report their height as air pressure, using this standard table of pressure by height. */
export const pressureAt = (metres) =>
  metres < 11_000 ? 1013.25 * (1 - metres / 44_330.8) ** 5.2559 : 226.32 * Math.exp((11_000 - metres) / 6341.6);

/** The levels just below and above a height, and how far it is from the one towards the other. */
export function levelsAround(metres) {
  const pressure = Math.min(1000, Math.max(30, pressureAt(metres)));
  const above = Math.max(1, LEVELS.findIndex((level) => level <= pressure));
  const [low, high] = [LEVELS[above - 1], LEVELS[above]];
  return { low, high, share: Math.log(low / pressure) / Math.log(low / high) };
}

/** The forecast around a plane, or null when there is none. */
export async function findAir(plane) {
  const { low, high } = levelsAround(plane.altitude);
  const values = ['wind_speed', 'wind_direction', 'temperature'].flatMap((name) => [low, high].map((level) => `${name}_${level}hPa`));
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${plane.lat.toFixed(1)}&longitude=${plane.lon.toFixed(1)}&hourly=${values}&wind_speed_unit=ms&forecast_hours=1`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const { hourly } = await res.json();
    const [lowSpeed, highSpeed, lowFrom, highFrom, lowTemperature, highTemperature] = values.map((name) => hourly[name][0]);
    const report = {
      lat: plane.lat, lon: plane.lon, askedAt: Date.now(), low, high,
      below: { speed: lowSpeed, from: lowFrom, temperature: lowTemperature },
      above: { speed: highSpeed, from: highFrom, temperature: highTemperature },
    };
    return [report.below, report.above].every((level) => Object.values(level).every(Number.isFinite)) ? report : null;
  } catch {
    return null;
  }
}

/** Whether a plane has flown out of the forecast it has. */
export function needsAir(report, plane) {
  if (!report || Date.now() - report.askedAt > 30 * 60_000) return true;
  const { low } = levelsAround(plane.altitude);
  return low !== report.low || distanceNm(report, plane) > 60;
}

/** The air at a height between the two levels, and how much of the wind pushes the plane along. */
export function airAt({ low, high, below, above }, { altitude, track }) {
  const around = levelsAround(altitude);
  const share = around.low === low ? around.share : around.low < low ? 1 : 0;
  const mix = (a, b) => a + (b - a) * share;
  // Directions cannot be averaged, so split the wind into its parts towards the east and north first.
  const east = mix(...[below, above].map((w) => -w.speed * Math.sin(w.from * RAD)));
  const north = mix(...[below, above].map((w) => -w.speed * Math.cos(w.from * RAD)));
  return {
    speed: Math.hypot(east, north),
    from: (Math.atan2(-east, -north) / RAD + 360) % 360,
    along: track == null ? null : east * Math.sin(track * RAD) + north * Math.cos(track * RAD),
    temperature: mix(below.temperature, above.temperature),
  };
}

/** The air as the plane measures it, or null when it does not say. */
export function measuredAir({ instruments, track }) {
  if (!instruments?.wind) return null;
  const [speed, from] = instruments.wind;
  return { speed, from, along: track == null ? null : -speed * Math.cos((from - track) * RAD), temperature: instruments.outside ?? null };
}

export function airText({ speed, from, along, temperature }) {
  const wind = `${pace(speed)} from ${compassPoint(from)}`;
  const outside = temperature === null ? '' : `, ${temperatureText({ temperature })} outside`;
  if (speed < 3) return `Hardly any wind${outside}`;
  if (along === null || Math.abs(along) < speed * 0.3) return `Wind ${wind}${along === null ? '' : ', across the flight'}${outside}`;
  return `${along > 0 ? 'Tailwind' : 'Headwind'} of ${pace(Math.abs(along))} (wind ${wind})${outside}`;
}
