// Extra map layers: satellite photos, rain radar, weather warnings, and the side of the Earth where it is night.
const RAD = Math.PI / 180;

/** Cloudless photos of the whole Earth. The 2017 set only covers Europe, and later ones are not for commercial use. */
export const PHOTOS = {
  type: 'raster',
  tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],
  tileSize: 256,
  maxzoom: 13,
  attribution: '<a href="https://cloudless.eox.at">EOxCloudless</a> by EOX (contains modified Copernicus Sentinel data 2016, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)',
};

/** There are no close-up photos of open sea, so this colour from the wider ones fills in. */
export const PHOTO_SEA = '#12213b';

/** The latest worldwide radar picture from RainViewer. A new one comes every ten minutes. */
export async function latestRain() {
  const res = await fetch('https://api.rainviewer.com/public/weather-maps.json', { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`RainViewer returned an error (${res.status}).`);
  const { host, radar } = await res.json();
  const { path } = radar.past.at(-1);
  // 512 is the picture size, 2 the only colour scheme, and 1_1 smooths it and marks snow.
  return `${host}${path}/512/{z}/{x}/{y}/2/1_1.png`;
}

/** Where the sun is straight overhead, good to a fraction of a degree. `ms` is a time like Date.now(). */
export function sunAt(ms) {
  const days = ms / 86_400_000 - 10_957.5; // since noon on 1 January 2000
  const anomaly = (357.529 + 0.98560028 * days) * RAD;
  const longitude = (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = 23.439 * RAD;
  const lat = Math.asin(Math.sin(tilt) * Math.sin(longitude)) / RAD;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude)) / RAD;
  const turned = (18.697374558 + 24.06570982441908 * days) * 15;
  return { lat, lon: ((((ascension - turned) % 360) + 540) % 360) - 180 };
}

/** The outline of the night side, as a ring of [longitude, latitude]. */
export function nightRing(ms) {
  const sun = sunAt(ms);
  const tilt = Math.tan((Math.abs(sun.lat) < 0.01 ? 0.01 : sun.lat) * RAD);
  const pole = tilt > 0 ? -90 : 90; // the pole that is dark all day
  const ring = [];
  for (let lon = -180; lon <= 180; lon += 2) ring.push([lon, Math.atan(-Math.cos((lon - sun.lon) * RAD) / tilt) / RAD]);
  ring.push([180, pole], [-180, pole], ring[0]);
  return ring;
}

const HAZARDS = {
  TS: 'Thunderstorms', CONVECTIVE: 'Thunderstorms', TURB: 'Severe turbulence', ICE: 'Severe icing', MTW: 'Strong mountain waves',
  VA: 'Volcanic ash', TC: 'Tropical cyclone', DS: 'Dust storm', SS: 'Sandstorm', RDOACT: 'Radioactive cloud',
};
const properName = (text) => text.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (start) => start.toUpperCase());

export const warningTitle = ({ hazard, volcano }) =>
  (HAZARDS[hazard] ?? 'Dangerous weather') + (volcano ? ` from ${properName(volcano)}` : '');

export function warningHeights({ low, high }) {
  const feet = (n) => `${n.toLocaleString('en-US')} ft`;
  if (high == null) return low ? `Above ${feet(low)}` : 'Height not given';
  return low ? `${feet(low)} to ${feet(high)}` : `Up to ${feet(high)}`;
}

/** Warnings as map shapes. `index` leads back to the warning. */
export const warningShapes = (warnings) => warnings.map((w, index) => ({
  type: 'Feature',
  properties: { index, title: warningTitle(w) },
  geometry: { type: 'MultiPolygon', coordinates: w.areas.map((ring) => [ring]) },
}));
