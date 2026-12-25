// Views of the map kept under a name, on this device only, and links that open one.
const KEY = 'places';
const MOST = 30;

const tidy = (text) => text.replace(/\s+/g, ' ').trim().slice(0, 40);
const same = (a) => (b) => a.toUpperCase() === b.name.toUpperCase();

const isView = ({ lat, lon, zoom }) => [lat, lon, zoom].every(Number.isFinite) && Math.abs(lat) <= 86 && Math.abs(lon) <= 180 && zoom >= 0 && zoom <= 22;
const isPlace = (place) => Boolean(place && typeof place.name === 'string' && tidy(place.name) && isView(place));

export function readPlaces(storage) {
  try {
    const list = JSON.parse(storage.getItem(KEY));
    return Array.isArray(list) ? list.filter(isPlace) : [];
  } catch {
    return [];
  }
}

function keep(storage, list) {
  try {
    storage.setItem(KEY, JSON.stringify(list.slice(0, MOST)));
  } catch {} // private windows may not allow saving
  return readPlaces(storage);
}

/** Puts a view first in the list, in place of one with the same name. Returns the list as it is now. */
export function savePlace(storage, { name, lat, lon, zoom }) {
  const place = { name: tidy(name), lat, lon, zoom };
  return keep(storage, [...(isPlace(place) ? [place] : []), ...readPlaces(storage).filter((other) => !same(place.name)(other))]);
}

export const removePlace = (storage, name) => keep(storage, readPlaces(storage).filter((other) => !same(name)(other)));

/** Like "#map=12.9900,80.1700,8.5". */
export const viewLink = ({ lat, lon, zoom }) => `#map=${lat.toFixed(4)},${lon.toFixed(4)},${Number(zoom.toFixed(1))}`;

/** The view a link points to, from the part of the address after the #. */
export function viewFrom(hash) {
  const [, lat, lon, zoom] = /^#map=(-?[\d.]+),(-?[\d.]+),([\d.]+)$/.exec(hash) ?? [];
  const view = { lat: Number(lat), lon: Number(lon), zoom: Number(zoom) };
  return isView(view) ? view : null;
}

/** The code that puts a view on another website. `address` is where this map is, like "https://example.com/". */
export function embedCode(address, view, { theme, units, names }) {
  const looks = [theme === 'dark' && '&theme=dark', units === 'metric' && '&units=metric', names && `&names=${names}`].filter(Boolean).join('');
  return `<iframe src="${address}?embed${looks.replaceAll('&', '&amp;')}${viewLink(view)}" title="Live flights" style="width: 100%; height: 450px; border: 0" loading="lazy"></iframe>`;
}

/** A name to suggest for a view: the city of the nearest airport, where big ones count for more. */
export function nameFor({ lat, lon }, airports) {
  const near = airports.filter((a) => a.city && Math.abs(a.lat - lat) < 3 && Math.abs(a.lon - lon) < 4);
  const away = (a) => Math.hypot(a.lat - lat, (a.lon - lon) * Math.cos((lat * Math.PI) / 180)) / (a.large ? 3 : 1);
  return near.sort((a, b) => away(a) - away(b))[0]?.city ?? '';
}
