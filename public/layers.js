// Extra map layers: satellite photos, clouds, rain radar, weather warnings, and the side of the Earth where it is night.
import { feetText } from './units.js';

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

const CLOUDS = 'https://view.eumetsat.int/geoserver/mumi/worldcloudmap_ir108/ows?service=WMS&version=1.3.0';

/** When the newest worldwide cloud picture was taken, like 2026-12-24T03:00:00Z. There is one every three hours. */
export async function latestClouds() {
  const res = await fetch(`${CLOUDS}&request=GetCapabilities`, { signal: AbortSignal.timeout(15_000) });
  const taken = /<Dimension name="time" default="([\dTZ:.-]+)"/.exec(await res.text())?.[1];
  if (!res.ok || !taken) throw new Error('No cloud picture');
  return taken;
}

/** The address of a cloud picture's tiles, for the `cloudTile` loader. `shade` is a key of SHADES. */
export const cloudTiles = (taken, shade) =>
  `clouds://${shade}/${CLOUDS}&request=GetMap&layers=worldcloudmap_ir108&styles=&format=image/png&transparent=true&crs=EPSG:3857&width=512&height=512&time=${taken}&bbox={bbox-epsg-3857}`;

export const SHADES = { light: [255, 255, 255], dark: [84, 102, 134] };
const CLEAR = 115; // brightness of the satellite picture up to which there is no cloud
const SOLID = 225; // and from which it is thick

/**
 * The satellite sees heat, so cold cloud tops are bright and warm ground is dark. This turns brightness into
 * how solid a cloud looks, in one colour, changing the pixels in place.
 */
export function toClouds(pixels, [red, green, blue]) {
  for (let i = 0; i < pixels.length; i += 4) {
    const cover = Math.min(1, Math.max(0, (pixels[i] - CLEAR) / (SOLID - CLEAR)));
    pixels[i] = red;
    pixels[i + 1] = green;
    pixels[i + 2] = blue;
    pixels[i + 3] *= cover;
  }
  return pixels;
}

/** Loads one tile for the map. */
export async function cloudTile({ url }, { signal }) {
  const [, shade, address] = /^clouds:\/\/(\w+)\/(.+)$/.exec(url);
  const res = await fetch(address, { signal });
  if (!res.ok) throw new Error(`EUMETSAT returned an error (${res.status}).`);
  const picture = await createImageBitmap(await res.blob());
  const canvas = new OffscreenCanvas(picture.width, picture.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(picture, 0, 0);
  const image = ctx.getImageData(0, 0, picture.width, picture.height);
  toClouds(image.data, SHADES[shade]);
  return { data: await createImageBitmap(image) };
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
  if (high == null) return low ? `Above ${feetText(low)}` : 'Height not given';
  return low ? `${feetText(low)} to ${feetText(high)}` : `Up to ${feetText(high)}`;
}

/** Warnings as map shapes. `index` leads back to the warning. */
export const warningShapes = (warnings) => warnings.map((w, index) => ({
  type: 'Feature',
  properties: { index, title: warningTitle(w) },
  geometry: { type: 'MultiPolygon', coordinates: w.areas.map((ring) => [ring]) },
}));

/** Like "18,000 ft to 42,000 ft", or "From the freezing level up to 26,000 ft". */
export const usAreaHeights = ({ low, high }) => (low === 'ice' ? `From the freezing level up to ${feetText(high)}` : warningHeights({ low, high }));

/** Areas of ice and turbulence over the US as map shapes. `index` leads back to the area. */
export const usAreaShapes = (areas) => areas.map(({ kind, ring }, index) => ({
  type: 'Feature',
  properties: { index, kind, title: kind === 'ice' ? 'Ice' : 'Turbulence' },
  geometry: { type: 'Polygon', coordinates: [ring] },
}));

/** Charts that pilots use, from the FAA. They only cover the US, and each only comes at some zooms. */
export const CHARTS = {
  high: { name: 'High-altitude routes', service: 'IFR_High', from: 5, to: 9 },
  low: { name: 'Low-altitude routes', service: 'IFR_AreaLow', from: 7, to: 12 },
  visual: { name: 'Visual flying', service: 'VFR_Sectional', from: 8, to: 12 },
};
const CHARTED = [-180, 12, -52, 72]; // from Alaska to Puerto Rico

export const chartSource = ({ service, from, to }) => ({
  type: 'raster', tileSize: 256, minzoom: from, maxzoom: to, bounds: CHARTED,
  tiles: [`charts://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`],
  attribution: 'Charts: <a href="https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/" target="_blank" rel="noopener">FAA</a>',
});

const BLANK = 2500; // bytes, as tiles without any chart are plain white and very small

/** Loads one tile of a chart. Blank ones come out clear, so that the map shows there. */
export async function chartTile({ url }, { signal }) {
  const res = await fetch(url.replace(/^charts:/, 'https:'), { signal });
  if (!res.ok) throw new Error(`The FAA returned an error (${res.status}).`);
  const picture = await res.blob();
  return { data: await createImageBitmap(picture.size < BLANK ? new ImageData(1, 1) : picture) };
}

/** What to do to see a chart, or '' when it shows. */
export function chartHint({ from }, { zoom, lat, lon }) {
  const [west, south, east, north] = CHARTED;
  if (!(lon >= west && lon <= east && lat >= south && lat <= north)) return 'Move the map to the US to see it.';
  return zoom < from - 1 ? 'Zoom in to see it.' : 'Not for navigation.';
}
