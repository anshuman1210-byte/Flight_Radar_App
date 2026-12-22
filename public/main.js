import { Map as MapView, NavigationControl, GeolocateControl, ScaleControl, setWorkerUrl } from '/vendor/maplibre/maplibre-gl.mjs';
import { addPlaneIcons, SELECTED } from './icons.js';
import {
  BANDS, altitudeText, band, categoryText, climbText, emergencyText, headingText, project,
  searchAircraft, shape, speedText,
} from './flight.js';

setWorkerUrl('/vendor/maplibre/maplibre-gl-worker.mjs');

const $ = (id) => document.getElementById(id);
const WORLD = { south: -90, west: -180, north: 90, east: 180 };
const SETTLE = 2000; // ms to ease a plane onto a corrected position
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let planes = new Map(); // id -> aircraft, plus the offset still being eased out
let loadedArea = null;
let clockOffset = 0; // OpenSky time minus this computer's time, in seconds
let updatedAt = 0;
let selectedId = null;
let following = false;
let trail = [];
let problem = null;
let pollTimer = null;
let nextLoadAt = 0;
let request = null;

const time = () => Date.now() / 1000 + clockOffset;

function savedView() {
  try {
    const view = JSON.parse(localStorage.getItem('view'));
    if (view && [...view.center, view.zoom].every(Number.isFinite)) return view;
  } catch {}
  return { center: [8.4, 47.2], zoom: 6.8 };
}

const map = new MapView({
  container: 'map',
  style: 'https://tiles.openfreemap.org/styles/positron',
  ...savedView(),
  minZoom: 1.5,
  renderWorldCopies: false,
  fadeDuration: 0, // planes move constantly, which would restart the fade-in each time
  dragRotate: false,
  pitchWithRotate: false,
  attributionControl: {
    customAttribution: 'Flight data from <a href="https://opensky-network.org">The OpenSky Network</a>',
  },
});
map.touchZoomRotate.disableRotation();
map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
map.addControl(new GeolocateControl({ fitBoundsOptions: { maxZoom: 8 } }), 'top-right');
map.addControl(new ScaleControl({ unit: 'nautical' }), 'bottom-left');

// ---- Loading ----

function view() {
  const b = map.getBounds();
  const clamp = (v, limit) => Math.min(limit, Math.max(-limit, v));
  return {
    south: clamp(b.getSouth(), 90), north: clamp(b.getNorth(), 90),
    west: clamp(b.getWest(), 180), east: clamp(b.getEast(), 180),
  };
}

const contains = (outer, inner) =>
  outer && outer.south <= inner.south && outer.north >= inner.north && outer.west <= inner.west && outer.east >= inner.east;

async function api(path, params, signal) {
  let res;
  try {
    res = await fetch(`${path}?${new URLSearchParams(params)}`, { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('The app server is not responding. Check that it is still running.');
  }
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body.error), { retryAfter: body.retryAfter });
  return body;
}

function displayed(plane, t = time(), ms = performance.now()) {
  const [lon, lat] = project(plane, t);
  const left = plane.ease ? 1 - (ms - plane.ease.start) / SETTLE : 0;
  if (left <= 0) return [lon, lat];
  const k = left * left;
  return [lon + plane.ease.lon * k, lat + plane.ease.lat * k];
}

function receive(aircraft) {
  const ms = performance.now();
  const next = new Map();
  for (const plane of aircraft) {
    const old = planes.get(plane.id);
    if (old && !calm.matches) {
      const [oldLon, oldLat] = displayed(old, time(), ms);
      const [lon, lat] = project(plane, time());
      const ease = { lon: oldLon - lon, lat: oldLat - lat, start: ms };
      if (Math.hypot(ease.lon, ease.lat) < 0.5) plane.ease = ease;
    }
    next.set(plane.id, plane);
  }
  const selected = planes.get(selectedId);
  if (selected && !next.has(selectedId)) next.set(selectedId, selected);
  planes = next;
}

function schedule(seconds) {
  clearTimeout(pollTimer);
  nextLoadAt = Date.now() + seconds * 1000;
  // setTimeout cannot wait longer than about 24 days.
  if (!document.hidden) pollTimer = setTimeout(load, Math.min(seconds * 1000, 2 ** 31 - 1));
}

async function load() {
  clearTimeout(pollTimer);
  request?.abort();
  const current = (request = new AbortController());
  try {
    const data = await api('/api/aircraft', view(), current.signal);
    if (current !== request) return;
    clockOffset = data.time - Date.now() / 1000;
    receive(data.aircraft);
    loadedArea = data.bbox;
    updatedAt = Date.now();
    problem = null;
    schedule(data.nextPoll);
  } catch (error) {
    if (error.name === 'AbortError' || current !== request) return;
    const wait = error.retryAfter ?? 30;
    problem = error.retryAfter
      ? `${error.message} It resets in ${waitText(wait)}. A free OpenSky account gives ten times more.`
      : `${error.message} Trying again in ${wait} seconds.`;
    schedule(wait);
  }
  if (current === request) request = null;
  draw();
  showStatus();
}

