// Winds at the heights planes fly, over the whole map, from Open-Meteo's worldwide forecast for the current hour.
import { feetText, unitsNow } from './units.js';

// The forecast comes at fixed air pressures, which planes also use to tell their height.
export const HEIGHTS = [[850, 5000], [700, 10_000], [500, 18_000], [300, 30_000], [250, 34_000], [200, 39_000]];
export const heightName = (level) => feetText(HEIGHTS.find(([pressure]) => pressure === Number(level))[1]);

const STEPS = [0.5, 1, 2, 3, 4, 6, 10, 15, 20, 30]; // degrees between arrows
const APART = 90; // pixels between arrows, at least
const MOST = 180; // places to ask for at once, as each counts as one request

/** The places on a map view that get an arrow. They stay the same while the map moves, so few new ones are needed. */
export function windGrid({ south, west, north, east }, width) {
  const step = STEPS.find((degrees) => degrees >= (APART * (east - west)) / width) ?? STEPS.at(-1);
  const places = [];
  for (let lat = Math.ceil(Math.max(south, -80) / step) * step; lat <= Math.min(north, 80); lat += step) {
    for (let lon = Math.ceil(west / step) * step; lon <= Math.min(east, west + 359.9); lon += step) places.push([lat, lon]);
  }
  return places.slice(0, MOST);
}

const around = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

export function createWinds({ fetch = (...args) => globalThis.fetch(...args), now = Date.now } = {}) {
  const known = new Map(); // "level lat lon" -> [speed, from]
  let hour = null;
  let again = 0; // when to ask next after a failure

  async function ask(level, places) {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: places.map(([lat]) => lat).join(), longitude: places.map(([, lon]) => around(lon)).join(),
      hourly: `wind_speed_${level}hPa,wind_direction_${level}hPa`, wind_speed_unit: 'ms', forecast_hours: 1,
    });
    const res = await fetch(url.href.replaceAll('%2C', ','), { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error('No winds');
    const answers = [await res.json()].flat(); // a single place comes without a list
    return answers.map(({ hourly }) => [hourly[`wind_speed_${level}hPa`][0], hourly[`wind_direction_${level}hPa`][0]]);
  }

  /** The wind at each place as { lat, lon, speed, from }, asking only for what is not known yet. */
  return async function windsAt(level, places) {
    const current = Math.floor(now() / 3_600_000);
    if (current !== hour) known.clear();
    hour = current;
    const key = ([lat, lon]) => `${level} ${lat} ${around(lon)}`;
    const missing = [...new Map(places.map((place) => [key(place), place])).entries()].filter(([id]) => !known.has(id));
    if (missing.length) {
      if (now() < again) throw new Error('Too soon after a failure');
      try {
        const answers = await ask(level, missing.map(([, place]) => place));
        missing.forEach(([id], i) => answers[i]?.every(Number.isFinite) && known.set(id, answers[i]));
      } catch (error) {
        again = now() + 60_000;
        throw error;
      }
    }
    return places.filter((place) => known.has(key(place))).map((place) => {
      const [speed, from] = known.get(key(place));
      return { lat: place[0], lon: place[1], speed, from };
    });
  };
}

/** Arrows point where the wind blows to, and are bigger the stronger it is. */
export const windShapes = (winds) => winds.map(({ lat, lon, speed, from }) => ({
  type: 'Feature',
  properties: { to: (from + 180) % 360, size: Math.min(1.25, 0.5 + speed / 80), text: String(Math.round(speed * unitsNow().perMs)) },
  geometry: { type: 'Point', coordinates: [lon, lat] },
}));