const waitText = (s) => (s < 90 ? `${s} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : `${Math.round(s / 3600)} hours`);

let moveTimer;
map.on('moveend', () => {
  const c = map.getCenter();
  try {
    localStorage.setItem('view', JSON.stringify({ center: [c.lng, c.lat], zoom: map.getZoom() }));
  } catch {}
  clearTimeout(moveTimer);
  moveTimer = setTimeout(() => {
    // Panning inside the loaded area costs nothing. After a limit error, wait it out.
    if (!contains(loadedArea, view()) && !(problem && Date.now() < nextLoadAt)) load();
  }, 600);
  showStatus();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(pollTimer);
  else schedule(Math.max(0, (nextLoadAt - Date.now()) / 1000));
});

// ---- Drawing ----

const collection = (features) => ({ type: 'FeatureCollection', features });
const visible = (plane) => plane.id === selectedId || !plane.onGround || $('ground').checked;

function draw() {
  const source = map.getSource('planes');
  if (!source) return;
  const t = time();
  const ms = performance.now();
  const features = [];
  for (const plane of planes.values()) {
    if (!visible(plane)) continue;
    const chosen = plane.id === selectedId;
    const color = chosen ? 'selected' : emergencyText(plane) ? 'alert' : band(plane);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: displayed(plane, t, ms) },
      properties: {
        id: plane.id,
        icon: `${shape(plane)}-${color}`,
        track: plane.track ?? 0,
        name: plane.callsign || plane.id.toUpperCase(),
        chosen,
        ground: Boolean(plane.onGround),
      },
    });
  }
  source.setData(collection(features));

  const selected = planes.get(selectedId);
  const here = selected && displayed(selected, t, ms);
  const line = here ? [...trail.map((p) => [p.lon, p.lat]), here] : [];
  // Split where the path crosses the date line, so it does not streak across the map.
  const parts = [[]];
  line.forEach((p, i) => {
    if (i && Math.abs(p[0] - line[i - 1][0]) > 180) parts.push([]);
    parts.at(-1).push(p);
  });
  map.getSource('trail').setData(
    collection(parts.filter((p) => p.length > 1).map((coordinates) => ({
      type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates },
    }))),
  );
  if (following && here && !map.isMoving()) map.jumpTo({ center: here });
}

let lastDraw = 0;
function frame(ms) {
  const gap = calm.matches || planes.size > 2000 ? 1000 : planes.size > 500 ? 250 : 66;
  if (ms - lastDraw >= gap) {
    lastDraw = ms;
    draw();
  }
  requestAnimationFrame(frame);
}

map.on('load', () => {
  if (map.getLayer('water')) map.setPaintProperty('water', 'fill-color', '#bcd6e6');
  addPlaneIcons(map);
  map.addSource('trail', { type: 'geojson', data: collection([]) });
  map.addSource('planes', { type: 'geojson', data: collection([]) });
  map.addLayer({
    id: 'trail', type: 'line', source: 'trail',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': SELECTED, 'line-width': 2.5 },
  });
  const layout = {
    'icon-image': ['get', 'icon'],
    'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.35, 6, 0.65, 10, 1],
    'icon-rotate': ['get', 'track'],
    'icon-rotation-alignment': 'map',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'text-field': ['step', ['zoom'], '', 7.5, ['get', 'name']],
    'text-font': ['Noto Sans Regular'],
    'text-size': 11,
    'text-offset': [0, 1.5],
    'text-anchor': 'top',
    'text-optional': true,
  };
  const paint = { 'text-color': '#14264f', 'text-halo-color': '#fff', 'text-halo-width': 1.5 };
  map.addLayer({
    id: 'planes', type: 'symbol', source: 'planes', filter: ['!', ['get', 'chosen']], paint,
    layout: { ...layout, 'symbol-sort-key': ['case', ['get', 'ground'], 0, 1] },
  });
  // The selected plane gets its own layer, so it and its name are never hidden by others.
  map.addLayer({
    id: 'selected', type: 'symbol', source: 'planes', filter: ['get', 'chosen'],
    paint: { ...paint, 'text-color': SELECTED },
    layout: { ...layout, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true },
  });
  requestAnimationFrame(frame);
  load();
});

function planeAt(point) {
  if (!map.getLayer('selected')) return null;
  const pad = 8;
  const box = [[point.x - pad, point.y - pad], [point.x + pad, point.y + pad]];
  const distance = (f) => {
    const p = map.project(f.geometry.coordinates);
    return Math.hypot(p.x - point.x, p.y - point.y);
  };
  const hits = map.queryRenderedFeatures(box, { layers: ['planes', 'selected'] });
  return hits.sort((a, b) => distance(a) - distance(b))[0]?.properties.id ?? null;
}
map.on('click', (e) => select(planeAt(e.point)));
map.on('mousemove', (e) => (map.getCanvas().style.cursor = planeAt(e.point) ? 'pointer' : ''));
map.on('dragstart', () => follow(false));

// ---- Selected flight ----

function follow(on) {
  following = on;
  $('follow').setAttribute('aria-pressed', on);
  $('follow').textContent = on ? 'Following' : 'Follow';
}

async function select(id) {
  if (id === selectedId) return;
  selectedId = id;
  trail = [];
  follow(false);
  $('s-trail').textContent = id ? 'Loading the flight path' : '';
  showStrip();
  draw();
  if (!id) return;
  try {
    const { path } = await api('/api/track', { id });
    if (selectedId !== id) return;
    trail = path;
    $('s-trail').textContent = path.length ? '' : 'No flight path available';
  } catch {
    if (selectedId === id) $('s-trail').textContent = 'Flight path did not load';
  }
}

function showStrip() {
  const plane = planes.get(selectedId);
  $('strip').hidden = !plane;
  if (!plane) return;
  const set = (id, text) => {
    if ($(id).textContent !== text) $(id).textContent = text;
  };
  set('s-callsign', plane.callsign || plane.id.toUpperCase());
  set('s-about', [categoryText(plane), `registered in ${plane.country}`].filter(Boolean).join(', ').replace(/^r/, 'R'));
  set('s-altitude', altitudeText(plane));
  set('s-climb', climbText(plane));
  set('s-speed', speedText(plane));
  set('s-heading', headingText(plane));
  set('s-squawk', plane.squawk ?? 'None');
  const silent = Math.max(0, Math.round(time() - plane.lastContact));
  set('s-seen', `${waitText(silent).replace('seconds', 'sec').replace('minutes', 'min')} ago`);
  const alert = emergencyText(plane) ?? (silent > 60 ? 'Signal lost, showing last known position' : null);
  $('s-alert').hidden = !alert;
  set('s-alert', alert ?? '');
}

$('follow').addEventListener('click', () => {
  follow(!following);
  if (following) map.easeTo({ center: displayed(planes.get(selectedId)), zoom: Math.max(map.getZoom(), 8) });
});
$('close').addEventListener('click', () => select(null));

// ---- Search ----

function showResults(list, wide = false) {
  const box = $('results');
  const query = $('query').value.trim();
  box.replaceChildren();
  box.hidden = !query;
  if (!query) return;
  for (const plane of list.slice(0, 20)) {
    const button = document.createElement('button');
    button.type = 'button';
    const name = document.createElement('b');
    name.textContent = plane.callsign || plane.id.toUpperCase();
    const detail = document.createElement('span');
    detail.textContent = altitudeText(plane);
    button.append(name, detail);
    button.addEventListener('click', () => goTo(plane));
    box.append(button);
  }
  if (!list.length) {
    const note = document.createElement('p');
    note.textContent = wide ? 'No aircraft in the air matches that callsign.' : 'No match in this area.';
    box.append(note);
  }
  if (!wide) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wide';
    button.textContent = 'Search worldwide';
    button.addEventListener('click', searchWorld);
    box.append(button);
  }
}

const searchHere = () => showResults(searchAircraft([...planes.values()], $('query').value));

async function searchWorld() {
  const query = $('query').value;
  const note = document.createElement('p');
  note.textContent = 'Searching worldwide';
  $('results').replaceChildren(note);
  try {
    const { aircraft } = await api('/api/aircraft', WORLD);
    if ($('query').value === query) showResults(searchAircraft(aircraft, query), true);
  } catch (error) {
    note.textContent = error.message;
  }
}

function goTo(plane) {
  if (!planes.has(plane.id)) planes.set(plane.id, plane);
  $('query').value = '';
  $('results').hidden = true;
  select(plane.id);
  map.flyTo({ center: displayed(planes.get(plane.id)), zoom: Math.max(map.getZoom(), 8), animate: !calm.matches });
}

$('query').addEventListener('input', searchHere);
$('search').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!$('query').value.trim()) return;
  const [first] = searchAircraft([...planes.values()], $('query').value);
  if (first) goTo(first);
  else searchWorld();
});

// ---- Status and key ----

function showStatus() {
  $('status').classList.toggle('problem', Boolean(problem));
  let text = problem;
  if (!text && updatedAt) {
    const area = view();
    let count = 0;
    for (const p of planes.values()) {
      if (visible(p) && p.lat >= area.south && p.lat <= area.north && p.lon >= area.west && p.lon <= area.east) count++;
    }
    text = `${count.toLocaleString('en-US')} aircraft in view, updated ${Math.round((Date.now() - updatedAt) / 1000)} sec ago`;
  }
  if (text && $('status').textContent !== text) $('status').textContent = text;
}

for (const { label, color } of BANDS) {
  const item = document.createElement('li');
  const swatch = document.createElement('i');
  swatch.style.background = color;
  item.append(swatch, label);
  $('bands').append(item);
}
$('ground').addEventListener('change', () => {
  draw();
  showStatus();
});
setInterval(() => {
  showStatus();
  showStrip();
}, 1000);
