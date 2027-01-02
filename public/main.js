import { Map as MapView, NavigationControl, Popup, GeolocateControl, ScaleControl, addProtocol, setWorkerUrl } from '/vendor/maplibre/maplibre-gl.mjs';
import { INK, SELECTED, TOWER, addAirportIcons, addBeaconIcons, addReportIcons, addStormIcons, addWindIcon, planeIcon } from './icons.js';
import { PLAIN, lookOf } from './planes.js';
import { AIRLINES } from './airlines.js';
import { TYPES } from './types.js';
import {
  BANDS, LABELS, alertsFor, altitudeText, band, categoryText, climbText, doesText, emergencyText, filterFrom, headingText, instrumentsText, isVehicle, nameOf, project,
  minutesLeft, searchAircraft, shape, speedText, summaryOf, whatText,
} from './flight.js';
import { bearing, boundsOf, circleFor, distanceNm, facesReader, globeFit, globeRadius, greatCircle, grow, hasRoom, isAstray, needsLoad, routeProgress, turnedRoute } from './geo.js';
import {
  LANDING, airportTraffic, isCode, loadAirports, loadRadio, loadRunways, runwayUse, runwayUseText, runwayWindText, runwaysText, searchAirports, skyText,
  temperatureText, visibilityText, windText,
} from './airports.js';
import { clockIn, clockThere, landingText, lengthText, localTimeText, momentAt, whenThere } from './clock.js';
import {
  areaAt, beaconIcon, beaconText, loadAreas, loadBeacons, loadOceanPoints, trackLine, trackText, trackWay,
} from './airspace.js';
import { openCockpit } from './cockpit.js';
import { delayLabel, delayText } from './delays.js';
import { LOWEST, bumpsText, findBumps, placesAhead, stretches } from './bumps.js';
import { darkPaint, darkened } from './dark.js';
import { GPS_LEVELS, createGpsMap, gpsText } from './gps.js';
import { COLORS, apartText, freeColor, sharedGraph, valuesAt } from './compare.js';
import { createHistory } from './history.js';
import { GRAPH, graphOf, groundShape, heightOf, reportAt, speedOf, withSpeeds } from './graph.js';
import { groundAt, groundBelow } from './ground.js';
import {
  CHARTS, PHOTOS, PHOTO_SEA, chartHint, chartSource, chartTile, cloudTile, cloudTiles, latestClouds, latestRain, nightRing, usAreaHeights, usAreaShapes, warningHeights, warningShapes, warningTitle,
} from './layers.js';
import { callsignsWith, flightCode, flightName, flightNumber, numberIn, readFlight, sameFlight } from './flightnumbers.js';
import { addRecent, forgetRecent, isItem, isSaved, itemFrom, linkTo, readRecent, readSaved, toggleSaved } from './saved.js';
import { onDome, planesInSky, whereText } from './sky.js';
import { findAircraft, findPhoto, findRegistered, findRoute } from './details.js';
import { legOn, routesOf } from './legs.js';
import { csvOf, download, kmlOf, pathParts, tripText } from './path.js';
import { FLOWN, creditText, cropFor, drawFlown, drawPicture, shapeFor } from './picture.js';
import { LOOK_EVERY, LOOK_FOR, keepWish, messagesFor, wantsMessages } from './notify.js';
import { embedCode, nameFor, readPlaces, removePlace, savePlace, viewFrom, viewLink } from './places.js';
import { reportShapes, reportText, reportTitle } from './reports.js';
import { legText, legsOf, measuredLines, wholeText } from './measure.js';
import { areApart, inParts, onTheWay, placeName, placesFor, routeIn, usualFlights } from './routes.js';
import {
  callsignsFor, countText, findPlane, habitAt, keepMine, legOf, legsIn, loadFlights, noneText, planFor, readMine, readyText, spellings,
  sureText, usualBringer, whereIsText,
} from './myplane.js';
import { stormShapes, stormText } from './storms.js';
import { addFlown, flownFile, flownFrom, flownLegs, flownTexts, flownWays, readFlown, removeFlown, totalsText, whichText } from './logbook.js';
import { circlesOf, roundsText } from './circles.js';
import { brokenLandings, brokenText } from './goaround.js';
import { sunAhead, sunAheadText, sunTimesText } from './daylight.js';
import { comingWeather, forecastRow } from './forecast.js';
import { KEYS, shortcutOf } from './keys.js';
import { ringShapes, ringStep } from './rings.js';
import { signLayers, spotText } from './apron.js';
import { createAprons } from './tiles.js';
import { boardRows, flightTour, otherEnd, stopAt, tourOf } from './wall.js';
import { MOVES, keepMoves, readMoves, readWatched, unwatch, watch, watchedPlanes } from './watch.js';
import { HEIGHTS, createWinds, heightName, windGrid, windShapes } from './winds.js';
import { airAt, airText, findAir, measuredAir, needsAir } from './wind.js';
import { distanceText, heightText, typedFeet, typedKnots, unitsNow, useUnits } from './units.js';
import { LANGUAGES, nameTexts } from './names.js';
import { LISTS, surpriseOf, surprises, worldRows } from './world.js';

setWorkerUrl('/vendor/maplibre/maplibre-gl-worker.mjs');
addProtocol('clouds', cloudTile);
addProtocol('charts', chartTile);

const $ = (id) => document.getElementById(id);
const MOST = 40; // planes to list at once
const BADGE = 18; // pixels from an airport up to the middle of its badge, roughly
const SETTLE = 2000; // ms to ease a plane onto a corrected position
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lowScreen = matchMedia('(min-width: 561px) and (max-width: 1060px) and (max-height: 480px)');
const panelBeside = () => lowScreen.matches && !embedded; // phones on their side have the panel beside the map, not below it
const smallMap = () => Math.min(innerWidth, innerHeight) <= 560; // the map layers would hide much of it

const embedded = 'embed' in document.documentElement.dataset; // the small map on another website, which keeps nothing
let storage = null; // stays empty in browsers set to block it
try {
  if (!embedded) storage = localStorage;
  $('units').value = storage.getItem('units') ?? 'aviation';
} catch {}
if (embedded && new URLSearchParams(location.search).get('units') === 'metric') $('units').value = 'metric';
useUnits($('units').value);
for (const [id, name] of Object.entries(LANGUAGES)) $('names').append(new Option(name, id));
try {
  const language = embedded ? new URLSearchParams(location.search).get('names') : storage.getItem('names');
  if (LANGUAGES[language]) $('names').value = language;
} catch {}
for (const [id, { name }] of Object.entries(LABELS)) $('labels').append(new Option(name, id));
try {
  const saved = storage.getItem('labels');
  if (Object.hasOwn(LABELS, saved ?? '')) $('labels').value = saved;
} catch {}

$('theme').value = document.documentElement.dataset.theme ?? 'light';
try {
  if (!embedded && storage.getItem('theme') === 'auto') $('theme').value = 'auto';
} catch {}

let planes = new Map(); // id -> aircraft, plus the offset still being eased out
const memory = createHistory();
const gpsMap = createGpsMap();
let replayAt = null; // the moment being replayed, in seconds, or null when the map is live
let past = new Map(); // the aircraft as they were at that moment
let playing = false;
let loadedArea = null;
let loadedFor = null; // the view it was loaded for
let clockOffset = 0; // the provider's time minus this computer's time, in seconds
let updatedAt = 0;
let selectedId = null;
let following = false;
let trail = []; // where the selected plane has been
let earlier = []; // the flights it made before this one
let earlierShown = null; // the one of those drawn on the map
let facts = {}; // its model and the year it was built, where known
let route = null; // where the selected plane is going, if known
let usual = null; // the usual routes of its callsign, as { callsign, airline, routes }
const compared = []; // flights side by side, as { id, color, path, routes }
let airports = [];
let airport = null; // the one whose panel is open
let passes = null; // the filter, when one is set
const hiddenHeights = new Set(); // ids of the heights whose planes the reader took off the map
let problem = null;
let wall = null; // the full-screen board while it is up, as { tour, since, stop }
let pollTimer = null;
let nextLoadAt = 0;
let request = null; // the load under way, and the view it is for

const time = () => Date.now() / 1000 + clockOffset;
const moment = () => replayAt ?? time(); // what the map is showing
const shown = () => (replayAt === null ? planes : past);

function savedView() {
  const shared = viewFrom(location.hash);
  if (shared) return { center: [shared.lon, shared.lat], zoom: shared.zoom };
  try {
    const view = JSON.parse(storage.getItem('view'));
    if (view && [...view.center, view.zoom].every(Number.isFinite)) return view;
  } catch {}
  return { center: [8.4, 47.2], zoom: 6.8 };
}

const darkDevice = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => ($('theme').value === 'auto' ? darkDevice.matches : $('theme').value === 'dark');
const shapeOfEarth = () => ($('show-globe').checked ? 'globe' : 'mercator');
const lightPaint = new Map(); // layer id -> its colours on the light map
let drawnMap = []; // the layers of the map as they come, before any changes

/** Runs before the map first shows, so a dark map does not start with a white flash. */
function dressed(_, style) {
  const layers = style.layers.map((layer) => (layer.id === 'water' ? { ...layer, paint: { ...layer.paint, 'fill-color': '#bcd6e6' } } : layer));
  for (const { id, paint } of layers) lightPaint.set(id, paint ?? {});
  drawnMap = layers;
  const names = nameTexts(layers, $('names').value);
  const named = layers.map((layer) => (names[layer.id] ? { ...layer, layout: { ...layer.layout, 'text-field': names[layer.id] } } : layer));
  return { ...style, projection: { type: shapeOfEarth() }, layers: isDark() ? darkened(named) : named };
}

const start = savedView();
const map = new MapView({
  container: 'map',
  style: 'https://tiles.openfreemap.org/styles/positron',
  transformStyle: dressed,
  ...start,
  minZoom: 1,
  renderWorldCopies: false,
  fadeDuration: 0, // planes move constantly, which would restart the fade-in each time
  dragRotate: false,
  cooperativeGestures: embedded, // so that scrolling moves the website around it
  pitchWithRotate: false,
  attributionControl: {
    compact: (!embedded && smallMap()) || undefined, // in a box that folds away. Otherwise the width decides
    customAttribution: [
      '<a href="/about.html#care" target="_blank" rel="noopener">Not for navigation</a>',
      'Flights: <a href="https://www.adsb.lol">adsb.lol</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>), <a href="https://opensky-network.org">The OpenSky Network</a>',
      'Routes: <a href="https://www.adsbdb.com">adsbdb</a>',
      '<a href="https://www.avinor.no/">Flight data from Avinor</a>',
      ...(embedded ? [] : ['Ground heights: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>']),
    ],
  },
});
map.touchZoomRotate.disableRotation();
let styled = false; // whether the map has its style, which holds the shape of the Earth
map.once('style.load', () => {
  styled = true;
  map.setProjection({ type: shapeOfEarth() }); // it may have been changed since the style was asked for
  // The map starts flat, which keeps the middle away from the date line. A globe has no such edge.
  if (shapeOfEarth() === 'globe') map.jumpTo(start);
});
map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
if (!embedded) map.addControl(new GeolocateControl({ fitBoundsOptions: { maxZoom: 8 } }), 'top-right');
const scale = new ScaleControl({ unit: unitsNow().scale });
map.addControl(scale, 'bottom-left');

/** Keeps the scale and panels above the credits where those run the width of the map. */
function clearOfCredits() {
  const credits = document.querySelector('.maplibregl-ctrl-attrib');
  const { left, height } = credits.getBoundingClientRect();
  const across = left < 130 && !credits.classList.contains('maplibregl-compact'); // the scale is up to 110 px wide
  document.documentElement.style.setProperty('--credits', `${across ? Math.ceil(height) : 0}px`);
  const unfolded = credits.classList.contains('maplibregl-compact-show'); // on small maps, until the map is moved
  document.documentElement.style.setProperty('--unfolded', `${unfolded ? Math.ceil(height) + 18 : 0}px`);
}
const creditsWatch = new ResizeObserver(clearOfCredits);
creditsWatch.observe(document.querySelector('.maplibregl-ctrl-attrib'));
creditsWatch.observe($('map'));
map.once('load', () => setTimeout(foldCredits, 5000)); // where they are in a box, which covers the buttons of a panel

// ---- Loading ----

function view() {
  const b = map.getBounds();
  const clamp = (v, limit) => Math.min(limit, Math.max(-limit, v));
  const turns = 360 * Math.round(map.getCenter().lng / 360); // the map may have gone past the date line
  return {
    south: clamp(b.getSouth(), 90), north: clamp(b.getNorth(), 90),
    west: clamp(b.getWest() - turns, 180), east: clamp(b.getEast() - turns, 180),
  };
}

async function api(path, params, signal) {
  let res;
  try {
    res = await fetch(`${path}?${new URLSearchParams(params)}`, { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('The app server is not responding. Check that it is still running.');
  }
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body.error), { status: res.status, retryAfter: body.retryAfter });
  return body;
}

function displayed(plane, t = time(), ms = performance.now()) {
  if (plane.still) return [plane.lon, plane.lat];
  const [lon, lat] = project(plane, t);
  const left = plane.ease ? 1 - (ms - plane.ease.start) / SETTLE : 0;
  if (left <= 0) return [lon, lat];
  const k = left * left;
  return [lon + plane.ease.lon * k, lat + plane.ease.lat * k];
}

const outside = (plane, area) => (area.radius
  ? distanceNm(area, plane) > area.radius
  : plane.lat < area.south || plane.lat > area.north || plane.lon < area.west || plane.lon > area.east);

/** The planes someone picked, which stay whether or not there is news of them. */
const picked = () => [...new Set([selectedId, ...compared.map(({ id }) => id)])].filter((id) => planes.has(id));

/** Takes in new reports. Those of an area replace what was known there, and those of single planes add to it. */
function receive(aircraft, area) {
  const ms = performance.now();
  const next = new Map(area ? [] : planes);
  let tookOff = false;
  memory.add(aircraft, time());
  gpsMap.add(aircraft);
  for (const plane of aircraft) {
    const old = planes.get(plane.id);
    plane.callsign ||= old?.callsign ?? ''; // not every report has it
    if (old && !calm.matches) {
      const [oldLon, oldLat] = displayed(old, time(), ms);
      const [lon, lat] = project(plane, time());
      const ease = { lon: oldLon - lon, lat: oldLat - lat, start: ms };
      if (Math.hypot(ease.lon, ease.lat) < 0.5) plane.ease = ease;
    }
    next.set(plane.id, plane);
  }
  // Planes just outside the new area stay, so that scrolling back does not show an empty map.
  if (area) for (const plane of planes.values()) if (!next.has(plane.id) && time() - plane.lastContact < 60 && outside(plane, area)) next.set(plane.id, plane);
  for (const id of picked()) {
    const known = planes.get(id);
    if (!next.has(id)) next.set(id, known);
    const latest = next.get(id);
    // The two providers know different things, so keep what we already had.
    latest.registration ??= known.registration;
    latest.type ??= known.type;
    if (id === selectedId) {
      extend(trail, latest);
      tookOff = known.onGround && !latest.onGround;
    }
    for (const flight of compared) if (flight.id === id) extend(flight.path, latest);
  }
  planes = next;
  if (tookOff) aim(); // on to the next leg
}

function extend(path, { positionTime, lat, lon, altitude, speed, onGround }) {
  const last = path.at(-1);
  if (!last || positionTime > last.time) path.push({ time: positionTime, lat, lon, altitude, speed, onGround });
}

let farAgain = 0; // when to ask for them next

/** Picked planes that the map has moved away from are asked for on their own. */
async function loadFar() {
  if (document.hidden || !loadedArea || Date.now() < farAgain) return;
  const far = picked().filter((id) => /^[0-9a-f]{6}$/.test(id) && time() - planes.get(id).lastContact > 45 && outside(planes.get(id), loadedArea));
  if (!far.length) return;
  const later = (seconds) => (farAgain = Date.now() + seconds * 1000);
  later(60);
  try {
    const { aircraft } = await api('/api/planes', { ids: far.join(',') });
    if (!aircraft.length) return later(5 * 60); // out of reach of everyone, like over an ocean
    receive(aircraft);
  } catch (error) {
    later(Math.max(60, error.retryAfter ?? 0));
  }
}

let onScreen = true; // on another website, the map may be further down the page
if (embedded) {
  new IntersectionObserver(([{ isIntersecting }]) => {
    if (onScreen === isIntersecting) return;
    onScreen = isIntersecting;
    schedule(Math.max(0, (nextLoadAt - Date.now()) / 1000));
  }).observe($('map'));
}

function schedule(seconds) {
  clearTimeout(pollTimer);
  nextLoadAt = Date.now() + seconds * 1000;
  if ((document.hidden && !lookingOut()) || !onScreen) return;
  const wait = document.hidden ? Math.max(seconds, LOOK_EVERY) : seconds;
  pollTimer = setTimeout(load, Math.min(wait * 1000, 2 ** 31 - 1)); // it cannot wait longer than about 24 days
}

async function load() {
  clearTimeout(pollTimer);
  request?.stop.abort();
  const current = (request = { stop: new AbortController(), view: view() });
  try {
    const data = await api('/api/aircraft', current.view, current.stop.signal);
    if (current !== request) return;
    clockOffset = data.time - Date.now() / 1000;
    receive(data.aircraft, data.area);
    if (document.hidden && lookingOut()) sendMessages();
    showGps();
    loadedArea = data.area;
    loadedFor = current.view;
    updatedAt = Date.now();
    problem = null;
    // A board or a map on another website may be up all day, and everyone shares one allowance.
    schedule(Math.max(data.nextPoll, embedded || wall ? 60 : 0));
  } catch (error) {
    if (error.name === 'AbortError' || current !== request) return;
    const wait = error.retryAfter ?? 30;
    problem = `${error.message} Trying again in ${waitText(wait)}.`;
    schedule(wait);
  }
  if (current === request) request = null;
  draw();
  showStatus();
}

const clockText = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const onThisClock = (seconds) => (seconds - clockOffset) * 1000; // as this computer counts it, in milliseconds
const clockAt = (seconds) => clockText.format(onThisClock(seconds));
const waitText = (s) => (s < 90 ? `${Math.round(s)} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : `${Math.round(s / 3600)} hours`);

// Check a few times a second while the map moves, so new planes load before they are needed.
let moveTimer = null;
function onMove() {
  moveTimer ??= setTimeout(afterMove, 120);
}
map.on('move', onMove);
map.on('moveend', onMove);

function afterMove() {
  moveTimer = null;
  if (!map.getSource('planes')) return; // still starting up
  const moving = map.isMoving();
  const now = view();
  // Once the map settles, a load under way is replaced if it is for the wrong place.
  const needed = request
    ? !moving && needsLoad(circleFor(request.view), now, request.view)
    : needsLoad(loadedArea, now, loadedFor) && (!moving || hasRoom(now));
  // After a limit error, wait it out.
  if (needed && !(problem && Date.now() < nextLoadAt)) load();
  if (moving) return;
  const c = map.getCenter().wrap();
  try {
    storage.setItem('view', JSON.stringify({ center: [c.lng, c.lat], zoom: map.getZoom() }));
  } catch {}
  showStatus();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) startLookout();
  else clearMessages();
  schedule(Math.max(0, (nextLoadAt - Date.now()) / 1000));
});

// ---- Drawing ----

/** Hides all layers of a source, or shows them. The map credits only the sources of layers that are not hidden. */
function showLayers(source, on) {
  const visibility = on ? 'visible' : 'none';
  for (const layer of map.getStyle()?.layers ?? []) {
    if (layer.source === source && (layer.layout?.visibility ?? 'visible') !== visibility) map.setLayoutProperty(layer.id, 'visibility', visibility);
  }
}

const collection = (features) => ({ type: 'FeatureCollection', features });
/** Whether planes at a height are on the map. The layers have a switch of their own for those on the ground. */
const showsHeight = (id) => (id === 'ground' ? $('ground').checked : !hiddenHeights.has(id));
const visible = (plane) =>
  plane.id === selectedId || compared.some(({ id }) => id === plane.id) || (showsHeight(band(plane)) && (!passes || passes(plane)));

/** A line, split where it crosses the date line so it does not streak across the map. */
function lines(points, properties = {}) {
  const parts = [[]];
  points.forEach((p, i) => {
    const [lon, lat] = points[i - 1] ?? p;
    if (Math.abs(p[0] - lon) > 180) {
      const side = lon > 0 ? 180 : -180;
      const there = lat + ((p[1] - lat) * (side - lon)) / (p[0] + 2 * side - lon);
      parts.at(-1).push([side, there]);
      parts.push([[-side, there]]);
    }
    parts.at(-1).push(p);
  });
  return collection(parts.filter((p) => p.length > 1).map((coordinates) => ({
    type: 'Feature', properties, geometry: { type: 'LineString', coordinates },
  })));
}

const pathLines = (path) => collection(pathParts(path).flatMap(({ kind, coordinates }) => lines(coordinates, { kind }).features));

let drawn = 0; // planes on or near the screen
let pathDrawn = ''; // which path the map shows
let comparedDrawn = ''; // and which compared ones

const colored = (path, color) => pathLines(path).features.map((f) => ({ ...f, properties: { ...f.properties, color } }));

/** The paths of the compared flights, and a ring in the same colour around each plane. */
function drawCompared(t, ms) {
  const paths = compared.map(({ id, color, path }) => ({ id, color, path: until(path) }));
  const now = paths.map(({ id, path }) => `${id} ${path.length} ${path[0]?.time}`).join();
  if (now === '' && comparedDrawn === '') return;
  if (now !== comparedDrawn) map.getSource('compared').setData(collection(paths.flatMap(({ color, path }) => colored(path, color))));
  comparedDrawn = now;
  map.getSource('compared-now').setData(collection(paths.flatMap(({ id, color, path }) => {
    const plane = shown().get(id);
    if (!plane) return [];
    const [lon, lat] = displayed(plane, t, ms);
    const ring = { type: 'Feature', properties: { color }, geometry: { type: 'Point', coordinates: [lon, lat] } };
    return [...colored(path.length ? [path.at(-1), { ...plane, time: moment(), lon, lat }] : [], color), ring];
  })));
}

/** The path up to the last report changes only now and then, so it is not sent to the map again with every frame. */
function drawPath(selected, here) {
  const path = selected ? flown() : [];
  const now = selected ? `${selectedId} ${path.length} ${path[0]?.time}` : '';
  if (now !== pathDrawn) {
    pathDrawn = now;
    map.getSource('trail').setData(pathLines(path));
  }
  const last = path.at(-1);
  const tip = last ? [last, { ...selected, time: moment(), lon: here[0], lat: here[1] }] : [];
  map.getSource('tip').setData(pathLines(tip));
  const ahead = here && route && !selected.onGround && !$('s-line').hidden && routeProgress(route, { lon: here[0], lat: here[1] });
  map.getSource('ahead').setData(lines(ahead ? greatCircle({ lon: here[0], lat: here[1] }, route.destination) : []));
}

function draw() {
  const source = map.getSource('planes');
  if (!source) return;
  const near = grow(view(), 0.5);
  const t = time();
  const ms = performance.now();
  const features = [];
  const label = LABELS[$('labels').value].text;
  for (const plane of shown().values()) {
    if (!visible(plane)) continue;
    const chosen = plane.id === selectedId;
    if (!chosen && (plane.lat < near.south || plane.lat > near.north || plane.lon < near.west || plane.lon > near.east)) continue;
    const color = chosen ? 'selected' : emergencyText(plane) ? 'alert' : band(plane);
    const look = lookOf(plane);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: displayed(plane, t, ms) },
      properties: {
        id: plane.id,
        icon: planeIcon(map, look, color),
        reach: look.reach,
        track: plane.track ?? 0,
        name: chosen ? nameOf(plane) : label(plane),
        chosen,
        ground: Boolean(plane.onGround),
        small: Boolean(plane.onGround) && color !== 'alert' && !compared.some(({ id }) => id === plane.id),
      },
    });
  }
  source.setData(collection(features));
  drawn = features.length;

  const selected = shown().get(selectedId);
  const here = selected && displayed(selected, t, ms);
  if (here || pathDrawn) drawPath(selected, here);
  drawCompared(t, ms);
  drawMine(t, ms);
  drawLed(t, ms);
  if (following && here && !map.isMoving()) map.easeTo({ center: here, offset: clearOfPanel(), duration: 0 });
}

/** A path up to the moment on the map. */
const until = (path) => (replayAt === null ? path : path.filter((p) => p.time <= replayAt));
const flown = () => until(trail);

let lastDraw = 0;
function frame(ms) {
  // While the map is moving, leave the computer free to scroll it smoothly.
  const gap = calm.matches || drawn > 2000 ? 1000 : drawn > 500 || map.isMoving() ? 250 : 66;
  if (ms - lastDraw >= gap) {
    if (playing) playOn(Math.min(1000, ms - lastDraw));
    lastDraw = ms;
    if (!endCockpit) draw(); // the 3D view covers the map
  }
  requestAnimationFrame(frame);
}

map.on('load', () => {
  map.addSource('night', { type: 'geojson', data: collection([]) });
  map.addLayer({ id: 'night', type: 'fill', source: 'night', paint: { 'fill-color': '#0b1a3d', 'fill-opacity': 0.28, 'fill-antialias': false } });
  map.addSource('gps', { type: 'geojson', data: collection([]) });
  const byLevel = (of) => ['match', ['get', 'level'], ...Object.keys(GPS_LEVELS).flatMap((level) => [level, of(level)]), of('fine')];
  map.addLayer({
    id: 'gps', type: 'fill', source: 'gps',
    paint: { 'fill-color': byLevel((level) => GPS_LEVELS[level].color), 'fill-opacity': byLevel((level) => (level === 'fine' ? 0.14 : 0.38)) },
  });
  map.addLayer({ id: 'gps-edge', type: 'line', source: 'gps', paint: { 'line-color': byLevel((level) => GPS_LEVELS[level].color), 'line-opacity': 0.5 } });
  map.addSource('areas', { type: 'geojson', data: collection([]), attribution: 'Control areas: <a href="https://github.com/vatsimnetwork/vatspy-data-project">VATSIM</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>)' });
  map.addLayer({ id: 'areas', type: 'line', source: 'areas', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'line-color': AIR, 'line-width': 1.2, 'line-opacity': 0.75 } });
  map.addLayer({
    id: 'areas-name', type: 'symbol', source: 'areas', filter: ['==', ['geometry-type'], 'Point'],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-max-width': 7 },
    paint: { 'text-color': AIR, 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  map.addSource('us-areas', { type: 'geojson', data: collection([]), attribution: 'Weather: <a href="https://aviationweather.gov/">Aviation Weather Center</a>' });
  const usColor = ['match', ['get', 'kind'], 'ice', '#2374b5', '#d98200'];
  map.addLayer({ id: 'us-areas', type: 'fill', source: 'us-areas', paint: { 'fill-color': usColor, 'fill-opacity': 0.12 } });
  map.addLayer({ id: 'us-areas-edge', type: 'line', source: 'us-areas', paint: { 'line-color': usColor, 'line-width': 1.5, 'line-dasharray': [4, 2] } });
  map.addLayer({
    id: 'us-areas-name', type: 'symbol', source: 'us-areas',
    layout: { 'text-field': ['get', 'title'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-max-width': 8 },
    paint: { 'text-color': ['match', ['get', 'kind'], 'ice', '#134f80', '#7a4800'], 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  map.addSource('warnings', { type: 'geojson', data: collection([]), attribution: 'Weather: <a href="https://aviationweather.gov/">Aviation Weather Center</a>' });
  map.addLayer({ id: 'warnings', type: 'fill', source: 'warnings', paint: { 'fill-color': WARNING, 'fill-opacity': 0.13 } });
  map.addLayer({ id: 'warnings-edge', type: 'line', source: 'warnings', paint: { 'line-color': WARNING, 'line-width': 1.5 } });
  map.addLayer({
    id: 'warnings-name', type: 'symbol', source: 'warnings',
    layout: { 'text-field': ['get', 'title'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-max-width': 8 },
    paint: { 'text-color': '#8a3f00', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  addWindIcon(map, 'wind', '#4d6078', '#fff');
  addWindIcon(map, 'wind-dark', '#93a6c4', '#111a2e');
  map.addSource('winds', { type: 'geojson', data: collection([]), attribution: 'Winds: <a href="https://open-meteo.com/">Open-Meteo</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)' });
  map.addLayer({
    id: 'winds', type: 'symbol', source: 'winds',
    layout: {
      'icon-image': 'wind', 'icon-size': ['get', 'size'], 'icon-rotate': ['get', 'to'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
      'text-field': ['get', 'text'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-radial-offset': 1.5, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-optional': true,
    },
    paint: { 'text-color': '#4d6078', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  addReportIcons(map, WARNING, '#8a2a00');
  map.addSource('reports', { type: 'geojson', data: collection([]) });
  map.addLayer({
    id: 'reports', type: 'symbol', source: 'reports',
    layout: { 'icon-image': ['get', 'icon'], 'icon-padding': 0, 'symbol-sort-key': ['-', ['get', 'level']] }, // strong ones first where they crowd
  });
  addStormIcons(map, WARNING);
  map.addSource('storms', { type: 'geojson', data: collection([]), attribution: 'Storms: <a href="https://www.gdacs.org/">GDACS</a>' });
  const storm = (part) => ({ source: 'storms', filter: ['==', ['get', 'part'], part] });
  map.addLayer({ id: 'storms-cone', type: 'fill', ...storm('cone'), paint: { 'fill-color': WARNING, 'fill-opacity': 0.12 } });
  map.addLayer({ id: 'storms-windy', type: 'fill', ...storm('windy'), paint: { 'fill-color': WARNING, 'fill-opacity': 0.25 } });
  map.addLayer({ id: 'storms-past', type: 'line', ...storm('past'), paint: { 'line-color': WARNING, 'line-width': 2.5 } });
  map.addLayer({ id: 'storms-ahead', type: 'line', ...storm('ahead'), paint: { 'line-color': WARNING, 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
  map.addLayer({
    id: 'storms-dots', type: 'circle', ...storm('later'),
    paint: { 'circle-radius': 4, 'circle-color': '#fff', 'circle-stroke-color': WARNING, 'circle-stroke-width': 2 },
  });
  map.addLayer({
    id: 'storms-later', type: 'symbol', ...storm('later'), minzoom: 4,
    layout: { 'text-field': ['get', 'when'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-anchor': 'left', 'text-offset': [0.8, 0] },
    paint: { 'text-color': '#8a3f00', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  map.addLayer({
    id: 'storms-name', type: 'symbol', ...storm('now'),
    layout: {
      'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 14,
      'text-anchor': 'bottom', 'text-offset': [0, -1.4], 'text-optional': true,
    },
    paint: { 'text-color': '#8a3f00', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  map.addSource('tracks', { type: 'geojson', data: collection([]) });
  const nowInUse = ['get', 'now'];
  const trackPaint = { 'line-color': AIR, 'line-width': 2.5 };
  const trackLines = (...filter) => ['all', ['==', ['geometry-type'], 'LineString'], ...filter];
  map.addLayer({ id: 'tracks', type: 'line', source: 'tracks', filter: trackLines(nowInUse), paint: trackPaint });
  map.addLayer({ id: 'tracks-later', type: 'line', source: 'tracks', filter: trackLines(['!', nowInUse]), paint: { ...trackPaint, 'line-width': 2, 'line-dasharray': [3, 2] } });
  map.addLayer({
    id: 'tracks-name', type: 'symbol', source: 'tracks', filter: ['==', ['geometry-type'], 'Point'],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-anchor': ['get', 'side'], 'text-offset': ['get', 'gap'] },
    paint: { 'text-color': AIR, 'text-halo-color': '#fff', 'text-halo-width': 2 },
  });
  addBeaconIcons(map, AIR);
  map.addSource('beacons', { type: 'geojson', data: collection([]) });
  map.addLayer({
    id: 'beacons', type: 'symbol', source: 'beacons', minzoom: BEACONS_FROM,
    layout: {
      'icon-image': ['concat', 'beacon-', ['get', 'icon']], 'icon-size': ['interpolate', ['linear'], ['zoom'], BEACONS_FROM, 0.6, 9, 1],
      'icon-allow-overlap': ['step', ['zoom'], false, 8, true], 'symbol-sort-key': ['match', ['get', 'icon'], 'vor', 0, 1],
      'text-field': ['step', ['zoom'], '', 7, ['get', 'code']], 'text-font': ['Noto Sans Bold'], 'text-size': 11,
      'text-anchor': 'left', 'text-offset': [1, 0], 'text-optional': true,
    },
    paint: { 'text-color': AIR, 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  for (const layer of signLayers) map.addLayer(layer);
  addAirportIcons(map);
  map.addSource('airports', { type: 'geojson', data: collection([]) });
  const byZoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
  for (const [id, large, minzoom, size] of [
    ['airports-small', false, 7.5, byZoom(7.5, 0.55, 11, 0.8)],
    ['airports-large', true, 3.5, byZoom(3.5, 0.5, 6, 0.7, 9, 1)],
  ]) {
    map.addLayer({
      id, minzoom, type: 'symbol', source: 'airports', filter: ['==', ['get', 'large'], large],
      layout: {
        'icon-image': ['concat', 'airport-', ['get', 'sky']], 'icon-anchor': 'bottom', 'icon-size': size,
        'icon-allow-overlap': ['step', ['zoom'], false, 7, true], // far out, only as many as fit
        'text-field': ['step', ['zoom'], '', 5, ['get', 'iata']], 'text-optional': true,
        'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-anchor': 'bottom',
        'text-offset': byZoom(5, ['literal', [0, -2]], 9, ['literal', [0, large ? -3.2 : -2.2]]),
      },
      paint: { 'text-color': '#14264f', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
    });
  }
  showAirports();
  showPhotos();
  showCharts();
  showNight();
  showClouds();
  showRain();
  showRings();
  showUsAreas();
  showWarnings();
  showStorms();
  showWinds();
  showGps();
  showAreas();
  showTracks();
  showBeacons();
  loadAirports().then((list) => {
    airports = list;
    drawAirports();
    showSky();
    showDelays();
    openLink();
  });
  map.addSource('here', { type: 'geojson', data: collection([]) });
  map.addLayer({
    id: 'here', type: 'circle', source: 'here', layout: { visibility: 'none' },
    paint: { 'circle-radius': 7, 'circle-color': SELECTED, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 },
  });
  map.addSource('trail', { type: 'geojson', data: collection([]) });
  map.addSource('tip', { type: 'geojson', data: collection([]) }); // from the last report to the plane
  map.addSource('rings', { type: 'geojson', data: collection([]) });
  map.addLayer({ id: 'rings', type: 'line', source: 'rings', filter: ['has', 'title'], paint: { 'line-color': '#5a6b8c', 'line-width': 1.2, 'line-opacity': 0.8 } });
  map.addLayer({
    id: 'rings-middle', type: 'circle', source: 'rings', filter: ['!', ['has', 'title']],
    paint: { 'circle-radius': 3, 'circle-color': '#5a6b8c', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 },
  });
  map.addLayer({
    id: 'rings-text', type: 'symbol', source: 'rings', filter: ['has', 'title'],
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 260, 'text-field': ['get', 'title'], 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
    paint: { 'text-color': '#33415f', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  });
  map.addSource('measured', { type: 'geojson', data: collection([]) });
  map.addSource('ahead', { type: 'geojson', data: collection([]) });
  map.addSource('planes', { type: 'geojson', data: collection([]) });
  map.addSource('bumps', { type: 'geojson', data: collection([]) });
  map.addLayer({
    id: 'bumps', type: 'line', source: 'bumps', layout: { 'line-cap': 'round' },
    paint: { 'line-color': ['match', ['get', 'level'], 2, '#d9480f', '#f2a33a'], 'line-width': 7, 'line-opacity': 0.75 },
  });
  map.addLayer({
    id: 'ahead', type: 'line', source: 'ahead',
    paint: { 'line-color': SELECTED, 'line-width': 1.5, 'line-dasharray': [2, 3] },
  });
  const seen = ['!=', ['get', 'kind'], 'unseen'];
  const layout = { 'line-cap': 'round', 'line-join': 'round' };
  const unseen = ['!', seen];
  const guess = (source, color) => {
    map.addLayer({ id: `${source}-guess-edge`, type: 'line', source, filter: unseen, paint: { 'line-color': '#fff', 'line-width': 5, 'line-opacity': 0.6 } });
    map.addLayer({ id: `${source}-guess`, type: 'line', source, filter: unseen, paint: { 'line-color': color, 'line-width': 2, 'line-dasharray': [1, 2] } });
  };
  const byHeight = ['match', ['get', 'kind'], ...BANDS.flatMap(({ id, color }) => [id, color]), BANDS[0].color];
  map.addSource('ends', { type: 'geojson', data: collection([]) });
  map.addLayer({
    id: 'ends', type: 'circle', source: 'ends',
    paint: { 'circle-radius': 4.5, 'circle-color': SELECTED, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
  });
  map.addLayer({
    id: 'ends-name', type: 'symbol', source: 'ends', maxzoom: 7, // closer in, the airports have names of their own
    layout: { 'text-field': ['get', 'code'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, 0.6], 'text-anchor': 'top', 'text-allow-overlap': true },
    paint: { 'text-color': SELECTED, 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
  });
  const ownColor = ['get', 'color'];
  for (const source of ['compared', 'compared-now']) {
    map.addSource(source, { type: 'geojson', data: collection([]) });
    const known = ['all', ['==', ['geometry-type'], 'LineString'], seen];
    map.addLayer({ id: `${source}-edge`, type: 'line', source, layout, filter: known, paint: { 'line-color': '#fff', 'line-width': 6 } });
    map.addLayer({ id: source, type: 'line', source, layout, filter: known, paint: { 'line-color': ownColor, 'line-width': 3 } });
    guess(source, ownColor);
  }
  map.addLayer({
    id: 'compared-ring', type: 'circle', source: 'compared-now', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-radius': 17, 'circle-color': '#fff', 'circle-opacity': 0.35, 'circle-stroke-color': ownColor, 'circle-stroke-width': 3 },
  });
  map.addSource('mine-now', { type: 'geojson', data: collection([]) });
  map.addLayer({
    id: 'mine-ring', type: 'circle', source: 'mine-now',
    paint: { 'circle-radius': 17, 'circle-color': '#fff', 'circle-opacity': 0.35, 'circle-stroke-color': '#1d63c4', 'circle-stroke-width': 3 },
  });
  map.addSource('led', { type: 'geojson', data: collection([]) }); // what a list points at
  map.addLayer({
    id: 'led-ring', type: 'circle', source: 'led', filter: ['!', ['get', 'place']],
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, ['case', ['get', 'small'], 7, 20], 13, 20], 'circle-stroke-width': ['case', ['get', 'small'], 2, 3],
      'circle-color': SELECTED, 'circle-opacity': 0.15, 'circle-stroke-color': SELECTED,
    },
  });
  map.addLayer({
    id: 'led-place', type: 'circle', source: 'led', filter: ['get', 'place'],
    paint: { 'circle-radius': 24, 'circle-color': SELECTED, 'circle-opacity': 0.15, 'circle-stroke-color': SELECTED, 'circle-stroke-width': 3, 'circle-translate': [0, -BADGE] },
  });
  map.addSource('earlier', { type: 'geojson', data: collection([]) });
  map.addLayer({ id: 'earlier-edge', type: 'line', source: 'earlier', layout, filter: seen, paint: { 'line-color': '#fff', 'line-width': 6 } });
  map.addLayer({ id: 'earlier', type: 'line', source: 'earlier', layout, filter: seen, paint: { 'line-color': EARLIER, 'line-width': 3 } });
  guess('earlier', EARLIER);
  for (const source of ['trail', 'tip']) {
    map.addLayer({ id: `${source}-edge`, type: 'line', source, layout, filter: seen, paint: { 'line-color': '#fff', 'line-width': 6 } });
  }
  for (const source of ['trail', 'tip']) {
    map.addLayer({ id: source, type: 'line', source, layout, filter: seen, paint: { 'line-color': byHeight, 'line-width': 3 } });
    guess(source, BANDS[0].color);
  }
  const looks = {
    'icon-image': ['get', 'icon'],
    'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.35, 5, 0.65, 8, 1, 11, 1.25],
    'icon-rotate': ['get', 'track'],
    'icon-rotation-alignment': 'map',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'text-field': ['step', ['zoom'], '', 7, ['get', 'name']],
    'text-font': ['Noto Sans Regular'],
    'text-size': 11,
    'text-offset': ['interpolate', ['linear'], ['get', 'reach'], 10, ['literal', [0, 1.25]], 19, ['literal', [0, 2.15]]], // names keep clear of large planes
    'text-anchor': 'top',
    'text-max-width': 20,
    'text-optional': true,
  };
  const paint = { 'text-color': '#14264f', 'text-halo-color': '#fff', 'text-halo-width': 1.5 };
  // Planes on the ground are small marks without a name until there is room for them. Else they pile up on every airport.
  const parked = (small, full) => ['case', ['get', 'small'], small, full];
  map.addLayer({
    id: 'planes', type: 'symbol', source: 'planes', filter: ['!', ['get', 'chosen']], paint,
    layout: {
      ...looks,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 2, parked(0.2, 0.35), 5, parked(0.3, 0.65), 8, parked(0.4, 1), 11, parked(0.6, 1.25), 13, 1.25],
      'text-field': ['step', ['zoom'], '', 7, parked('', ['get', 'name']), 11.5, ['get', 'name']],
      'symbol-sort-key': ['case', ['get', 'ground'], 0, 1],
    },
  });
  // The selected plane gets its own layer, so it and its name are never hidden by others.
  map.addLayer({
    id: 'selected', type: 'symbol', source: 'planes', filter: ['get', 'chosen'],
    paint: { ...paint, 'text-color': SELECTED },
    layout: { ...looks, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true },
  });
  const drawn = ['==', ['geometry-type'], 'LineString'];
  map.addSource('flown', { type: 'geojson', data: collection([]) });
  map.addLayer({ id: 'flown', type: 'line', source: 'flown', filter: drawn, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#0f7b5f', 'line-width': 2.5, 'line-opacity': 0.85 } });
  map.addLayer({
    id: 'flown-dots', type: 'circle', source: 'flown', filter: ['!', drawn],
    paint: { 'circle-radius': 4, 'circle-color': '#0f7b5f', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 },
  });
  map.addLayer({
    id: 'flown-name', type: 'symbol', source: 'flown', filter: ['has', 'code'],
    layout: { 'text-field': ['get', 'code'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.5] },
    paint: { 'text-color': '#0b5c47', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  });
  map.addSource('mine', { type: 'geojson', data: collection([]) });
  const [flownWay, comingWay] = [['==', ['get', 'part'], 'done'], ['==', ['get', 'part'], 'next']];
  map.addLayer({ id: 'mine-done', type: 'line', source: 'mine', filter: flownWay, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#1d63c4', 'line-width': 1.5, 'line-opacity': 0.55 } });
  map.addLayer({ id: 'mine-next', type: 'line', source: 'mine', filter: comingWay, paint: { 'line-color': '#1d63c4', 'line-width': 2.5, 'line-dasharray': [3, 1.5] } });
  map.addLayer({
    id: 'mine-dots', type: 'circle', source: 'mine', filter: ['has', 'code'],
    paint: { 'circle-radius': 4.5, 'circle-color': '#1d63c4', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 },
  });
  map.addLayer({
    id: 'mine-name', type: 'symbol', source: 'mine', filter: ['has', 'code'],
    layout: { 'text-field': ['get', 'code'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.5] },
    paint: { 'text-color': '#143f7d', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  });
  map.addLayer({
    id: 'mine-here', type: 'symbol', source: 'mine-now',
    layout: {
      'icon-image': ['get', 'icon'], 'icon-size': looks['icon-size'], 'icon-rotate': ['get', 'track'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true,
      'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-anchor': 'bottom', 'text-offset': [0, -1.6], 'text-allow-overlap': true,
    },
    paint: { 'text-color': '#143f7d', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  });
  map.addLayer({ id: 'measured-edge', type: 'line', source: 'measured', filter: drawn, paint: { 'line-color': '#fff', 'line-width': 5 } });
  map.addLayer({ id: 'measured', type: 'line', source: 'measured', filter: drawn, paint: { 'line-color': '#14264f', 'line-width': 2 } });
  map.addLayer({
    id: 'measured-dots', type: 'circle', source: 'measured', filter: ['has', 'dot'],
    paint: { 'circle-radius': 5, 'circle-color': '#14264f', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
  });
  map.addLayer({
    id: 'measured-text', type: 'symbol', source: 'measured', filter: ['has', 'text'],
    layout: { 'text-field': ['get', 'text'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-allow-overlap': true },
    paint: { 'text-color': '#14264f', 'text-halo-color': '#fff', 'text-halo-width': 3 },
  });
  // Above the planes, which crowd around the very airports with delays.
  map.addSource('delays', { type: 'geojson', data: collection([]), attribution: 'Delays: <a href="https://nasstatus.faa.gov/">FAA</a>' });
  map.addLayer({
    id: 'delays', type: 'circle', source: 'delays',
    paint: { 'circle-radius': 7, 'circle-color': WARNING, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
  });
  map.addLayer({
    id: 'delays-name', type: 'symbol', source: 'delays',
    layout: {
      'text-field': ['format', ['get', 'iata'], {}, '\n', {}, ['get', 'label'], { 'font-scale': 0.9 }], 'text-font': ['Noto Sans Bold'], 'text-size': 13,
      'text-variable-anchor': ['right', 'left', 'top', 'bottom'], 'text-radial-offset': 0.9, 'text-justify': 'auto', // New York alone has three
    },
    paint: { 'text-color': '#8a3f00', 'text-halo-color': '#fff', 'text-halo-width': 2.5 },
  });
  for (const { id, paint } of map.getStyle().layers) if (!lightPaint.has(id)) lightPaint.set(id, paint ?? {});
  showTheme();
  requestAnimationFrame(frame);
  load();
});

/** Where on the screen a place is. Past the date line, the map shows places a whole turn further on. */
function spotOf([lon, lat]) {
  const turns = map.getRenderWorldCopies() ? 360 * Math.round((map.getCenter().lng - lon) / 360) : 0;
  return map.project([lon + turns, lat]);
}

const placeText = ({ iata, icao, city }) => [`${iata} / ${icao}`, city].filter(Boolean).join(', ');

/** The plane (with an id) or airport (with an icao code) closest to a place on the screen. Neither where a pilot's report is closer. */
function nearestAt(point) {
  if (!map.getLayer('selected')) return {};
  const pad = 8;
  const box = [[point.x - pad, point.y - pad], [point.x + pad, point.y + pad]];
  const distance = ({ geometry, properties }) => {
    const p = spotOf(geometry.coordinates);
    const under = properties.small && map.getZoom() < 12 ? 10 : 0; // a flying plane or the airport's pin covers parked ones
    return Math.hypot(p.x - point.x, p.y - (properties.icao && !properties.label ? BADGE : 0) - point.y) + under;
  };
  const found = map.queryRenderedFeatures(box, { layers: ['planes', 'selected', 'airports-small', 'airports-large', 'delays', 'reports'] });
  const over = found.filter(({ layer }) => layer.id === 'delays'); // these marks cover the planes below them
  return (over.length ? over : found).sort((a, b) => distance(a) - distance(b))[0]?.properties ?? {};
}

let pointed = null; // where the mouse is on the map

map.on('click', (e) => {
  const { id, icao } = nearestAt(e.point);
  if (wall) return; // a board is for looking at
  if ($('measure').open) return measureTo(e.lngLat, id, icao);
  if (icao) return openAirport(airports.find((a) => a.icao === icao));
  closeAirport();
  select(id ?? null);
  if (!id) openNotes(e);
});
map.on('mousemove', (e) => {
  const { id, icao } = nearestAt(e.point);
  const note = !id && !icao && map.getLayer('beacons') && map.queryRenderedFeatures(e.point, { layers: ['beacons', 'reports', 'tracks', 'tracks-later'] }).length;
  map.getCanvas().style.cursor = $('measure').open ? 'crosshair' : id || icao || note ? 'pointer' : '';
  pointed = e.point;
  showHint(id, icao);
});
map.on('mouseout', () => {
  pointed = null;
  hintAgain();
});
for (const event of ['movestart', 'moveend', 'click']) map.on(event, () => hintAgain());
map.on('dragstart', () => follow(false));
// The map library misses the end of a drag over one of the page's boxes. Until the mouse moved again, the map would not go anywhere.
document.addEventListener('mouseup', ({ target }) => {
  if (!map.dragPan.isActive() || map.getCanvasContainer().contains(target)) return;
  map.dragPan.disable();
  map.dragPan.enable();
}, { capture: true });

// ---- What the mouse points at ----

const mouse = matchMedia('(hover: hover)'); // a finger opens what it touches

/** A card next to the mouse says what a plane or an airport is, so that nobody has to open it to know. */
function showHint(id, icao) {
  const plane = id && id !== selectedId ? shown().get(id) : null;
  const place = icao && icao !== airport?.icao ? airports.find((a) => a.icao === icao) : null;
  const card = $('hint');
  card.hidden = !pointed || !(plane || place) || !mouse.matches || Boolean(wall) || map.isMoving();
  if (card.hidden) return;
  const alert = plane && emergencyText(plane);
  $('h-name').textContent = plane ? nameOf(plane) : place.name;
  $('h-what').textContent = plane ? whatText(plane) : placeText(place);
  $('h-does').textContent = plane ? doesText(plane) : '';
  $('h-alert').textContent = alert ?? '';
  $('h-alert').hidden = !alert;
  card.classList.toggle('place', !plane);
  const { offsetWidth: width, offsetHeight: height } = card;
  const x = pointed.x + 16 + width > innerWidth - 8 ? pointed.x - 12 - width : pointed.x + 16;
  const y = pointed.y + 18 + height > innerHeight - 8 ? pointed.y - 12 - height : pointed.y + 18;
  card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

/** Planes move on under a mouse that rests. */
function hintAgain() {
  const { id, icao } = pointed ? nearestAt(pointed) : {};
  showHint(id, icao);
}

// ---- What a list points at ----

const leads = new WeakMap(); // row of a list -> what it is about: the id of a plane, a test for planes, or an airport
let led = null; // the last one pointed at, and when that was seen
const among = (list) => (plane) => list.some(({ id }) => id === plane.id);

function leading(row, about) {
  leads.set(row, about);
  row.dataset.leads = '';
  return row;
}

/** While someone points at a row of a list, its planes or its airport have a ring on the map. */
function drawLed(t = time(), ms = performance.now()) {
  const row = (mouse.matches && document.querySelector('[data-leads]:hover')) || document.querySelector('[data-leads]:focus-visible');
  if (row) led = { about: leads.get(row), ms };
  else if (!led || ms - led.ms < 300) return; // a list that has just changed is under the mouse again in a moment
  else led = null;
  const about = led?.about;
  const place = about?.icao;
  const test = typeof about === 'function' ? about : ({ id }) => id === about;
  const ring = (coordinates, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates } });
  const rings = !about || place ? [] : [...shown().values()].filter((plane) => plane.id !== selectedId && visible(plane) && test(plane))
    .map((plane) => ring(displayed(plane, t, ms), { place: false, small: Boolean(plane.onGround) && test === about })); // a whole fleet may be parked at one airport
  if (place && $('show-airports').checked) rings.push(ring([about.lon, about.lat], { place: true }));
  map.getSource('led')?.setData(collection(rings));
}
for (const event of ['pointerover', 'focusin']) {
  document.addEventListener(event, ({ target }) => target.closest?.('[data-leads]') && drawLed());
}

// ---- Selected flight ----

const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

/** Where the open panel reaches the middle of the map, centre planes in the space above it. */
function clearOfPanel() {
  if (wall) return [0, 0]; // boards have a place of their own
  const panel = $('strip').hidden ? $('airport') : $('strip');
  const { left: edge, right, height } = panel.getBoundingClientRect();
  const { top, bottom, left, right: end } = map.getPadding(); // a globe that was moved aside stays there
  const covers = right > innerWidth / 2 && !(panelBeside() && panel.classList.contains('folded'));
  const [x, y] = !covers ? [0, 0] : panelBeside() ? [(edge - innerWidth) / 2, 0] : [0, -height / 2];
  return [x + (end - left) / 2, y + (bottom - top) / 2];
}

let untouched = false; // whether the reader has left the map alone since opening a flight or airport
map.on('movestart', (e) => {
  if (e.originalEvent) untouched = false;
});

/** Moves the map when a panel covers the plane or airport it is about, because the panel grew, the plane flew there or the phone was turned. */
function keepClear(turned = false) {
  const plane = shown().get(selectedId);
  const here = airport ? [airport.lon, airport.lat] : plane && displayed(plane);
  if (wall || !untouched || !here) return;
  if (map.isMoving()) return void map.once('moveend', () => keepClear(turned));
  const { left, right, top, bottom } = $(airport ? 'airport' : 'strip').getBoundingClientRect();
  const { x, y } = spotOf(here);
  if (!turned && (x < left || x > right || y < top - 24 || y > bottom)) return;
  map.easeTo({ center: here, offset: clearOfPanel(), animate: !calm.matches });
}
let wasBeside = panelBeside();
map.on('resize', () => {
  if (wasBeside === panelBeside()) return;
  wasBeside = !wasBeside;
  keepClear(true);
});
const panelWatch = new ResizeObserver(() => {
  const height = Math.max($('strip').offsetHeight, $('airport').offsetHeight);
  document.documentElement.style.setProperty('--panel', `${height}px`); // the search box ends above it
  if (!height && Object.values(map.getPadding()).some(Boolean)) map.easeTo({ padding: NO_PADDING, animate: !calm.matches });
  keepClear();
});
panelWatch.observe($('strip'));
panelWatch.observe($('airport'));

/** The open plane or airport, as [name, place]. */
function openPlace() {
  const plane = shown().get(selectedId);
  return airport ? [airport.iata, [airport.lon, airport.lat]] : plane && [nameOf(plane), displayed(plane)];
}

/** A button leads back to what is open once it is off the map or under the page's own boxes. Its arrow shows the way there. */
function showBack() {
  if (map.isMoving() && !$('back').hidden) return; // it stays while someone looks around
  const [name, here] = openPlace() || [];
  $('back').hidden = !name || Boolean(wall) || embedded || map.isMoving();
  if ($('back').hidden) return;
  const reader = readerNow();
  const spot = spotOf(here);
  const [lon, lat] = here;
  const faces = !reader || facesReader({ lon, lat }, reader);
  const under = [document.querySelector('.finder'), $(airport ? 'airport' : 'strip')].map((box) => box.getBoundingClientRect())
    .some(({ left, right, top, bottom }) => spot.x > left && spot.x < right && spot.y > top && spot.y < bottom);
  $('back').hidden = faces && !under && spot.x >= 0 && spot.x <= innerWidth && spot.y >= 0 && spot.y <= innerHeight;
  const { lng, lat: middle } = map.getCenter();
  const way = faces ? (Math.atan2(spot.x - innerWidth / 2, innerHeight / 2 - spot.y) * 180) / Math.PI : bearing({ lon: lng, lat: middle }, { lon, lat }) - map.getBearing();
  $('back').firstChild.style.transform = `rotate(${Math.round(way)}deg)`;
  $('back-to').textContent = `Back to ${name}`;
}
map.on('moveend', showBack);
$('back').addEventListener('click', () => {
  const [, center] = openPlace() || [];
  $('back').hidden = true;
  if (!center) return;
  untouched = true;
  map.flyTo({ center, offset: clearOfPanel(), animate: !calm.matches });
});

function follow(on) {
  following = on;
  $('follow').setAttribute('aria-pressed', on);
  $('follow').textContent = on ? 'Following' : 'Follow';
}

function select(id) {
  if (id === selectedId) return;
  selectedId = id;
  untouched = true;
  trail = [];
  earlier = [];
  facts = {};
  showEarlier();
  route = usual = null;
  showEnds();
  air = null;
  airAskedAt = 0;
  bumps = null;
  drawBumps();
  follow(false);
  const plane = shown().get(id);
  $('s-route').textContent = 'Looking up the route';
  $('s-line').hidden = true;
  $('s-from').replaceChildren();
  $('s-to').replaceChildren();
  $('s-airline').textContent = '';
  $('s-photo').hidden = true;
  $('s-credit').textContent = 'Looking for a photo';
  if (plane) {
    trail = [...memory.path(id)];
    loadRoute(plane);
    loadPath(id).then(() => selectedId === id && !usual?.callsign && ($('s-route').textContent = 'No route, as it sends no callsign'));
    loadAircraft(plane);
    loadPhoto(id);
    loadAreas().then((list) => (areas = list), () => {}); // for the panel, which does without if need be
    foldCredits();
  }
  creditAreas();
  showOpened(plane && flightItem(plane), 'save', 'share');
  showStrip();
  $('strip').scrollTop = 0;
  if (plane) foldLists();
  draw();
}

/** On short screens a long open list would cover a panel that has just opened. */
function foldLists() {
  const panel = document.querySelector('.strip:not([hidden])');
  if (!panel) return;
  if (!document.querySelector('.tools > [open]')) showAllTools(false); // else the way back to the open one stays as it was
  const { left, top } = panel.getBoundingClientRect();
  const { right, bottom } = document.querySelector('.finder').getBoundingClientRect();
  if (left > right || bottom < top - 120) return; // beside it, or above it with room to grow
  for (const id of ['mine', 'filters', 'summary', 'world', 'versus', 'near', 'watch', 'places', 'between', 'measure', 'log']) $(id).open = false;
}

/** On small screens the open map credits would cover the panel. They stay one tap away. */
function foldCredits() {
  const credits = document.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact'); // wider maps show them along the bottom
  credits?.classList.remove('maplibregl-compact-show');
  credits?.removeAttribute('open');
}

/** A path from the server, with the reports that this page saw itself. */
function joined(path, reports) {
  const known = (p) => reports.some((q) => Math.abs(q.time - p.time) < 15);
  return [...withSpeeds(path).filter((p) => !known(p)), ...reports].sort((a, b) => a.time - b.time);
}

/** The flight so far, where a free source has it. Otherwise the path starts from now. */
async function loadPath(id, tries = 3) {
  if (!/^[0-9a-f]{6}$/.test(id)) return;
  const again = (seconds) => tries > 1 && setTimeout(() => selectedId === id && loadPath(id, tries - 1), seconds * 1000);
  try {
    const { path, callsign, earlier: before = [], model, built, partial } = await api('/api/track', { id });
    if (selectedId !== id) return;
    if (callsign && usual && !usual.callsign) { // it sent one earlier on this flight
      for (const plane of [planes.get(id), shown().get(id)]) if (plane) plane.callsign ||= callsign;
    }
    facts = { model, built };
    if (before.length && !earlier.length) {
      earlier = before.reverse();
      showEarlier();
    }
    showStrip();
    trail = joined(path, trail);
    aim();
    if (partial) again(20);
  } catch (error) {
    if (error.retryAfter <= 120) again(error.retryAfter);
  }
}

const EARLIER = '#6a4c93';
const today = (seconds) => {
  const day = (ms) => new Date(ms).toDateString();
  const at = onThisClock(seconds);
  return `${clockAt(seconds)}${day(at) === day(Date.now()) ? '' : at > Date.now() ? ' tomorrow' : ' yesterday'}`;
};

/** The flights the plane made before. Picking one draws it on the map, and picking it again takes it away. */
function showEarlier() {
  earlierShown = null;
  map.getSource('earlier')?.setData(collection([]));
  $('s-earlier').hidden = $('s-earlier-title').hidden = !earlier.length;
  $('s-earlier').replaceChildren(...earlier.map((flight) => {
    const item = document.createElement('li');
    const button = resultButton(flightName(flight.callsign) || 'No callsign', tripText(flight.path, airports, today), () => drawEarlier(flight));
    button.setAttribute('aria-pressed', false);
    item.append(button);
    return item;
  }));
}

function drawEarlier(flight) {
  earlierShown = earlierShown === flight ? null : flight;
  const buttons = $('s-earlier').querySelectorAll('button');
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', earlier[i] === earlierShown));
  map.getSource('earlier').setData(pathLines(earlierShown?.path ?? []));
  if (earlierShown) fitTo(earlierShown.path.map((p) => [p.lon, p.lat]));
}

/** Moves the map until all of these places show, in the space that the panels leave free, but no closer than a zoom of `closest`. */
function fitTo(points, closest = 11) {
  follow(false);
  untouched = false; // the plane may well be out of sight now
  const boxOf = (element) => element.getBoundingClientRect();
  const [finder, key] = ['.finder', '.legend'].map((name) => boxOf(document.querySelector(name)));
  const open = document.querySelector('.strip:not([hidden])');
  const panel = open && boxOf(open);
  const wide = innerWidth > 1060; // narrower maps have the search box above and the panel below
  const beside = panel && panelBeside();
  const padding = {
    top: wide ? 50 : finder.bottom + 24,
    left: wide ? finder.right + 30 : 40,
    right: beside ? innerWidth - panel.left + 30 : wide && key.width ? innerWidth - key.left + 30 : 60,
    bottom: beside ? 50 : panel ? (wide && panel.right < innerWidth / 2 ? 50 : innerHeight - panel.top + 24) : wide ? 50 : innerHeight - key.top + 24,
  };
  // On the smallest screens, some of it may end up behind a panel.
  const fits = (one, two, room) => Math.min(1, room / (padding[one] + padding[two]));
  const [across, down] = [fits('left', 'right', innerWidth - 120), fits('top', 'bottom', innerHeight - 80)];
  for (const side of ['left', 'right']) padding[side] *= across;
  for (const side of ['top', 'bottom']) padding[side] *= down;
  if (shapeOfEarth() === 'globe') {
    // Turning a small globe cannot move its places out from behind a panel, so the globe itself moves.
    const room = { width: innerWidth - padding.left - padding.right, height: innerHeight - padding.top - padding.bottom, view: innerHeight };
    return map.easeTo({ ...globeFit(points, room, closest), padding, duration: 1500, animate: !calm.matches });
  }
  const bounds = boundsOf(points);
  if (bounds[0][0] < -180 || bounds[1][0] > 180) map.setRenderWorldCopies(true); // both sides of the date line at once
  map.fitBounds(bounds, { padding, maxZoom: closest, animate: !calm.matches });
}

/** From where the flight started to where it is going, as far as either is known. */
function wholeRoute() {
  const plane = shown().get(selectedId);
  const path = flown().map((p) => [p.lon, p.lat]);
  const here = displayed(plane);
  if (!route || $('s-line').hidden) return [...path, here];
  const from = path.length ? [[route.origin.lon, route.origin.lat], ...path] : greatCircle(route.origin, { lon: here[0], lat: here[1] });
  return [...from, ...greatCircle({ lon: here[0], lat: here[1] }, route.destination)];
}
$('s-whole').addEventListener('click', () => fitTo(wholeRoute()));

/** Marks the airports at both ends of the usual route. */
function showEnds() {
  map.getSource('ends')?.setData(collection(route ? [route.origin, route.destination].map(({ code, lon, lat }) => ({
    type: 'Feature', properties: { code }, geometry: { type: 'Point', coordinates: [lon, lat] },
  })) : []));
}

const place = (element, airport) => {
  const code = document.createElement('b');
  code.textContent = airport.code;
  element.replaceChildren(code, airport.city);
};

/** Runs again when a plane sends another callsign, or its first. */
async function loadRoute({ id, callsign }) {
  usual = { callsign, airline: '', routes: [] };
  if (!callsign) return;
  const found = await routesOf(callsign, airports.length ? airports : await loadAirports().catch(() => []));
  if (selectedId !== id || usual.callsign !== callsign) return;
  usual = { callsign, ...found };
  showAirline(shown().get(id));
  route = null;
  if (aim()) return;
  $('s-route').textContent = 'No known route for this flight';
  $('s-line').hidden = true;
  showEnds();
}

/** The airline, and the callsign where that is not what the flight is called already. */
function showAirline(plane) {
  const { callsign } = plane ?? {};
  const isNumber = callsign && flightName(callsign) !== callsign;
  const call = isNumber ? `callsign ${callsign}` : /^[A-Z]{3}\d/.test(callsign ?? '') && 'flight number not known';
  const text = [usual?.airline, call].filter(Boolean).join(', ');
  const line = text && text[0].toUpperCase() + text.slice(1);
  if ($('s-airline').textContent !== line) $('s-airline').textContent = line;
}

/**
 * Finds the leg of its route that the plane is on. The path it flew helps, once it is known: it also shows whether a
 * route is listed backwards. Tells whether the panel shows another leg now.
 */
function aim() {
  const plane = shown().get(selectedId);
  if (!plane || !usual) return false;
  const start = (!plane.onGround && trail.filter((p) => p.onGround).at(-1)) || trail[0];
  const leg = legOn(usual.routes, plane, start);
  if (!leg) return false;
  const turned = start ? turnedRoute(leg, start, plane) : leg;
  if (route && turned.origin.code === route.origin.code && turned.destination.code === route.destination.code) return false;
  route = turned;
  placeEnds();
  return true;
}

function placeEnds() {
  place($('s-from'), route.origin);
  place($('s-to'), route.destination);
  const lands = document.createElement('span');
  lands.id = 's-lands';
  $('s-to').append(lands);
  $('s-line').hidden = false;
  showEnds();
  showStrip();
}

async function loadAircraft(plane) {
  const found = await findAircraft(plane.id);
  const current = planes.get(plane.id) ?? plane;
  if (!found) return;
  // Model names never change, so they can ride along with the plane.
  models.set(plane.id, found.model);
  current.registration ??= found.registration;
  if (selectedId === plane.id) showStrip();
}

async function loadPhoto(id) {
  const photo = await findPhoto(id);
  if (selectedId !== id) return;
  if (!photo) {
    $('s-credit').textContent = 'No photo available';
    return;
  }
  $('s-photo').src = photo.src;
  $('s-photo').alt = `Aircraft ${shown().get(id)?.registration ?? id.toUpperCase()}`;
  $('s-photo').hidden = false;
  const link = document.createElement('a');
  link.href = photo.link;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = `Photo: ${photo.photographer}`;
  link.title = `${photo.photographer}, on Planespotters.net`;
  $('s-credit').replaceChildren(link);
}

const models = new Map(); // id -> full model name

function showRoute(plane) {
  if (!route) return;
  const [lon, lat] = displayed(plane);
  const progress = routeProgress(route, { lon, lat });
  const astray = progress && isAstray(route, flown(), { ...plane, lon, lat });
  if ((!progress || astray) && aim()) return;
  $('s-line').hidden = !progress || astray;
  if ($('s-line').hidden) {
    $('s-route').textContent = astray ? `Flying away from ${route.destination.city}, so it may have turned back` : 'This flight has left its usual route';
    $('s-lands').textContent = '';
    return;
  }
  $('s-line').style.setProperty('--done', `${(progress.fraction * 100).toFixed(1)}%`);
  const miles = `${distanceText(progress.left)} to go`;
  const minutes = minutesLeft(progress.left, plane.speed);
  const text = plane.onGround
    ? 'Usual route'
    : `Usual route, ${miles}${minutes ? `, about ${durationText(minutes)}` : ''}`;
  if ($('s-route').textContent !== text) $('s-route').textContent = text;
  const zone = minutes && !plane.onGround && airports.find(({ iata }) => iata === route.destination.code)?.zone;
  const landing = zone ? landingText(zone, onThisClock(moment() + minutes * 60)) : '';
  if ($('s-lands').textContent !== landing) $('s-lands').textContent = landing;
}

let air = null; // the forecast around the selected plane
let airAskedAt = 0;

function showAir(plane) {
  const flying = !plane.onGround && plane.altitude != null;
  const measured = flying && measuredAir(plane);
  if (flying && !measured && !document.hidden && needsAir(air, plane) && Date.now() - airAskedAt > 60_000) loadAir(plane);
  const text = measured ? `${airText(measured)}, measured by the plane` : flying && air ? airText(airAt(air, plane)) : '';
  const instruments = instrumentsText(plane);
  $('s-air').hidden = !text && !instruments;
  $('s-air-credit').hidden = !text || Boolean(measured);
  if ($('s-air-text').textContent !== text) $('s-air-text').textContent = text;
  if ($('s-instruments').textContent !== instruments) $('s-instruments').textContent = instruments;
}

async function loadAir(plane) {
  airAskedAt = Date.now();
  const found = await findAir(plane);
  if (selectedId !== plane.id) return;
  air = found;
  showStrip();
}

let bumps = null; // on the way ahead of the selected plane once the reader asked: { places, askedAt, failed }

const canAskBumps = (plane) => route && !$('s-line').hidden && !plane.onGround && replayAt === null && plane.altitude >= LOWEST;

function drawBumps() {
  const ahead = bumps?.places ? stretches(bumps.places).filter(({ level, until }) => level && until > time()) : [];
  map.getSource('bumps')?.setData(collection(ahead.flatMap(({ level, points }) => lines(points, { level }).features)));
}

/** When the sun comes up or goes down for the people on board, on a flight whose route is known. */
function showSun(plane) {
  const known = route && !plane.onGround && plane.speed != null && !$('s-line').hidden;
  const [lon, lat] = displayed(plane);
  const text = known ? sunAheadText(sunAhead({ ...plane, lon, lat }, route.destination, moment()), moment(), durationText) : '';
  $('s-sun').hidden = !text;
  if ($('s-sun').textContent !== text) $('s-sun').textContent = text;
}

function showBumps(plane) {
  const can = canAskBumps(plane);
  $('s-bumps-ask').hidden = !can || Boolean(bumps);
  $('s-bumps').hidden = !can || !bumps;
  map.getLayer('bumps') && map.setLayoutProperty('bumps', 'visibility', can ? 'visible' : 'none');
  if (!can || !bumps) return;
  if (bumps.places && !document.hidden && Date.now() - bumps.askedAt > 30 * 60_000) loadBumps(plane);
  const text = bumps.places ? bumpsText(stretches(bumps.places), time(), durationText) || 'No turbulence estimate for the rest of the flight'
    : bumps.failed ? 'No turbulence estimate right now' : 'Looking at the winds ahead';
  if ($('s-bumps-text').textContent !== text) $('s-bumps-text').textContent = text;
}

async function loadBumps(plane) {
  const wanted = { ...bumps, askedAt: Date.now(), failed: false };
  bumps = wanted;
  const [lon, lat] = displayed(plane);
  try {
    const places = placesAhead({ ...plane, lon, lat }, route.destination, time());
    wanted.places = places.length ? await findBumps(places, plane.altitude) : [];
  } catch {
    wanted.failed = true;
    delete wanted.places;
  }
  if (bumps !== wanted) return; // another flight by now
  drawBumps();
  showStrip();
}

$('s-bumps-ask').addEventListener('click', () => {
  const plane = shown().get(selectedId);
  if (!plane || !canAskBumps(plane)) return;
  loadBumps(plane);
  showStrip();
});

const durationText = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

// Close up, the map has the same tiles already. Further out they are extra, so not for people who save data.
const aprons = createAprons(() => (map.getZoom() >= 13 || !navigator.connection?.saveData) && map.getSource('openmaptiles')?.tiles?.[0]);

/** Where a plane is at its airport, like "By gate A23", or '' while that is not known. */
const groundSpot = (plane) => spotText(plane, aprons.around(plane) ?? []);

/** How often a plane went round lately, as of the moment that the map shows. */
const circling = (path) => circlesOf(until(path), moment());

let runwayLists = {}; // airport code -> its runways, once a plane made it worth loading them
let runwaysAsked = 0;

function runwaysOf(icao) {
  if (Date.now() - runwaysAsked > 60_000 && !Object.keys(runwayLists).length) {
    runwaysAsked = Date.now();
    loadRunways.whole().then((lists) => (runwayLists = lists));
  }
  return runwayLists[icao] ?? [];
}

let lately = { at: -Infinity, landings: [] };

/** The landings that were broken off in the time this page remembers, latest first, as { plane, time, airport, runway }. */
function brokenLately() {
  if (Math.abs(moment() - lately.at) >= 5) { // going through all paths takes a moment
    const landings = [];
    for (const { plane, points } of memory.flights()) {
      if (shape(plane) !== 'jet' || isVehicle(plane)) continue;
      for (const landing of brokenLandings(until(points), airports, runwaysOf)) landings.push({ plane, ...landing });
    }
    lately = { at: moment(), landings: landings.sort((a, b) => b.time - a.time) };
  }
  return lately.landings;
}

function showStrip() {
  const plane = shown().get(selectedId);
  $('strip').hidden = !plane;
  if (!plane) return;
  const whole = route && !$('s-line').hidden ? 'Show whole route' : 'Show whole path';
  if ($('s-whole').textContent !== whole) $('s-whole').textContent = whole;
  $('s-whole').hidden = whole.endsWith('path') && trail.length < 2;
  $('compare').setAttribute('aria-pressed', compared.some(({ id }) => id === selectedId));
  const set = (id, text) => {
    if ($(id).textContent !== text) $(id).textContent = text;
  };
  if (plane.callsign && plane.callsign !== usual?.callsign) { // it has just sent its first one, or another
    loadRoute(plane);
    showOpened(flightItem(plane), 'save', 'share');
  }
  set('s-callsign', nameOf(plane));
  showAirline(plane);
  const kind = models.get(plane.id) ?? TYPES[plane.type] ?? facts.model ?? plane.type ?? categoryText(plane);
  set('s-about', [kind, plane.registration, facts.built && `built in ${facts.built}`].filter(Boolean).join(', ') || 'Aircraft type unknown');
  set('s-altitude', altitudeText(plane));
  set('s-climb', climbText(plane));
  set('s-speed', speedText(plane));
  set('s-heading', headingText(plane));
  set('s-squawk', plane.squawk ?? 'None');
  const silent = Math.max(0, Math.round(moment() - plane.lastContact));
  set('s-seen', `${waitText(silent).replace('seconds', 'sec').replace('minutes', 'min')} ago`);
  const alert = emergencyText(plane) ?? (silent > 60 ? 'Signal lost, showing last known position' : plane.gps === 'bad' ? 'Its GPS is not reliable right now' : null);
  $('s-alert').hidden = !alert;
  set('s-alert', alert ?? '');
  $('look').hidden = Boolean(plane.onGround); // the photos are a blur from this close
  const area = !plane.onGround && areaAt(areas, plane);
  set('s-area', plane.onGround ? groundSpot(plane) : area ? `In the ${area.name} control area` : '');
  const circles = plane.onGround ? null : circling(trail);
  $('s-circles').hidden = !circles;
  set('s-circles', !circles ? '' : circles.misled ? 'Its GPS seems to be misled, as no plane can fly these circles' : `Flying in circles, ${roundsText(circles)}`);
  const broken = brokenLandings(flown(), airports, runwaysOf);
  $('s-broken').hidden = !broken.length;
  set('s-broken', broken.length ? brokenText(broken, clockAt) : '');
  showRoute(plane);
  showAir(plane);
  showSun(plane);
  showBumps(plane);
  showGraphs();
}

// ---- Height and speed graphs ----

const GRAPHS = {
  height: { measure: heightOf, words: (metres) => heightText(metres, unitsNow().height === 'ft' ? 100 : 50) },
  speed: { measure: speedOf, words: (speed) => speedText({ speed }) },
};
let pointedAt = null; // how far along the graphs the reader is pointing, from 0 to 1

let ground = []; // below the selected flight, as { time, value }
let groundFor = '';

/** Reads the ground below the flight, and again every minute as it flies on. */
function loadGround() {
  const [first, last] = [trail[0], trail.at(-1)];
  const wanted = `${selectedId} ${first.time} ${Math.floor((last.time - first.time) / 60)}`;
  if (embedded || wanted === groundFor) return;
  if (!groundFor.startsWith(`${selectedId} `)) ground = [];
  groundFor = wanted;
  setTimeout(async () => {
    if (wanted !== groundFor) return; // the rest of the path came in
    try {
      const found = await groundBelow(trail);
      if (wanted === groundFor) ground = found;
    } catch {} // the graph does without
  }, 800);
}

function showGraphs() {
  const path = flown();
  if (path.length > 1) loadGround();
  const highest = Math.round(Math.max(0, ...ground.map(({ value }) => value)));
  const height = ground.length ? (p) => (p.onGround ? groundAt(ground, p.time) : heightOf(p)) : heightOf; // on the ground planes do not send one
  const graphs = [['height', graphOf(path, height, highest)], ['speed', graphOf(path, speedOf)]];
  $('graphs').hidden = $('s-files').hidden = graphs.some(([, graph]) => !graph);
  if ($('graphs').hidden) return;
  for (const [id, graph] of graphs) {
    const { words } = GRAPHS[id];
    const svg = $(`g-${id}`);
    const mark = svg.querySelector('line');
    svg.querySelector('.area').setAttribute('d', graph.area);
    svg.querySelector('.line').setAttribute('d', graph.line);
    const below = id === 'height' && ground.length > 0;
    if (id === 'height') svg.querySelector('.ground').setAttribute('d', groundShape(ground, graph));
    const top = Math.max(...graph.known.map((p) => p.value));
    const whole = `up to ${words(top)} in ${waitText(graph.span)}${below && highest ? `, over ground up to ${words(highest)}` : ''}`;
    svg.setAttribute('aria-label', `${id === 'height' ? 'Height' : 'Speed'}, ${whole}. Use the arrow keys to read it.`);
    const report = pointedAt === null ? null : reportAt(graph, pointedAt);
    mark.style.visibility = report ? 'visible' : 'hidden';
    if (report) {
      const x = ((report.time - graph.from) / graph.span) * GRAPH.width;
      mark.setAttribute('x1', x);
      mark.setAttribute('x2', x);
    }
    const under = report && below ? `, ground ${words(groundAt(ground, report.time))}` : '';
    $(`g-${id}-text`).textContent = report ? `${words(report.value)} at ${clockAt(report.time)}${under}` : whole;
  }
}

/** Lets people read a graph by pointing at it or with the arrow keys. `show` gets how far along that is, or null. */
function readable(svg, show) {
  let at = null;
  const pointAt = (fraction) => {
    at = fraction === null ? null : Math.min(1, Math.max(0, fraction));
    show(at);
  };
  const toPointer = (e) => {
    const box = svg.getBoundingClientRect();
    pointAt((e.clientX - box.left) / box.width);
  };
  svg.addEventListener('pointermove', toPointer);
  svg.addEventListener('pointerdown', toPointer);
  svg.addEventListener('pointerleave', () => pointAt(null));
  svg.addEventListener('blur', () => pointAt(null));
  svg.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
    if (!step) return;
    e.preventDefault();
    pointAt((at ?? 1) + step);
  });
}
for (const id of Object.keys(GRAPHS)) {
  readable($(`g-${id}`), (at) => {
    pointedAt = at;
    showGraphs();
  });
}

for (const [id, end, type, fileOf] of [
  ['s-kml', 'kml', 'application/vnd.google-earth.kml+xml', kmlOf],
  ['s-csv', 'csv', 'text/csv', (_, path) => csvOf(path)],
]) {
  $(id).addEventListener('click', () => {
    const plane = shown().get(selectedId);
    const path = flown();
    if (!plane || !path.length) return;
    const day = new Date(path[0].time * 1000).toISOString().slice(0, 10);
    download(`${nameOf(plane)}-${day}.${end}`, type, fileOf(`${nameOf(plane)}, ${day}`, path));
  });
}

$('follow').addEventListener('click', () => {
  follow(!following);
  if (following) {
    map.easeTo({ center: displayed(shown().get(selectedId)), offset: clearOfPanel(), zoom: Math.max(map.getZoom(), 8) });
  }
});
$('close').addEventListener('click', () => {
  foldPanel(false);
  select(null);
});

// ---- Flights side by side ----

$('compare').addEventListener('click', () => {
  const plane = shown().get(selectedId);
  if (!plane) return;
  if (compared.some(({ id }) => id === plane.id)) return void stopComparing(plane.id);
  const color = freeColor(compared);
  if (!color) {
    $('compare').textContent = `Only ${COLORS.length} fit`;
    setTimeout(() => ($('compare').textContent = 'Compare'), 2000);
    return;
  }
  const flight = { id: plane.id, color, path: [...trail], routes: usual?.routes ?? [] };
  compared.push(flight);
  loadCompared(flight, plane.callsign);
  showCompared();
  $('versus').open = true;
  foldLists();
  showStrip();
  draw();
});

/** What the flight's own panel would show too. By now the server mostly has it at hand. */
async function loadCompared(flight, callsign, tries = 3) {
  routesOf(callsign, airports).then(({ routes }) => (flight.routes = routes));
  if (!/^[0-9a-f]{6}$/.test(flight.id)) return;
  let wait = 0;
  try {
    const { path, partial } = await api('/api/track', { id: flight.id });
    flight.path = joined(path, flight.path);
    if (partial) wait = 20;
  } catch (error) {
    wait = error.retryAfter;
  }
  if (wait > 0 && wait <= 120 && tries > 1) setTimeout(() => compared.includes(flight) && loadCompared(flight, callsign, tries - 1), wait * 1000);
  showCompared();
}

function stopComparing(id) {
  compared.splice(compared.findIndex((flight) => flight.id === id), 1);
  showCompared();
  showStrip();
  draw();
}

const swatch = (color) => {
  const mark = document.createElement('i');
  mark.style.background = color;
  return mark;
};

/** The type, the route and how far is left, or that the plane has gone quiet. */
function aboutCompared(plane, flight) {
  const silent = Math.round(moment() - plane.lastContact);
  const [lon, lat] = displayed(plane);
  const leg = legOn(flight.routes, { ...plane, lon, lat }, flight.path[0]);
  const progress = leg && routeProgress(leg, { lon, lat });
  const astray = progress && isAstray(leg, until(flight.path), { ...plane, lon, lat });
  return [
    plane.type,
    progress && `${leg.origin.code} to ${leg.destination.code}`,
    silent > 90 ? `last seen ${waitText(silent)} ago` : astray ? `flying away from ${leg.destination.code}` : progress && !plane.onGround && `${distanceText(progress.left)} to go`,
  ].filter(Boolean).join(', ');
}

let comparedShown = '';

function showCompared() {
  $('versus').classList.toggle('on', compared.length > 0);
  $('versus').firstElementChild.textContent = compared.length ? `Comparing ${compared.length === 1 ? '1 flight' : `${compared.length} flights`}` : 'Compare flights';
  if (!$('versus').open) return;
  const flights = compared.map((flight) => ({ flight, plane: shown().get(flight.id) }));
  const [one, two] = flights.map(({ plane }) => plane);
  $('k-note').textContent = !compared.length
    ? `Open a flight and press Compare. Up to ${COLORS.length} fit here, each with its own colour on the map.`
    : compared.length === 1 ? 'Now open another flight and press Compare.' : compared.length === 2 && one && two ? apartText(one, two) : '';
  $('k-table').hidden = !compared.length;
  const rows = flights.map(({ flight, plane }) => {
    const { id, color } = flight;
    const climb = plane ? climbText(plane) : '';
    const direction = climb.startsWith('Up') ? ' ↑' : climb.startsWith('Down') ? ' ↓' : '';
    return { id, color, name: nameOf(plane ?? planes.get(id)), cells: plane ? [altitudeText(plane) + direction, speedText(plane)] : ['', ''], about: plane ? aboutCompared(plane, flight) : 'Not seen at this moment' };
  });
  showComparedGraphs();
  // Rebuilding the table would take the focus away from a button, so only do it when something changed.
  const now = JSON.stringify(rows);
  if (now === comparedShown) return;
  comparedShown = now;
  const focused = document.activeElement?.dataset?.compared;
  $('k-rows').replaceChildren(...rows.flatMap(({ id, color, name, cells, about }) => {
    const [row, more] = [document.createElement('tr'), document.createElement('tr')];
    const head = document.createElement('th');
    head.scope = 'row';
    const open = document.createElement('button');
    open.type = 'button';
    open.dataset.compared = `open ${id}`;
    open.append(swatch(color), name);
    open.addEventListener('click', () => shown().has(id) && goTo(shown().get(id)));
    head.append(open);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.compared = `remove ${id}`;
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Stop comparing ${name}`);
    remove.addEventListener('click', () => stopComparing(id));
    row.append(head, ...[...cells, remove].map((content) => {
      const cell = document.createElement('td');
      cell.append(content);
      return cell;
    }));
    const note = document.createElement('td');
    note.colSpan = 4;
    note.textContent = about;
    more.append(note);
    return [row, more];
  }));
  if (focused) $('versus').querySelector(`[data-compared="${CSS.escape(focused)}"]`)?.focus();
}

let comparedAt = null; // how far along the graphs the reader is pointing, from 0 to 1

function showComparedGraphs() {
  const graphs = Object.entries(GRAPHS).map(([id, { measure, words }]) => [id, words, sharedGraph(compared.map(({ path }) => until(path)), measure)]);
  $('k-graphs').hidden = !compared.length || graphs.some(([, , graph]) => !graph);
  if ($('k-graphs').hidden) return;
  for (const [id, words, graph] of graphs) {
    const [lines, mark] = $(`k-${id}`).children;
    lines.replaceChildren(...graph.lines.map((d, i) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', d);
      line.setAttribute('stroke', compared[i].color);
      return line;
    }));
    const name = document.createElement('b');
    name.textContent = id === 'height' ? 'Height' : 'Speed';
    const whole = `up to ${words(graph.top)} since ${today(graph.from)}`;
    $(`k-${id}`).setAttribute('aria-label', `${name.textContent} of each flight, ${whole}. Use the arrow keys to read it.`);
    mark.style.visibility = comparedAt === null ? 'hidden' : 'visible';
    if (comparedAt === null) {
      $(`k-${id}-text`).replaceChildren(name, ` ${whole}`);
      continue;
    }
    for (const end of ['x1', 'x2']) mark.setAttribute(end, comparedAt * GRAPH.width);
    const at = graph.from + comparedAt * graph.span;
    $(`k-${id}-text`).replaceChildren(name, ` at ${clockAt(at)}`, ...valuesAt(graph, at).map((value, i) => {
      const reading = document.createElement('span');
      reading.append(swatch(compared[i].color), value === null ? 'unknown' : words(value));
      return reading;
    }));
  }
}
for (const id of Object.keys(GRAPHS)) {
  readable($(`k-${id}`), (at) => {
    comparedAt = at;
    showComparedGraphs();
  });
}
$('versus').addEventListener('toggle', showCompared);

// ---- 3D view ----

let endCockpit = null;

function showCockpit() {
  const plane = shown().get(selectedId);
  if (!plane) return $('cockpit').close();
  $('c-name').textContent = nameOf(plane);
  $('c-about').textContent = [altitudeText(plane), speedText(plane), plane.track != null && `heading ${headingText(plane)}`].filter(Boolean).join(', ');
}

$('look').addEventListener('click', () => {
  $('cockpit').showModal();
  showCockpit();
  endCockpit = openCockpit($('c-view'), () => {
    const plane = shown().get(selectedId);
    if (!plane) return null;
    const [lon, lat] = displayed(plane);
    return { lon, lat, altitude: heightOf(plane) ?? 0, heading: plane.track ?? 0 };
  });
});
$('c-close').addEventListener('click', () => $('cockpit').close());
$('cockpit').addEventListener('close', () => {
  endCockpit?.();
  endCockpit = null;
});

// ---- Selected airport ----

function showAirports() {
  for (const id of ['airports-small', 'airports-large']) {
    map.setLayoutProperty(id, 'visibility', $('show-airports').checked || $('show-sky').checked ? 'visible' : 'none');
  }
}
$('show-airports').addEventListener('change', showAirports);

let sky = null; // airport code -> a key of LANDING, while airports are coloured by their weather

function drawAirports() {
  map.getSource('airports')?.setData(collection(airports.map(({ iata, icao, large, lon, lat }) => ({
    type: 'Feature',
    properties: { iata, icao, large, sky: sky ? (sky.get(icao) ?? 'none') : 'plain' },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  }))));
}

async function showSky() {
  const on = $('show-sky').checked;
  showAirports();
  let name = 'Airport weather';
  let found = null;
  if (on) {
    try {
      const { sky: codes } = await api('/api/sky', {});
      found = new Map(Object.entries(codes).flatMap(([level, list]) => list.map((icao) => [icao, level])));
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-sky').checked !== on) return; // switched while loading
  const changed = sky || found;
  sky = found;
  $('sky-name').textContent = name;
  $('sky-key').hidden = !sky;
  if (changed) drawAirports();
}
$('show-sky').addEventListener('change', showSky);
showScale('sky-key', LANDING);

const WEATHER = { conditions: skyText, temperature: temperatureText, wind: windText, visibility: visibilityText };

let weather = null; // the open airport's report
let runways = []; // and its runways

async function openAirport(chosen) {
  select(null);
  untouched = true;
  airport = chosen;
  weather = null;
  runways = [];
  $('a-name').textContent = chosen.name;
  $('a-place').textContent = placeText(chosen);
  $('a-report').textContent = 'Getting the weather report';
  showWeather();
  $('airport').hidden = false;
  $('airport').scrollTop = 0;
  showOpened(airportItem(chosen), 'a-save', 'a-share');
  foldLists();
  foldCredits();
  showTraffic();
  loadWeather(chosen);
  loadDelays(chosen);
  loadForecast(chosen);
  $('a-radio').hidden = true;
  const [found, radio] = await Promise.all([loadRunways(chosen.icao), loadRadio(chosen.icao)]);
  if (airport !== chosen) return;
  runways = found;
  showWeather();
  showRadio(radio);
}

/** What the weather will be like at the airport. Many small ones have no forecast. */
async function loadForecast(chosen) {
  $('a-forecast').hidden = true;
  let forecast = null;
  try {
    ({ forecast } = await api('/api/forecast', { airport: chosen.icao }));
  } catch (error) { // the panel does without for now
    setTimeout(() => airport === chosen && loadForecast(chosen), (error.retryAfter ?? 30) * 1000);
  }
  if (airport !== chosen || !forecast) return;
  const rows = comingWeather(forecast, time()).slice(0, 12).map((part) => forecastRow(part, time(), chosen.zone));
  $('a-forecast').hidden = !rows.length;
  $('a-forecast-list').replaceChildren(...rows.map(({ when, what, sight, more, level }) => {
    const item = document.createElement('li');
    const dot = document.createElement('i');
    dot.style.background = LANDING[level].color;
    dot.title = `${LANDING[level].name} for landing`;
    const head = document.createElement('b');
    head.append(dot, when);
    item.append(head, what, ...[sight, more].filter(Boolean).map((text) => Object.assign(document.createElement('span'), { textContent: text })));
    return item;
  }));
  $('a-forecast-list').scrollLeft = 0;
}

/** Where to hear the airport on an aviation radio. */
function showRadio(rows) {
  $('a-radio').hidden = !rows.length;
  $('a-radio').replaceChildren('Radio in MHz', ...rows.map(([who, ...mhz]) => {
    const item = document.createElement('span');
    const numbers = document.createElement('b');
    numbers.textContent = mhz.join(', ');
    item.append(`${who} `, numbers);
    return item;
  }));
}

async function loadWeather(chosen) {
  let report = null;
  let note = 'No weather report from this airport';
  try {
    ({ weather: report } = await api('/api/weather', { airport: chosen.icao }));
  } catch (error) {
    note = `${error.message} Trying again soon.`;
    setTimeout(() => airport === chosen && loadWeather(chosen), (error.retryAfter ?? 30) * 1000);
  }
  if (airport !== chosen) return;
  weather = report;
  showWeather();
  const age = weather?.time && waitText(Math.max(60, Math.round(time() - weather.time)));
  $('a-report').textContent = weather ? (age ? `Weather reported ${age} ago` : '') : note;
}

/** The FAA's word on flights to and from an airport, for those in the United States. */
async function loadDelays(chosen) {
  $('a-delays').hidden = true;
  if (chosen.country !== 'US') return;
  let text;
  try {
    const { delays } = await api('/api/delays', {});
    text = delays[chosen.iata]?.map((delay) => delayText(delay, today)).join(' ') ?? 'The FAA reports no delays here.';
  } catch {
    return; // the panel does without
  }
  if (airport !== chosen) return;
  $('a-delays').textContent = text;
  $('a-delays').hidden = false;
}

function showWeather() {
  for (const [part, words] of Object.entries(WEATHER)) $(`a-${part}`).textContent = weather ? words(weather) : '';
  $('a-runways').hidden = !runways.length;
  $('a-runway-list').textContent = runwaysText(runways);
  $('a-runway-wind').textContent = runwayWindText(runways, weather);
  showRunwayUse();
}

/** Which runways planes were seen using, which says more than the wind does. */
function showRunwayUse() {
  const text = runways.length ? runwayUseText(runwayUse(airport, runways, memory.paths(), moment())) : '';
  $('a-runway-use').hidden = !text;
  if ($('a-runway-use').textContent !== text) $('a-runway-use').textContent = text;
}

let brokenShown = '';

function showBroken() {
  const landings = brokenLately().filter((landing) => landing.airport === airport).slice(0, 4);
  const now = JSON.stringify(landings.map(({ plane, time, runway }) => [nameOf(plane), time, runway]));
  if (now === brokenShown) return;
  brokenShown = now;
  $('a-broken').hidden = !landings.length;
  $('a-broken').replaceChildren(landings.length > 1 ? 'Landings broken off' : 'Landing broken off', ...landings.map(({ plane, time, runway }) => {
    const button = resultButton(nameOf(plane), `runway ${runway} at ${clockIn(airport.zone, onThisClock(time))}`, () => shown().has(plane.id) && goTo(shown().get(plane.id)), plane.id);
    button.title = 'Climbed away again before it touched the runway';
    return button;
  }));
}

let sunShown = '';

function showLocalTime() {
  const text = airport.zone ? localTimeText(airport.zone, onThisClock(moment())) : '';
  if ($('a-time').textContent !== text) $('a-time').textContent = text;
  const sun = `${airport.icao} ${Math.floor(moment() / 60)}`; // looking for it takes a moment, so only once a minute
  if (sun === sunShown) return;
  sunShown = sun;
  $('a-sun').textContent = airport.zone ? sunTimesText(airport, moment(), (seconds) => clockIn(airport.zone, onThisClock(seconds))) : '';
}

function closeAirport() {
  if (!airport) return;
  airport = null;
  $('airport').hidden = true;
  showOpened(null);
}
$('a-close').addEventListener('click', () => {
  foldPanel(false);
  closeAirport();
});

// ---- Folding the panel on small screens ----

const small = matchMedia('(max-width: 1060px)');
let folded = false;

/** A folded panel is one bar, so that the map shows. It stays folded for the next plane, until it is opened or closed. */
function foldPanel(on) {
  folded = on && small.matches && !embedded;
  for (const [panel, handle] of [['strip', 's-fold'], ['airport', 'a-fold']]) {
    $(panel).classList.toggle('folded', folded);
    $(panel).scrollTop = 0;
    $(handle).setAttribute('aria-expanded', !folded);
  }
}
small.addEventListener('change', () => foldPanel(folded));

for (const [id, handle] of [['strip', 's-fold'], ['airport', 'a-fold']]) {
  const panel = $(id);
  let start = null; // where a finger came down
  $(handle).addEventListener('click', () => foldPanel(!folded));
  panel.addEventListener('click', (e) => folded && !e.target.closest('button') && foldPanel(false));
  // Swipes count only where there is nothing left to scroll.
  panel.addEventListener('touchstart', ({ touches }) => {
    start = touches.length === 1 && panel.scrollTop <= 0 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
  }, { passive: true });
  panel.addEventListener('touchend', ({ changedTouches: [end] }) => {
    if (!start) return;
    const [across, down] = [end.clientX - start.x, end.clientY - start.y];
    start = null;
    if (Math.abs(down) > 45 && Math.abs(down) > 2 * Math.abs(across) && down > 0 !== folded) foldPanel(!folded);
  }, { passive: true });
}

/** Shows or hides what not everyone needs of a flight and an airport. The choice stays for the next ones. */
function showMore(more) {
  for (const [panel, button] of [['strip', 's-more'], ['airport', 'a-more']]) {
    $(panel).classList.toggle('more', more);
    $(button).setAttribute('aria-expanded', more);
    $(button).textContent = more ? 'Fewer details' : 'More details';
  }
}
let more = false;
try {
  more = storage.getItem('more') === 'yes';
} catch {}
showMore(more);
for (const id of ['s-more', 'a-more']) {
  $(id).addEventListener('click', () => {
    more = !more;
    showMore(more);
    try {
      storage.setItem('more', more ? 'yes' : 'no');
    } catch {}
  });
}

// ---- Full-screen boards of airports and flights ----

const WALL_WEATHER = [skyText, temperatureText, windText];
const ends = new Map(); // callsign -> its usual routes, once looked up
let awake = null; // keeps the screen from turning off

async function keepAwake() {
  if (!wall || document.hidden) return;
  try {
    awake = await navigator.wakeLock?.request('screen');
    if (!wall) awake?.release(); // closed while asking
  } catch {} // the battery may be low
}

/** `tour` lists airports, or flights as { id, callsign, name }. */
function openWall(tour, flying = false) {
  replay(null);
  foldPanel(false);
  map.setPadding(NO_PADDING);
  wall = { tour, flying, since: Date.now(), stop: 0 };
  document.body.classList.add('wall');
  document.body.classList.toggle('flying', flying);
  $('wall').hidden = flying;
  $('b-close').hidden = false;
  document.documentElement.requestFullscreen?.().catch(() => {}); // it fills the page anyway
  keepAwake();
  showStop(tour[0]);
}

function closeWall() {
  if (!wall) return;
  wall = null;
  document.body.classList.remove('wall', 'flying', 'still');
  $('wall').hidden = $('b-close').hidden = true;
  awake?.release().catch(() => {});
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  schedule(0);
}

function openAirportWall() {
  const saved = readSaved(storage).filter(({ kind }) => kind === 'airport').map(({ code }) => airports.find(({ icao }) => icao === code)).filter(Boolean);
  openWall(tourOf(airport, saved));
}

/** Starts with the open flight, and goes on with the ones being compared and the saved ones. */
function openFlightWall() {
  const close = [selectedId, ...compared.map(({ id }) => id)].map((id) => shown().get(id)).filter(Boolean);
  const saved = readSaved(storage).filter(({ kind }) => kind === 'flight').map(({ code }) => ({ callsign: code, name: flightName(code) }));
  openWall(flightTour([...close.map((plane) => ({ id: plane.id, callsign: plane.callsign, name: nameOf(plane) })), ...saved]), true);
}

/** Leaves out a flight that is not in the air any more, and goes on with the next. */
function dropStop(stop) {
  const at = wall.tour.indexOf(stop);
  const tour = [...wall.tour.slice(at + 1), ...wall.tour.slice(0, at)];
  if (!tour.length) return closeWall();
  Object.assign(wall, { tour, since: Date.now(), stop: 0 });
  showStop(tour[0]);
}

async function showFlightStop(stop) {
  const isIt = (plane) => (stop.id ? plane.id === stop.id : plane.callsign === stop.callsign);
  let plane = [...shown().values()].find(isIt);
  if (!plane) {
    try {
      plane = (await api('/api/search', { q: stop.callsign })).aircraft.find(isIt);
    } catch {
      return; // the one before stays until the next stop
    }
    if (wall?.tour[wall.stop] !== stop) return;
    if (!plane) return dropStop(stop);
  }
  stop.id = plane.id;
  pick(plane);
  map.jumpTo({ center: displayed(shown().get(plane.id)), zoom: 8 });
  follow(true);
}

function showStop(chosen) {
  map.resize(); // the board takes its share first
  if (wall.flying) return void showFlightStop(chosen);
  if (chosen !== airport) openAirport(chosen);
  map.jumpTo({ center: [chosen.lon, chosen.lat], zoom: 10 });
  showWall();
}

function showWall() {
  if (!wall) return;
  if (!wall.flying && !airport) return closeWall();
  const { stop, left } = stopAt((Date.now() - wall.since) / 1000, wall.tour.length);
  if (stop !== wall.stop) {
    wall.stop = stop;
    return showStop(wall.tour[stop]);
  }
  const next = wall.tour[(stop + 1) % wall.tour.length];
  const say = (id, text) => $(id).textContent !== text && ($(id).textContent = text);
  if (wall.flying) {
    const now = wall.tour[stop];
    if (now.id && !shown().has(now.id)) return dropStop(now);
    return say('s-next', next === now ? 'Save or compare more flights to show them in turn.' : `Next: ${next.name} in ${left} sec`);
  }
  say('b-name', airport.name);
  say('b-place', $('a-place').textContent);
  say('b-clock', airport.zone ? clockThere(airport.zone, onThisClock(time())) : '');
  say('b-weather', weather ? WALL_WEATHER.map((words) => words(weather)).filter((text) => text !== 'Not reported').join(', ') : '');
  say('b-news', [$('a-runway-use'), $('a-delays')].filter((line) => !line.hidden).map((line) => line.textContent).join('. '));
  say('b-next', next === airport ? 'Save more airports to show them in turn.' : `Next: ${next.city || next.name} in ${left} sec`);
  const traffic = airportTraffic(airport, planes.values());
  for (const board of ['arriving', 'departed']) {
    say(`b-${board}-title`, BOARDS[board][0]);
    const rows = boardRows(traffic[board], 9);
    $(`b-${board}`).replaceChildren(...(rows.length ? rows.map(({ plane, miles, name, type }) => boardLine(
      name, otherEnd(legOn(endsOf(plane.callsign), plane), airport), type, distanceText(miles), altitudeText(plane))) : [boardLine('None right now')]));
  }
}

function boardLine(...texts) {
  const line = document.createElement('tr');
  line.append(...texts.map((text) => Object.assign(document.createElement('td'), { textContent: text })));
  return line;
}

/** The usual routes, looked up once for each callsign on the board. */
function endsOf(callsign) {
  if (!ends.has(callsign)) {
    ends.set(callsign, []);
    routesOf(callsign, airports).then(({ routes }) => ends.set(callsign, routes));
  }
  return ends.get(callsign);
}

$('a-wall').addEventListener('click', openAirportWall);
$('s-wall').addEventListener('click', openFlightWall);
$('b-close').addEventListener('click', closeWall);
document.addEventListener('fullscreenchange', () => document.fullscreenElement || closeWall());
document.addEventListener('visibilitychange', keepAwake);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !wall) return;
  e.stopImmediatePropagation(); // the panel behind it stays open
  closeWall();
});

// ---- Keyboard shortcuts ----

$('keys-list').append(...KEYS.map(({ key, does }) => {
  const row = document.createElement('div');
  const name = document.createElement('dt');
  name.append(Object.assign(document.createElement('kbd'), { textContent: key }));
  row.append(name, Object.assign(document.createElement('dd'), { textContent: does }));
  return row;
}));
try {
  $('keys-on').checked = storage.getItem('keys') !== 'off';
} catch {}
$('keys-on').addEventListener('change', () => {
  try {
    storage.setItem('keys', $('keys-on').checked ? 'on' : 'off');
  } catch {}
});
$('keys-open').addEventListener('click', () => $('keys').showModal());
$('keys-close').addEventListener('click', () => $('keys').close());

const byKey = {
  '/': () => $('query').select(),
  '?': () => $('keys').showModal(),
  M: () => ($('key').open = !$('key').open),
  D: () => {
    $('theme').value = isDark() ? 'light' : 'dark';
    $('theme').dispatchEvent(new Event('change'));
  },
  Esc: () => (airport ? closeAirport() : selectedId && select(null)),
};

addEventListener('keydown', (e) => {
  if (embedded || wall || !$('keys-on').checked || document.querySelector('dialog[open]')) return;
  const shortcut = shortcutOf(e);
  if (!shortcut) return;
  const button = shortcut.press?.map($).find((element) => !element.disabled && (shortcut.hidden || element.checkVisibility()));
  if (!button && !byKey[shortcut.key]) return;
  if (shortcut.key !== 'Esc') e.preventDefault(); // or "/" would also be typed into the search box
  if (button) button.click();
  else byKey[shortcut.key]();
});

// The pointer and the button get out of the way when nobody uses them.
let stillTimer = null;
addEventListener('pointermove', () => {
  if (!wall) return;
  clearTimeout(stillTimer);
  document.body.classList.remove('still');
  stillTimer = setTimeout(() => document.body.classList.toggle('still', Boolean(wall)), 4000);
});

const inTheAir = ({ plane, miles }) => `${distanceText(miles)}, ${altitudeText(plane)}`;
const BOARDS = {
  arriving: ['Landing soon', inTheAir],
  departed: ['Just left', inTheAir],
  ground: ['On the ground', ({ plane }) => {
    const spot = embedded ? '' : groundSpot(plane);
    return plane.type && spot ? `${plane.type} ${spot[0].toLowerCase()}${spot.slice(1)}` : spot || (plane.type ?? '');
  }],
};
let boardsShown = '';

function showTraffic() {
  if (!airport) return;
  showLocalTime();
  showRunwayUse();
  showBroken();
  const traffic = airportTraffic(airport, shown().values());
  const rows = Object.entries(BOARDS).map(([board, [title, detail]]) => [
    board, `${title}: ${traffic[board].length}`, traffic[board].slice(0, 4).map((t) => [t.plane.id, nameOf(t.plane), detail(t)]),
  ]);
  // Rebuilding the lists would take the focus away from a button, so only do it when something changed.
  const now = JSON.stringify([airport.icao, rows]);
  if (now === boardsShown) return;
  boardsShown = now;
  const focused = document.activeElement?.dataset?.plane;
  for (const [board, title, list] of rows) {
    $(`a-${board}-title`).textContent = title;
    $(`a-${board}`).replaceChildren(...list.map(([id, name, detail]) => {
      const item = document.createElement('li');
      item.append(resultButton(name, detail, () => shown().has(id) && goTo(shown().get(id)), id));
      item.firstChild.dataset.plane = id;
      return item;
    }));
  }
  if (focused) $('airport').querySelector(`[data-plane="${CSS.escape(focused)}"]`)?.focus();
}

$('a-plan').addEventListener('click', () => {
  const { lon, lat } = airport;
  $('a-close').click(); // it would hide most of the airport
  map.flyTo({ center: [lon, lat], offset: [0, 0], zoom: Math.max(map.getZoom(), 14.6), animate: !calm.matches });
});

function goToAirport(chosen) {
  clearSearch();
  openAirport(chosen);
  map.flyTo({ center: [chosen.lon, chosen.lat], offset: clearOfPanel(), zoom: Math.max(map.getZoom(), 9), animate: !calm.matches });
}

// ---- Saving and sharing ----

const flightItem = (plane) => ({ kind: 'flight', code: plane.callsign });
const airportItem = (a) => ({ kind: 'airport', code: a.icao });
let opened = null; // what the open panel shows, in a form that can be saved and shared

/** Puts what is open into the page's address, and sets the panel's buttons to match. */
function showOpened(item, save, share) {
  opened = isItem(item) ? item : null; // planes without a callsign cannot be found again later
  if (item) {
    $(save).hidden = $(share).hidden = !opened;
    $(share).textContent = 'Copy link';
    if (opened) showSaved(save, isSaved(storage, opened));
    if (opened && !wall) addRecent(storage, opened); // a board goes through flights by itself
  }
  history.replaceState(null, '', opened ? linkTo(opened) : location.pathname + location.search);
}

function showSaved(id, saved) {
  $(id).setAttribute('aria-pressed', saved);
  $(id).textContent = saved ? 'Saved' : 'Save';
}

for (const [save, share] of [['save', 'share'], ['a-save', 'a-share']]) {
  $(save).addEventListener('click', () => showSaved(save, toggleSaved(storage, opened)));
  $(share).addEventListener('click', async () => {
    const item = opened;
    let text = 'Copied';
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      text = 'Not copied';
    }
    if (opened !== item) return;
    $(share).textContent = text;
    setTimeout(() => ($(share).textContent = 'Copy link'), 2000);
  });
}

// ---- Picture of a flight ----

/** What the panel says about the flight, for its picture. The photo stays out: it belongs to its photographer. */
function flightTexts() {
  const said = (id) => $(id).textContent;
  const onRoute = route && !$('s-line').hidden;
  return {
    title: said('s-callsign'),
    lines: [said('s-about'), said('s-airline')].filter(Boolean),
    alert: said('s-alert'),
    from: onRoute ? route.origin : null,
    to: onRoute ? route.destination : null,
    done: Number.parseFloat($('s-line').style.getPropertyValue('--done')) / 100 || 0,
    progress: said('s-route'),
    lands: $('s-lands')?.textContent ?? '',
    facts: [['Altitude', said('s-altitude'), .28], ['Climb', said('s-climb'), .44], ['Speed', said('s-speed'), .28]], // name, value, share of the width
    time: new Date(moment() * 1000).toLocaleString([], { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
    credits: creditText(document.querySelector('.maplibregl-ctrl-attrib-inner').textContent),
  };
}

/** A copy of the map as it is on the screen. The map only holds on to its pixels while it draws. */
const photoOfMap = () => new Promise((done) => {
  map.once('render', () => {
    const { width, height } = map.getCanvas();
    const copy = Object.assign(document.createElement('canvas'), { width, height });
    copy.getContext('2d').drawImage(map.getCanvas(), 0, 0);
    done(copy);
  });
  map.triggerRepaint();
});

async function pictureOf(id) {
  const place = () => map.project(displayed(shown().get(id)));
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  const { x, y } = place();
  if (x < 0 || y < 0 || x > width || y > height) map.jumpTo({ center: displayed(shown().get(id)) });
  const from = Date.now();
  const ready = () => map.areTilesLoaded() && map.queryRenderedFeatures({ layers: ['selected'] }).length;
  while (!ready() && Date.now() - from < 3000) await new Promise((done) => setTimeout(done, 100));
  await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} 20px B612`)));
  if (selectedId !== id || !shown().has(id)) return null;
  const at = place();
  const flight = flightTexts();
  const photo = await photoOfMap();
  const shape = shapeFor({ width, height }, Boolean(flight.from));
  const sharp = photo.width / width; // pixels of the screen for each of the page
  const crop = cropFor(photo, shape, { x: at.x * sharp, y: at.y * sharp });
  return drawnPicture((canvas, colors) => drawPicture(canvas, { photo, crop, shape, flight, colors }));
}

/** The picture as a file, in the colours of the page. */
function drawnPicture(draw) {
  const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const canvas = document.createElement('canvas');
  draw(canvas, { paper: color('--paper'), ink: color('--ink'), soft: color('--ink-soft'), line: color('--line'), magenta: color('--magenta'), space: color('--space') });
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}

/** Makes a picture when a button is pressed, sends it, and says on the button how that went. */
function pictures(id, make, name) {
  const button = $(id);
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const title = name();
      const blob = await make();
      button.textContent = blob ? await sendPicture(blob, title) : 'Picture';
    } catch {
      button.textContent = 'No picture';
    }
    button.disabled = false;
    setTimeout(() => (button.textContent = 'Picture'), 2000);
  });
}

/** Phones and tablets offer the apps to send it with. Computers put it with the other downloads. */
async function sendPicture(blob, title) {
  const name = `${title}-${new Date(moment() * 1000).toISOString().slice(0, 16)}.png`.replace(/[^\w.-]+/g, '-');
  const files = [new File([blob], name, { type: blob.type })];
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title });
      return 'Picture';
    } catch (error) {
      if (error.name === 'AbortError') return 'Picture'; // changed their mind
    }
  }
  download(name, blob.type, blob);
  return 'Downloaded';
}

pictures('picture', () => pictureOf(selectedId), () => $('s-callsign').textContent);

/** Opens a saved or shared flight or airport. Flights are looked up worldwide if they are not nearby. */
async function openItem({ kind, code }) {
  if (kind === 'airport') {
    const found = airports.find((a) => a.icao === code);
    if (found) goToAirport(found);
    return;
  }
  const isIt = (plane) => sameFlight(plane.callsign, code);
  const nearby = [...shown().values()].find(isIt);
  if (nearby) return goTo(nearby);
  const name = flightName(code);
  $('query').value = name;
  const exact = (await searchWorld())?.find(isIt);
  if (exact && $('query').value === name) goTo(exact);
}

function openLink() {
  const shared = viewFrom(location.hash);
  if (shared) {
    openView(shared);
    history.replaceState(null, '', location.pathname + location.search); // it would be out of date after the next move
  }
  const item = itemFrom(location.hash);
  if (item && !(opened && linkTo(opened) === linkTo(item))) openItem(item);
}
addEventListener('hashchange', openLink);

/** Shows a saved or shared part of the map, without anything open that would pull it back. */
function openView({ lat, lon, zoom }) {
  clearSearch();
  closeAirport();
  select(null);
  if (smallMap()) $('places').open = false;
  map.flyTo({ center: [lon, lat], zoom, animate: !calm.matches });
}

function viewNow() {
  const { lng, lat } = map.getCenter().wrap();
  return { lat, lon: lng, zoom: map.getZoom() };
}

let places = readPlaces(storage);

const suggestName = () => ($('m-name').placeholder = nameFor(viewNow(), airports) || 'Name');

function showPlaces() {
  suggestName();
  $('m-list').replaceChildren(...places.map((place) => {
    const item = document.createElement('li');
    const remove = removeButton(`Forget ${place.name}`, () => {
      places = removePlace(storage, place.name);
      showPlaces();
    });
    item.append(resultButton(place.name, '', () => openView(place)), remove);
    return item;
  }));
}
$('places').addEventListener('toggle', showPlaces);
map.on('moveend', suggestName);
$('m-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('m-name').value.trim() || nameFor(viewNow(), airports);
  if (!name) return $('m-name').focus();
  places = savePlace(storage, { ...viewNow(), name });
  $('m-name').value = '';
  showPlaces();
});

/** Copies something and says so on the button for a moment. */
function copies(id, what) {
  const words = $(id).textContent;
  $(id).addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(what());
      $(id).textContent = 'Copied';
    } catch {
      $(id).textContent = 'Not copied';
    }
    setTimeout(() => ($(id).textContent = words), 2000);
  });
}
const address = location.origin + location.pathname;
copies('m-link', () => address + viewLink(viewNow()));
copies('m-embed', () => embedCode(address, viewNow(), { theme: isDark() ? 'dark' : 'light', units: $('units').value, names: $('names').value }));

/** The small map leads to the same place on the full one. */
if (embedded) {
  const lead = () => ($('full-map').href = address + (opened ? linkTo(opened) : viewLink(viewNow())));
  $('full-map').hidden = false;
  for (const event of ['pointerdown', 'focus']) $('full-map').addEventListener(event, lead);
  lead();
}

/** With nothing typed, the search box offers what was opened lately and what was saved. */
function showSavedList() {
  const box = $('results');
  const row = (icon, detail) => (item) => {
    const place = item.kind === 'airport' && airports.find((a) => a.icao === item.code);
    if (item.kind === 'airport' && !place) return [];
    if (place) return [airportFind(place, () => openItem(item), detail)];
    const plane = [...shown().values()].find(({ callsign }) => callsign === item.code);
    return [plane ? planeFind(plane, () => openItem(item), detail) : find(iconMark(icon), flightName(item.code), detail ?? '', '', () => openItem(item))];
  };
  const recent = readRecent(storage).flatMap(row('history'));
  const rows = readSaved(storage).flatMap(row('star', 'Saved'));
  if (recent.length) {
    const title = Object.assign(document.createElement('p'), { className: 'title', textContent: 'Opened lately' });
    const clear = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Clear' });
    clear.addEventListener('click', () => {
      forgetRecent(storage);
      showSavedList();
      $('query').focus();
    });
    title.append(clear);
    rows.unshift(title, ...recent);
  }
  rows.push(...places.map((place) => find(iconMark('pin'), place.name, 'Saved place', '', () => openView(place))));
  box.replaceChildren(...rows);
  box.hidden = !rows.length;
}
for (const event of ['focus', 'click']) $('query').addEventListener(event, () => $('query').value.trim() || !$('results').hidden || showSavedList());
// The list goes away with a press elsewhere. In the same box it waits until the click is over, or the tools would move away from under the mouse.
for (const event of ['pointerdown', 'click']) {
  document.addEventListener(event, ({ target }) => {
    if ($('query').value.trim() || target.closest('#search, #results')) return;
    if (event === 'click' || !target.closest('.finder')) $('results').hidden = true;
  }, { capture: true });
}

// ---- Search ----

/** `about` is what the row is about, if that can be on the map. Pointing at the row then rings it there. */
function resultButton(name, detail, go, about) {
  const button = document.createElement('button');
  button.type = 'button';
  const title = document.createElement('b');
  title.textContent = name;
  const more = document.createElement('span');
  more.textContent = detail;
  button.append(title, more);
  button.addEventListener('click', go);
  return about ? leading(button, about) : button;
}

function removeButton(label, go) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'remove';
  button.textContent = '×';
  button.setAttribute('aria-label', label);
  button.addEventListener('click', go);
  return button;
}

const SVG = 'http://www.w3.org/2000/svg';

/** A small drawing: paths with their colours, in a box of the given size. */
function drawing(box, ...paths) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', box);
  svg.setAttribute('aria-hidden', true);
  for (const [d, fill] of paths) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    svg.append(path);
  }
  return svg;
}
function planeMark({ path }, color) {
  const mark = drawing('-15 -16 30 32', [path, color]);
  mark.classList.add('plane');
  return mark;
}
const airportMark = () => drawing('0 0 24 24', ['M4 0h16a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z', INK], [TOWER, '#fff']);
function iconMark(name) {
  const icon = document.createElement('i');
  icon.dataset.icon = name;
  return icon;
}

/** One find of a search: what it is called, what it is, and a mark like the one on the map. */
function find(mark, name, detail, more, go, about) {
  const button = resultButton(name, detail, go, about);
  button.prepend(mark);
  if (more) button.append(Object.assign(document.createElement('small'), { textContent: more }));
  return button;
}
const planeFind = (plane, go, detail = altitudeText(plane), other = '') =>
  find(planeMark(lookOf(plane), BANDS.find(({ id }) => id === band(plane)).color), nameOf(plane), detail, [other, whatText(plane)].filter(Boolean).join(', '), go, plane.id);
/** The callsign, for those who searched by it. */
const calledBy = ({ callsign }, query) => (callsign !== flightName(callsign) && callsign.startsWith(flightCode(query)) ? callsign : '');
const airportFind = (place, go, detail = '') => find(airportMark(), `${place.iata} ${place.city || place.name}`, detail, place.city ? place.name : '', go, place);

function clearSearch() {
  $('query').value = '';
  $('results').hidden = true;
}

const FINDS = 20; // planes in the list, at the most

function showResults(list, wide = false, exactOnly = false) {
  const box = $('results');
  const query = $('query').value.trim();
  box.replaceChildren();
  box.hidden = !query;
  if (!query) return showSavedList();
  const places = searchAirports(airports, query).slice(0, 5);
  const airportButton = (a) => airportFind(a, () => goToAirport(a));
  const route = routeIn(airports, query);
  if (route) box.append(find(iconMark('hop'), route.map(placeName).join(' to '), 'Flights', '', () => openBetween(route)));
  box.append(
    ...places.filter((a) => isCode(a, query)).map(airportButton),
    ...list.slice(0, FINDS).map((plane) => planeFind(plane, () => goTo(plane), undefined, calledBy(plane, query))),
    ...places.filter((a) => !isCode(a, query)).map(airportButton),
  );
  if (list.length > FINDS) box.append(Object.assign(document.createElement('p'), { textContent: `The first ${FINDS} of ${list.length}. Type more to see fewer.` }));
  if (!list.length && !route && (wide || !places.length)) {
    const note = document.createElement('p');
    note.textContent = !wide
      ? 'No flight in this area matches.'
      : exactOnly
        ? 'No flight found. Enter the full flight number, like LH573, to search worldwide.'
        : 'No flight in the air matches that.';
    box.append(note);
  }
  if (!wide) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wide';
    button.textContent = 'Search flights worldwide';
    button.addEventListener('click', searchWorld);
    box.append(button);
  }
}

const searchHere = () => showResults(searchAircraft([...shown().values()], $('query').value));

async function searchWorld() {
  const query = $('query').value;
  const note = document.createElement('p');
  note.textContent = 'Searching worldwide';
  $('results').replaceChildren(note);
  $('results').hidden = false;
  try {
    const { aircraft, exactOnly } = await api('/api/search', { q: query });
    if ($('query').value === query) showResults(aircraft, true, exactOnly);
    return aircraft;
  } catch (error) {
    note.textContent = error.message;
  }
}

/** Opens a plane that may be far from the map. */
function pick(plane) {
  if (!shown().has(plane.id)) {
    replay(null);
    if (!planes.has(plane.id)) planes.set(plane.id, plane);
    memory.add([plane], time());
  }
  clearSearch();
  closeAirport();
  select(plane.id);
}

function goTo(plane) {
  pick(plane);
  map.flyTo({
    center: displayed(shown().get(plane.id)),
    offset: clearOfPanel(),
    zoom: Math.max(map.getZoom(), 8),
    animate: !calm.matches,
  });
}

$('query').addEventListener('input', searchHere);

/** The arrow keys walk through the finds and back to the box, and Esc puts them away. */
for (const id of ['search', 'results']) {
  $(id).addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if ($('results').hidden || !(step || e.key === 'Escape')) return;
    e.preventDefault();
    e.stopPropagation(); // Esc would also close the open flight
    const stops = [$('query'), ...$('results').querySelectorAll(':scope > button')];
    if (step) return void stops[stops.indexOf(document.activeElement) + step]?.focus();
    $('query').focus();
    clearSearch();
  });
}
$('search').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!$('query').value.trim()) return;
  const route = routeIn(airports, $('query').value);
  if (route) return openBetween(route);
  const [first] = searchAircraft([...shown().values()], $('query').value);
  const [place] = searchAirports(airports, $('query').value);
  if (place && (!first || isCode(place, $('query').value))) goToAirport(place);
  else if (first) goTo(first);
  else searchWorld();
});

// ---- Filters ----

for (const [code, name] of Object.entries(AIRLINES)) $('airlines').append(new Option(code, name));

function applyFilters() {
  const values = Object.fromEntries(new FormData($('filter-form')));
  for (const key of ['lowest', 'highest', 'slowest', 'fastest']) values[key] = values[key] === '' ? null : Number(values[key]);
  for (const key of ['lowest', 'highest']) values[key] = typedFeet(values[key]);
  for (const key of ['slowest', 'fastest']) values[key] = typedKnots(values[key]);
  passes = filterFrom(values);
  $('filters').classList.toggle('on', Boolean(passes));
  $('filters').firstElementChild.textContent = passes ? 'Filters are on' : 'Filters';
  draw();
  showStatus();
  showHeights();
}
$('filter-form').addEventListener('input', applyFilters);
$('filter-form').addEventListener('reset', () => setTimeout(applyFilters)); // once the fields are empty
$('filter-form').addEventListener('submit', (e) => e.preventDefault());

// ---- Replay ----

const REPLAY_SPEED = 30;

/** Shows the map as it was at a moment, in seconds, or live again with null. */
function replay(at) {
  replayAt = at;
  past = at === null ? new Map() : memory.at(at);
  if (at === null) playing = false;
  draw();
  showAll();
}

function playOn(ms) {
  const next = replayAt + (ms / 1000) * REPLAY_SPEED;
  if (next >= time() - 1) return replay(null);
  replayAt = next;
  past = memory.at(next);
  $('r-time').value = next;
}

function showReplay() {
  const length = memory.start === null ? 0 : time() - memory.start;
  const ready = length > 60;
  const slider = $('r-time');
  slider.min = memory.start ?? 0;
  slider.max = ready ? time() : 1;
  slider.value = moment();
  slider.disabled = $('r-play').disabled = !ready;
  $('r-live').disabled = replayAt === null;
  $('r-play').textContent = playing ? 'Pause' : 'Play';
  $('replay').classList.toggle('on', replayAt !== null);
  const text = !ready
    ? 'Keep this page open for a minute, then replay what it saw.'
    : replayAt === null
      ? `Live now. Goes back ${waitText(length)}.`
      : `${clockAt(replayAt)}, ${waitText(Math.max(1, Math.round(time() - replayAt)))} ago`;
  if ($('r-clock').textContent !== text) $('r-clock').textContent = text;
  slider.setAttribute('aria-valuetext', text);
}
$('r-time').addEventListener('input', () => {
  playing = false;
  const at = Number($('r-time').value);
  replay(at >= time() - 3 ? null : at);
});
$('r-play').addEventListener('click', () => {
  playing = !playing;
  replay(replayAt ?? memory.start);
});
$('r-live').addEventListener('click', () => replay(null));

// ---- Map layers ----

const WARNING = '#c25700';
const AIR = '#6a4fb0'; // for everything out of pilots' charts
const BEACONS_FROM = 5; // there are thousands, so only closer in
const LAYERS = [...$('layers').querySelectorAll('input')];
try {
  const saved = JSON.parse(storage.getItem('layers')) ?? {};
  for (const box of LAYERS) if (typeof saved[box.id] === 'boolean') box.checked = saved[box.id];
} catch {}
$('air-layers').open = Boolean($('air-layers').querySelector('input:checked')); // the chart in the list is ":checked" too
$('layers').addEventListener('change', () => {
  try {
    const kept = LAYERS.map((box) => [box.id, box.checked && !(rounded && box.id === 'show-globe')]); // the log's own globe is only for now
    storage.setItem('layers', JSON.stringify(Object.fromEntries(kept)));
  } catch {}
});

/** What the colours of a layer mean. */
function showScale(id, levels) {
  $(id).replaceChildren(...Object.values(levels).map(({ name, color }) => {
    const item = document.createElement('li');
    const swatch = document.createElement('i');
    swatch.style.background = color;
    item.append(swatch, name);
    return item;
  }));
}

/** The photos go over the drawn map, but under its names and borders. */
function showPhotos() {
  const on = $('show-photos').checked;
  if (on && !map.getSource('photos')) {
    const above = map.getStyle().layers.find((layer) => layer.type === 'symbol' || layer.id.startsWith('boundary'));
    map.addSource('photos', PHOTOS);
    map.addLayer({ id: 'photos-sea', type: 'background', paint: { 'background-color': PHOTO_SEA } }, above?.id);
    map.addLayer({ id: 'photos', type: 'raster', source: 'photos' }, above?.id);
  }
  if (!map.getSource('photos')) return;
  for (const id of ['photos-sea', 'photos']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
}
$('show-photos').addEventListener('change', () => {
  showPhotos();
  showClouds(); // white clouds would not show on the drawn map
});

$('charts').append(...Object.entries(CHARTS).map(([id, { name }]) => new Option(name, id)));
try {
  const saved = storage.getItem('charts');
  if (Object.hasOwn(CHARTS, saved ?? '')) $('charts').value = saved;
} catch {}

/** Lays one of the pilots' charts over the drawn map, under everything the app adds. */
function showCharts() {
  const chosen = CHARTS[$('charts').value];
  if (map.getSource('charts')?.tiles?.[0] !== (chosen && chartSource(chosen).tiles[0])) {
    if (map.getLayer('charts')) map.removeLayer('charts');
    if (map.getSource('charts')) map.removeSource('charts');
    if (chosen) {
      map.addSource('charts', chartSource(chosen));
      map.addLayer({ id: 'charts', type: 'raster', source: 'charts' }, 'night');
    }
  }
  if (chosen) map.setPaintProperty('charts', 'raster-brightness-max', isDark() ? 0.7 : 1); // white paper is bright at night
  hintCharts();
}
function hintCharts() {
  const chosen = CHARTS[$('charts').value];
  const { lat, lng } = map.getCenter();
  $('charts-far').hidden = !chosen;
  if (chosen) $('charts-far').textContent = chartHint(chosen, { zoom: map.getZoom(), lat, lon: lng });
}
map.on('moveend', hintCharts);
$('charts').addEventListener('change', () => {
  try {
    storage.setItem('charts', $('charts').value);
  } catch {}
  showCharts();
});

let cloudsShown = '';

async function showClouds() {
  const on = $('show-clouds').checked;
  if (map.getLayer('clouds')) map.setLayoutProperty('clouds', 'visibility', on ? 'visible' : 'none');
  let name = 'Clouds';
  if (on) {
    try {
      const taken = await latestClouds();
      const tiles = cloudTiles(taken, $('show-photos').checked || isDark() ? 'light' : 'dark');
      if (!map.getSource('clouds')) {
        const attribution = `Clouds: contains modified <a href="https://www.eumetsat.int/">EUMETSAT</a> Meteosat data ${taken.slice(0, 4)}`;
        // Seen from above the equator, the poles are out of sight.
        map.addSource('clouds', { type: 'raster', tiles: [tiles], tileSize: 512, maxzoom: 5, bounds: [-180, -62, 180, 66], attribution });
        map.addLayer({ id: 'clouds', type: 'raster', source: 'clouds', paint: { 'raster-opacity': 0.8 } }, map.getLayer('rain') ? 'rain' : 'night');
      } else if (tiles !== cloudsShown) map.getSource('clouds').setTiles([tiles]);
      cloudsShown = tiles;
      name += ` at ${clockText.format(new Date(taken))}`;
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-clouds').checked === on) $('clouds-name').textContent = name;
}
$('show-clouds').addEventListener('change', showClouds);

function showNight() {
  const on = $('show-night').checked;
  const night = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [nightRing(Date.now())] } };
  map.getSource('night')?.setData(collection(on ? [night] : []));
}
$('show-night').addEventListener('change', showNight);

/** The flat map stretches places near the poles. The globe shows them in their real size, and close up both look alike. */
function showGlobe() {
  document.documentElement.dataset.earth = shapeOfEarth();
  if (styled) map.setProjection({ type: shapeOfEarth() }); // isStyleLoaded() is also false while the map loads places or planes
  map.setPadding(NO_PADDING);
  map.setMinZoom(shapeOfEarth() === 'globe' ? 0 : 1);
}
showGlobe();
$('show-globe').addEventListener('change', showGlobe);

async function showRain() {
  const on = $('show-rain').checked;
  if (map.getLayer('rain')) map.setLayoutProperty('rain', 'visibility', on ? 'visible' : 'none');
  if (!on) {
    $('rain-name').textContent = 'Rain and snow';
    return;
  }
  try {
    const tiles = [await latestRain()];
    if (map.getSource('rain')) map.getSource('rain').setTiles(tiles);
    else {
      const attribution = 'Rain: <a href="https://www.rainviewer.com/">RainViewer</a>';
      map.addSource('rain', { type: 'raster', tiles, tileSize: 512, maxzoom: 7, attribution });
      map.addLayer({ id: 'rain', type: 'raster', source: 'rain', paint: { 'raster-opacity': 0.65 } }, 'night');
    }
    $('rain-name').textContent = 'Rain and snow';
  } catch {
    $('rain-name').textContent = 'Rain and snow (not available now)';
  }
}
$('show-rain').addEventListener('change', showRain);

let warnings = [];

async function showWarnings() {
  const on = $('show-warnings').checked;
  let name = 'Weather warnings';
  if (on) {
    try {
      ({ warnings } = await api('/api/warnings', {}));
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-warnings').checked !== on) return; // switched while loading
  $('warnings-name').textContent = name;
  map.getSource('warnings')?.setData(collection(on ? warningShapes(warnings) : []));
}
$('show-warnings').addEventListener('change', showWarnings);

let ringsShown = '';

/** Rings around the open airport or flight. With nothing open, they are around the middle of the map and move with it. */
function showRings() {
  if (!map.getSource('rings')) return;
  const on = $('show-rings').checked;
  const plane = !airport && shown().get(selectedId);
  const { lng, lat: middle } = map.getCenter().wrap();
  const [lon, lat] = airport ? [airport.lon, airport.lat] : plane ? displayed(plane, moment()) : [lng, middle];
  const pixel = (21_639 * Math.cos((middle * Math.PI) / 180)) / (512 * 2 ** map.getZoom()); // in nautical miles
  const step = ringStep((Math.min(innerWidth, innerHeight) / 2) * pixel);
  const now = on ? [lon.toFixed(3), lat.toFixed(3), step, unitsNow().distance].join() : '';
  const name = on ? `Distance rings around ${airport ? airport.iata || airport.icao : plane ? nameOf(plane) : 'the middle'}` : 'Distance rings';
  if ($('rings-name').textContent !== name) $('rings-name').textContent = name;
  if (now === ringsShown) return;
  ringsShown = now;
  const dot = { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [lon, lat] } };
  map.getSource('rings').setData(collection(on ? [...ringShapes({ lon, lat }, step), dot] : []));
}
$('show-rings').addEventListener('change', showRings);
map.on('move', showRings);

let usAreas = [];

async function showUsAreas() {
  const on = $('show-us-areas').checked;
  let name = 'Ice and turbulence, US';
  if (on) {
    try {
      ({ areas: usAreas } = await api('/api/us-areas', {}));
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-us-areas').checked !== on) return; // switched while loading
  $('us-areas-name').textContent = name;
  map.getSource('us-areas')?.setData(collection(on ? usAreaShapes(usAreas) : []));
}
$('show-us-areas').addEventListener('change', showUsAreas);

let reports = []; // from pilots

async function showReports() {
  const on = $('show-reports').checked;
  let name = 'Pilot reports';
  if (on) {
    try {
      ({ reports } = await api('/api/reports', {}));
      if (!reports.length) name += ' (none now)';
    } catch {
      reports = [];
      name += ' (not available now)';
    }
  }
  if ($('show-reports').checked !== on) return; // switched while loading
  $('reports-name').textContent = name;
  $('reports-key').hidden = !on;
  map.getSource('reports')?.setData(collection(on ? reportShapes(reports) : []));
}
$('show-reports').addEventListener('change', showReports);

let gpsCells = [];

function showGps() {
  const on = $('show-gps').checked;
  gpsCells = on ? gpsMap.cells(time()) : [];
  $('gps-key').hidden = !gpsCells.length;
  $('gps-none').hidden = !on || gpsCells.length > 0;
  map.getSource('gps')?.setData(collection(gpsCells.map(({ ring, level }, index) => ({
    type: 'Feature', properties: { index, level }, geometry: { type: 'Polygon', coordinates: [ring] },
  }))));
}
$('show-gps').addEventListener('change', showGps);
showScale('gps-key', GPS_LEVELS);

const windsAt = createWinds();
$('winds-height').append(...HEIGHTS.map(([level]) => new Option('', level)));
$('winds-height').value = 250; // where most airliners cruise
try {
  const level = storage.getItem('winds-height');
  if (HEIGHTS.some(([known]) => String(known) === level)) $('winds-height').value = level;
} catch {}

let windsAsked = 0;

async function showWinds() {
  const asked = ++windsAsked;
  const on = $('show-winds').checked;
  for (const option of $('winds-height').options) option.textContent = `At ${heightName(option.value)}`;
  $('winds-key').textContent = `Arrows show where the wind blows and its speed in ${unitsNow().speed}.`;
  $('winds-more').hidden = !on;
  showLayers('winds', on);
  if (!on) {
    $('winds-name').textContent = 'High winds';
    return map.getSource('winds')?.setData(collection([]));
  }
  const level = $('winds-height').value;
  const bounds = map.getBounds();
  const area = { south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast() };
  let name = 'High winds';
  let winds;
  try {
    winds = await windsAt(level, windGrid(area, innerWidth));
  } catch {
    name += ' (not available now)';
  }
  if (asked !== windsAsked) return; // something changed while loading
  $('winds-name').textContent = name;
  if (winds) map.getSource('winds')?.setData(collection(windShapes(winds)));
}
$('show-winds').addEventListener('change', showWinds);
$('winds-height').addEventListener('change', () => {
  try {
    storage.setItem('winds-height', $('winds-height').value);
  } catch {}
  showWinds();
});
let windsTimer = null;
map.on('moveend', () => {
  clearTimeout(windsTimer); // wait until the map is left alone, as every new place counts
  if ($('show-winds').checked) windsTimer = setTimeout(showWinds, 500);
});

let storms = [];
const dayClock = new Intl.DateTimeFormat([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

async function showStorms() {
  const on = $('show-storms').checked;
  let name = 'Tropical storms';
  if (on) {
    try {
      ({ storms } = await api('/api/storms', {}));
      if (!storms.length) name += ' (none now)';
    } catch {
      storms = [];
      name += ' (not available now)';
    }
  }
  if ($('show-storms').checked !== on) return; // switched while loading
  $('storms-name').textContent = name;
  // They are mostly far away, so the map offers to go there.
  $('storms-go').hidden = !on || !storms.length;
  $('storms-go').replaceChildren(...storms.map((storm) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `Go to ${storm.name}`;
    button.addEventListener('click', () => {
      if (smallMap()) $('key').open = false;
      fitTo([storm.at, ...storm.past.map(({ place }) => place), ...(storm.cone ?? storm.ahead.map(({ place }) => place))]);
    });
    return button;
  }));
  const shapes = on ? stormShapes(storms) : [];
  for (const { properties } of shapes) if (properties.time) properties.when = dayClock.format(onThisClock(properties.time));
  showLayers('storms', on);
  map.getSource('storms')?.setData(collection(shapes));
}
$('show-storms').addEventListener('change', showStorms);

/** US airports where flights are late or stopped. */
async function lateAirports() {
  const { delays } = await api('/api/delays', {});
  return airports.filter(({ country, iata }) => country === 'US' && Object.hasOwn(delays, iata))
    .map((place) => ({ place, label: delayLabel(delays[place.iata]) })).filter(({ label }) => label);
}

async function showDelays() {
  const on = $('show-delays').checked;
  let name = 'Delays at US airports';
  let late = [];
  if (on) {
    try {
      late = await lateAirports();
      if (!late.length && airports.length) name += ' (none now)';
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-delays').checked !== on) return; // switched while loading
  $('delays-name').textContent = name;
  showLayers('delays', on);
  map.getSource('delays')?.setData(collection(late.map(({ place, label }) => ({
    type: 'Feature', properties: { icao: place.icao, iata: place.iata, label }, geometry: { type: 'Point', coordinates: [place.lon, place.lat] },
  }))));
}
$('show-delays').addEventListener('change', showDelays);

let areas = []; // who guides planes where, once needed

async function showAreas() {
  const on = $('show-areas').checked;
  let name = 'Control areas';
  if (on) {
    try {
      areas = await loadAreas();
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-areas').checked !== on) return; // switched while loading
  $('areas-name').textContent = name;
  creditAreas();
  map.getSource('areas')?.setData(collection(on ? areas.flatMap(({ name, label, rings }) => [
    ...rings.map((ring) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } })),
    { type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: label } },
  ]) : []));
}
$('show-areas').addEventListener('change', showAreas);

/** The flight panel uses these areas too, so they are credited then. */
const creditAreas = () => showLayers('areas', $('show-areas').checked || Boolean(selectedId));

let tracks = [];

/** The day's tracks between Europe and North America, dashed until they come into use. */
async function showTracks() {
  const on = $('show-tracks').checked;
  let name = 'Ocean tracks';
  if (on) {
    try {
      const [{ tracks: found }, points] = await Promise.all([api('/api/tracks', {}), loadOceanPoints()]);
      const places = new Map(points);
      tracks = found.map((track) => ({ ...track, line: trackLine(track, places) }));
      if (!tracks.length) name += ' (none right now)';
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-tracks').checked !== on) return; // switched while loading
  $('tracks-name').textContent = name;
  map.getSource('tracks')?.setData(collection(on ? tracks.flatMap(({ name, from, line }, index) => {
    const properties = { index, name, now: from <= time() };
    const mark = (coordinates, side, gap) => ({ type: 'Feature', properties: { ...properties, side, gap }, geometry: { type: 'Point', coordinates } });
    return [{ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: line } }, mark(line[0], 'right', [-0.5, 0]), mark(line.at(-1), 'left', [0.5, 0])];
  }) : []));
  showWayToTracks();
}
$('show-tracks').addEventListener('change', showTracks);

/** Most maps are nowhere near the ocean when the tracks are switched on. */
function showWayToTracks() {
  const bounds = map.getBounds();
  $('tracks-go').hidden = !$('show-tracks').checked || !tracks.length || tracks.some(({ line }) => line.some((place) => bounds.contains(place)));
}
map.on('moveend', showWayToTracks);
$('tracks-go').addEventListener('click', () => {
  if (smallMap()) $('key').open = false;
  fitTo(tracks.flatMap(({ line }) => line));
});

let beacons = [];

async function showBeacons() {
  const on = $('show-beacons').checked;
  let name = 'Radio beacons';
  if (on) {
    try {
      beacons = await loadBeacons();
    } catch {
      name += ' (not available now)';
    }
  }
  if ($('show-beacons').checked !== on) return; // switched while loading
  $('beacons-name').textContent = name;
  map.getSource('beacons')?.setData(collection(on ? beacons.map((beacon, index) => ({
    type: 'Feature', properties: { index, code: beacon.code, icon: beaconIcon(beacon) }, geometry: { type: 'Point', coordinates: [beacon.lon, beacon.lat] },
  })) : []));
  showReach();
}
$('show-beacons').addEventListener('change', showBeacons);

const showReach = () => ($('beacons-far').hidden = !$('show-beacons').checked || map.getZoom() >= BEACONS_FROM);
map.on('zoomend', showReach);

/** Says what the warnings at a place are about, which often overlap, and what else is known about it. */
function openNotes({ point, lngLat }) {
  const at = (layer, reach = 0) => {
    const box = [[point.x - reach, point.y - reach], [point.x + reach, point.y + reach]];
    return [...new Set(map.queryRenderedFeatures(box, { layers: [layer] }).map((f) => f.properties.index))];
  };
  const stormsHere = [...new Set(['storms-name', 'storms-dots', 'storms-windy', 'storms-cone'].flatMap((layer) => at(layer, 4)))].map((i) => storms[i]);
  const notes = [
    ...stormsHere.map((storm) => [storm.name, stormText(storm, (seconds) => dayClock.format(onThisClock(seconds)))]),
    ...[...new Set([...at('tracks', 5), ...at('tracks-later', 5)])].map((i) => tracks[i])
      .map((track) => [`Track ${track.name}, ${trackWay(track)}`, `${trackText(track)}. In use from ${today(track.from)} to ${today(track.until)}.`]),
    ...at('reports', 8).slice(0, 4).map((i) => reports[i]).map((report) => [reportTitle(report), reportText(report, clockAt)]),
    ...at('beacons', 4).slice(0, 3).map((i) => beacons[i]).map((beacon) => [`${beacon.name} (${beacon.code})`, beaconText(beacon)]),
    ...at('warnings').map((i) => warnings[i]).map((w) => [warningTitle(w), `${warningHeights(w)}, until ${clockAt(w.until)}`]),
    ...at('us-areas').map((i) => usAreas[i]).map((a) => [`Moderate ${a.kind === 'ice' ? 'icing' : 'turbulence'} expected`, `${usAreaHeights(a)}, around ${clockAt(a.time)}`]),
    ...at('gps').map((i) => gpsCells[i]).map((cell) => [`GPS: ${GPS_LEVELS[cell.level].name.toLowerCase()}`, gpsText(cell)]),
    ...[$('show-areas').checked && areaAt(areas, { lon: lngLat.wrap().lng, lat: lngLat.lat })].filter(Boolean)
      .map(({ id, name }) => [`${name} control area`, `${id} on charts. Its controllers guide the planes here.`]),
  ];
  if (!notes.length) return;
  const list = document.createElement('ul');
  for (const [name, text] of notes) {
    const item = document.createElement('li');
    const title = document.createElement('b');
    title.textContent = name;
    item.append(title, text);
    list.append(item);
  }
  new Popup({ maxWidth: '260px', className: 'warnings' }).setLngLat(lngLat).setDOMContent(list).addTo(map);
}
setInterval(() => {
  if (document.hidden || !map.getSource('night')) return;
  showNight();
  if ($('show-clouds').checked) showClouds();
  if ($('show-rain').checked) showRain();
  if ($('show-warnings').checked) showWarnings();
  if ($('show-us-areas').checked) showUsAreas();
  if ($('show-reports').checked) showReports();
  if ($('show-storms').checked) showStorms();
  if ($('show-winds').checked) showWinds();
  if ($('show-tracks').checked) showTracks();
  if ($('show-delays').checked) showDelays();
  if (airport) loadDelays(airport);
  if ($('show-sky').checked) showSky();
}, 5 * 60_000);

// ---- Alerts ----

let alertsShown = '';
let watched = readWatched(storage);

/** Emergencies, saved flights and what someone waits for among the planes loaded, which reach past the edge of the map. */
function findAlerts() {
  const saved = new Set(readSaved(storage).filter((item) => item.kind === 'flight').map((item) => item.code));
  const { lng, lat } = map.getCenter();
  return {
    found: alertsFor(planes.values(), saved),
    waited: watchedPlanes(watched, planes.values(), (plane) => distanceNm({ lat, lon: lng }, plane)),
  };
}

const moves = readMoves(storage); // the ones to point out
const NEWS = 15 * 60; // seconds for which a landing that was broken off is one
let moving = { at: 0, found: [] };

/** Planes around the map that circle or broke off a landing, nearest first. The page has to watch them do it. */
function findMoves() {
  if (Date.now() - moving.at < 5000) return moving.found; // going through all paths takes a moment
  const found = [];
  if (moves.has('circles')) {
    for (const { plane: { id }, points } of memory.flights()) {
      const plane = planes.get(id);
      if (!plane || shape(plane) === 'light' || plane.category === 10 || isVehicle(plane)) continue; // gliders and balloons do little else
      const circles = circlesOf(points, time());
      if (circles && !circles.misled) found.push({ plane, text: `Circling, ${roundsText(circles)}` });
    }
  }
  if (moves.has('broken')) {
    for (const { plane: { id }, time: then, airport: { iata } } of brokenLately()) {
      if (planes.has(id) && time() - then < NEWS) found.push({ plane: planes.get(id), text: `Broke off a landing at ${iata}, ${clockAt(then)}` });
    }
  }
  const { lng: lon, lat } = map.getCenter();
  const miles = new Map(found.map(({ plane }) => [plane, distanceNm({ lat, lon }, plane)]));
  moving = { at: Date.now(), found: found.sort((a, b) => miles.get(a.plane) - miles.get(b.plane)) };
  return moving.found;
}

function showAlerts() {
  const { found, waited } = findAlerts();
  showWatched(waited);
  const alerts = [
    ...found.filter(({ plane }) => plane.id !== selectedId).slice(0, 3)
      .map((alert) => ({ ...alert, name: nameOf(alert.plane) })),
    ...($('watch').open ? [] : waited).map(({ name, planes: found }) => ({ name, found, plane: found.find(({ id }) => id !== selectedId) })).filter(({ plane }) => plane).slice(0, 3)
      .map(({ name, found, plane }) => ({ name, plane, text: found.length > 1 ? `${found.length} in the air` : `${nameOf(plane)}, in the air` })),
  ];
  if (moves.size) alerts.push(...findMoves().filter(({ plane }) => plane.id !== selectedId).slice(0, 3).map((alert) => ({ ...alert, name: nameOf(alert.plane) })));
  const now = JSON.stringify(alerts.map(({ plane, name, text }) => [plane.id, name, text]));
  if (now === alertsShown) return;
  alertsShown = now;
  $('alerts').hidden = !alerts.length;
  $('alerts').replaceChildren(...alerts.map(({ plane, found, name, text, urgent }) => {
    const button = resultButton(name, text, () => goToNow(plane), found ? among(found) : plane.id);
    button.classList.toggle('urgent', Boolean(urgent));
    return button;
  }));
}

function goToNow({ id }) {
  replay(null);
  if (planes.has(id)) goTo(planes.get(id));
}

$('watch').addEventListener('toggle', showAlerts); // while it is open, its own list says the same

let watchedShown = '';

function showWatched(waited) {
  const now = JSON.stringify([...waited.map(({ text, planes: [first, ...more] }) => [text, first?.id, more.length]), ...moves]);
  if (now === watchedShown) return;
  watchedShown = now;
  const names = [...waited.map(({ name }) => name), ...[...moves].map((move) => MOVES[move])];
  $('watch').classList.toggle('on', names.length > 0);
  $('watch').firstElementChild.textContent = names.length ? `Alerts are on for ${names.length === 1 ? names[0] : names.length}` : 'Alerts';
  const focused = document.activeElement?.dataset?.watch;
  $('x-list').replaceChildren(...waited.map(({ text, name, planes: found }) => {
    const item = document.createElement('li');
    const open = resultButton(name, found.length ? `${found.length} in the air` : 'none here now', () => found.length && goToNow(found[0]), among(found));
    open.dataset.watch = `open ${text}`;
    const remove = removeButton(`No more alerts for ${name}`, () => {
      watched = unwatch(storage, text);
      showAlerts();
    });
    remove.dataset.watch = `remove ${text}`;
    item.append(open, remove);
    return item;
  }));
  if (focused) $('watch').querySelector(`[data-watch="${CSS.escape(focused)}"]`)?.focus();
}
$('x-form').addEventListener('submit', (e) => {
  e.preventDefault();
  watched = watch(storage, $('x-text').value);
  $('x-text').value = '';
  showAlerts();
});

for (const move of Object.keys(MOVES)) {
  $(`x-${move}`).checked = moves.has(move);
  $(`x-${move}`).addEventListener('change', ({ target }) => {
    moves[target.checked ? 'add' : 'delete'](move);
    keepMoves(storage, moves);
    moving.at = 0;
    showAlerts();
  });
}

// The browser shows messages through sw.js, which also hears about clicks on them.
const helper = () => navigator.serviceWorker?.getRegistration();
const canSend = 'Notification' in window && 'ServiceWorkerRegistration' in window && 'showNotification' in ServiceWorkerRegistration.prototype;
const allowed = () => canSend && Notification.permission === 'granted';
let outSince = 0; // when the page went out of sight
let seen = new Set(); // what was there by then, or told since

const lookingOut = () => $('x-notify').checked && allowed() && Date.now() - outSince < LOOK_FOR * 1000;

function startLookout() {
  outSince = Date.now();
  seen = new Set();
  const { found, waited } = findAlerts();
  messagesFor(found, waited, seen);
}

async function sendMessages() {
  const { found, waited } = findAlerts();
  const messages = messagesFor(found, waited, seen);
  try {
    const sender = messages.length && (await helper());
    for (const { tag, title, body, plane } of messages) {
      const link = plane.callsign ? linkTo({ kind: 'flight', code: plane.callsign }) : '';
      await sender?.showNotification(title, { tag, body, icon: '/icon-192.png', renotify: true, data: { id: plane.id, link } });
    }
  } catch {} // the permission may be gone
}

async function clearMessages() {
  if (!allowed()) return;
  const sender = await helper();
  for (const message of (await sender?.getNotifications()) ?? []) message.close();
}

navigator.serviceWorker?.addEventListener('message', ({ data: { id, link } }) => {
  if (planes.has(id)) goToNow({ id });
  else if (link) location.hash = link;
});

$('x-messages').hidden = !canSend;
$('x-notify').checked = wantsMessages(storage) && allowed();
$('x-notify').addEventListener('change', async () => {
  let note = '';
  if ($('x-notify').checked) {
    const answer = await Notification.requestPermission();
    if (answer === 'denied') note = 'Your browser blocks notifications from this page. You can allow them in its settings for this site.';
    else if (answer === 'granted' && !(await helper())) note = 'Your browser does not allow this here. A private window may be the reason.';
    else if (answer === 'granted') note = `Keep this page open. It looks for new planes every ${LOOK_EVERY / 60} minutes, for up to ${LOOK_FOR / 3600} hours.`;
    $('x-notify').checked = answer === 'granted' && Boolean(await helper());
  }
  keepWish(storage, $('x-notify').checked);
  $('x-note').textContent = note;
  $('x-note').hidden = !note;
});

// ---- Around the world ----

for (const [list, { name }] of Object.entries(LISTS)) $('w-list').append(new Option(name[0].toUpperCase() + name.slice(1), list));
$('w-list').append(new Option('Delays at US airports', 'delays'));

const worldRow = (name, text, go, about) => {
  const item = document.createElement('li');
  item.append(resultButton(name, text, go, about));
  item.firstChild.title = text;
  return item;
};

async function showWorld() {
  if (!$('world').open) return;
  const list = $('w-list').value;
  $('w-note').textContent = 'Looking around the world';
  $('w-planes').replaceChildren();
  try {
    if (list === 'delays') {
      const late = await lateAirports();
      if ($('w-list').value !== list) return;
      $('w-note').textContent = late.length ? 'As announced by the FAA. Open an airport to see why.' : 'The FAA reports no delays right now.';
      $('w-planes').replaceChildren(...late.map(({ place, label }) => worldRow(`${place.iata} ${place.city || place.name}`, label, () => goToAirport(place), place)));
      return;
    }
    const { time: checked, aircraft } = await api('/api/world', { list });
    if ($('w-list').value !== list) return;
    const rows = worldRows(list, aircraft, airports, view());
    $('w-note').textContent = rows.length
      ? `${rows.length} in the air at ${clockAt(checked)}, nearest to the map first${rows.length > MOST ? `. These are the first ${MOST}` : ''}.`
      : LISTS[list].none;
    $('w-planes').replaceChildren(...rows.slice(0, MOST).map(({ plane, text }) => worldRow(nameOf(plane), text, () => goTo(plane), plane.id)));
  } catch (error) {
    if ($('w-list').value === list) $('w-note').textContent = `${error.message}${error.retryAfter ? ` Try again in ${waitText(error.retryAfter)}.` : ''}`;
  }
}
$('world').addEventListener('toggle', showWorld);

const surprised = new Set(); // ids of planes, so that each comes up once

$('w-surprise').addEventListener('click', async () => {
  const button = $('w-surprise');
  const words = button.textContent;
  const before = selectedId;
  button.disabled = true;
  button.textContent = 'Looking for one';
  let note = 'None found this time. Try again.';
  try {
    for (const { path, query } of surprises(airports)) {
      const plane = surpriseOf((await api(path, query)).aircraft, surprised);
      if (!plane) continue;
      surprised.add(plane.id);
      note = '';
      if (selectedId === before) goTo(plane); // unless something else was opened meanwhile
      break;
    }
  } catch (error) {
    note = `${error.message}${error.retryAfter ? ` Try again in ${waitText(error.retryAfter)}.` : ''}`;
  }
  if (note) $('w-note').textContent = note;
  button.disabled = false;
  button.textContent = words;
});
$('w-list').addEventListener('change', showWorld);

// ---- Measuring distances ----

const measured = []; // places on the map as { lat, lon, name }, or planes as { id }

/** Where the measured places are now, as planes move on. */
const measuredPoints = () => measured.flatMap((point) => {
  if (!point.id) return [point];
  const plane = shown().get(point.id);
  if (!plane) return point.lat === undefined ? [] : [point]; // out of reach, so it stays where it was seen last
  const [lon, lat] = displayed(plane);
  return [Object.assign(point, { lon, lat, name: nameOf(plane) })];
});

function measureTo(lngLat, id, icao) {
  const { lng: lon, lat } = lngLat.wrap();
  const place = icao && airports.find((a) => a.icao === icao);
  const last = measured.at(-1);
  if (last && (id ? last.id === id : icao && last.name === place.iata)) return; // the same one twice
  measured.push(id ? { id } : place ? { lon: place.lon, lat: place.lat, name: place.iata } : { lon, lat, name: '' });
  showMeasured();
}

function showMeasured() {
  if (!map.getSource('measured')) return;
  const points = $('measure').open ? measuredPoints() : [];
  const legs = legsOf(points);
  map.getSource('measured').setData(collection([
    ...measuredLines(legs).flatMap(({ line, middle, text }) => [
      ...lines(line).features, { type: 'Feature', properties: { text }, geometry: { type: 'Point', coordinates: middle } },
    ]),
    ...points.map(({ lon, lat }) => ({ type: 'Feature', properties: { dot: true }, geometry: { type: 'Point', coordinates: [lon, lat] } })),
  ]));
  if (!$('measure').open) return;
  const write = (element, text) => element.textContent !== text && (element.textContent = text);
  write($('d-note'), legs.length ? wholeText(legs, lengthText) : points.length ? 'Now press the next place.' : 'Press places on the map, one after the other. Airports and planes count too.');
  const name = (i) => points[i].name || `point ${i + 1}`;
  while ($('d-legs').children.length > legs.length) $('d-legs').lastChild.remove();
  legs.forEach((leg, i) => {
    const row = $('d-legs').children[i] ?? $('d-legs').appendChild(document.createElement('li'));
    write(row, `${name(i)} to ${name(i + 1)}: ${legText(leg)}`.replace(/^p/, 'P'));
  });
  $('d-undo').disabled = $('d-clear').disabled = !measured.length;
}

$('d-undo').addEventListener('click', () => {
  measured.pop();
  showMeasured();
});
$('d-clear').addEventListener('click', () => {
  measured.length = 0;
  showMeasured();
});
$('measure').addEventListener('toggle', () => {
  if ($('measure').open && smallMap()) { // a panel would leave little of the map to press
    closeAirport();
    select(null);
  }
  showMeasured();
});

// ---- Between two airports ----

const placeLabel = (places) => (places.length > 1 ? placeName(places) : `${places[0].iata} ${placeName(places)}`);
let between = null; // the two ends asked about last, each a list of airports

async function showBetween(ends) {
  between = ends;
  const say = (text) => {
    $('r-note').textContent = text;
    $('r-note').hidden = false;
  };
  [$('r-from').value, $('r-to').value] = ends.map(placeLabel);
  $('r-flights').replaceChildren();
  say('Looking for flights');
  try {
    const legs = await usualFlights(...ends);
    const known = [...new Set(legs.flatMap(({ callsigns }) => callsigns))];
    if (between !== ends) return;
    if (!known.length) return say('No direct flights are known between these airports.');
    const answers = await Promise.all(inParts(known).map((part) => api('/api/flights', { callsigns: part })));
    if (between !== ends) return;
    const flights = onTheWay([...answers.flatMap(({ aircraft }) => aircraft), ...planes.values()], legs);
    say(`${flights.length ? `${flights.length} seen` : 'None seen'} right now, of ${known.length} known ${known.length === 1 ? 'flight' : 'flights'}. Some may be missing, above all over oceans.`);
    const [from, to] = ends.map(placeName);
    const several = ends.flat().length > 2;
    $('r-flights').replaceChildren(...[false, true].flatMap((back) => {
      const rows = flights.filter(({ leg }) => leg.back === back);
      if (!rows.length) return [];
      const title = Object.assign(document.createElement('h3'), { textContent: back ? `${to} to ${from}` : `${from} to ${to}` });
      const list = document.createElement('ul');
      list.append(...rows.map(({ plane, leg, left, landed }) => {
        const text = landed ? 'landed' : plane.onGround ? 'about to leave' : `${distanceText(left)} to go`;
        return worldRow(nameOf(plane), several ? `${leg.from.iata} to ${leg.to.iata}, ${text}` : text[0].toUpperCase() + text.slice(1), () => goTo(plane), plane.id);
      }));
      return [title, list];
    }));
  } catch (error) {
    if (between === ends) say(`${error.message}${error.retryAfter ? ` Try again in ${waitText(error.retryAfter)}.` : ''}`);
  }
}

$('r-form').addEventListener('submit', (e) => {
  e.preventDefault();
  // The boxes show a whole label after a search.
  const ends = [$('r-from'), $('r-to')].map(({ value }) => {
    const labelled = airports.find((place) => placeLabel([place]) === value);
    return labelled ? [labelled] : placesFor(airports, value);
  });
  if (areApart(ends)) return showBetween(ends);
  $('r-note').textContent = 'Enter two different places, like DXB and London.';
  $('r-note').hidden = false;
  (ends[0].length ? $('r-to') : $('r-from')).focus();
});
$('between').addEventListener('toggle', () => {
  if ($('between').open && airport && !$('r-from').value) $('r-from').value = placeLabel([airport]);
});

function openBetween(ends) {
  clearSearch();
  $('between').open = true;
  showBetween(ends);
}

// ---- The plane for a flight the reader will take ----

const MINE_FRESH = 5 * 60_000; // an answer younger than this is not looked up again by itself
let mine = embedded ? null : readMine(storage, Date.now()); // the flight asked about, as the boxes had it, and the plane found for it
const SURE = ['own', 'typed']; // the ways of finding it that need no guess
let mineAnswer = null; // what is shown for it, with the time it was found
let mineTurn = 0;

const mineSay = (text) => {
  $('m-note').textContent = text;
  $('m-note').hidden = !text;
};

function fillMine() {
  const { text = '', registration = '', day = '', time: at = '', from = '', to = '' } = mine ?? {};
  for (const [id, value] of Object.entries({ 'm-flight': text, 'm-plane': registration, 'm-day': day, 'm-time': at, 'm-from': from, 'm-to': to })) $(id).value = value;
}

/** Where a flight goes: from the list of flights, or else from adsbdb. Codes of the airports it calls at, or null. */
async function stopsOf(callsign) {
  const [, letters] = /^([A-Z]{3})\d\w*$/.exec(callsign ?? '') ?? [];
  if (!letters) return null;
  const stops = (await loadFlights(letters)).get(numberIn(callsign));
  if (stops) return stops;
  const found = await findRoute(callsign);
  const ends = found && [found.origin, found.destination].map(({ code }) => airports.find((place) => isCode(place, code))?.icao);
  return ends?.every(Boolean) ? ends : null;
}

/** Reads the boxes. Gives the flight, or null after saying what is missing. */
async function readWish(wish) {
  const read = readFlight(wish.text);
  const given = !read && flightNumber(wish.text);
  if (given) return void mineSay(`The callsign of ${given} is not known. Enter the callsign instead if you have it, like WZZ1JH.`);
  if (!read) return void mineSay('That is not a flight number this app knows. Enter one like EK544, or a callsign like UAE544.');
  const lists = await Promise.all(read.airlines.map(loadFlights));
  const at = Math.max(0, lists.findIndex((list) => list.has(read.number)));
  const [airline, flights] = [read.airlines[at], lists[at]];
  const { number } = read;
  const name = flightName(airline + number);
  let ends = [wish.from, wish.to].map((text) => (text ? placesFor(airports, text) : []));
  const typed = ends.every((places) => places.length === 1) && ends[0][0] !== ends[1][0];
  const stops = typed ? null : await stopsOf(callsignsWith(airline, number)[0]);
  const legs = legsIn(stops ?? []).map((leg) => [leg.from, leg.to].map((code) => airports.find(({ icao }) => icao === code)));
  $('m-parts').hidden = legs.length < 2;
  $('m-part').replaceChildren(...legs.map(([from, to], i) => new Option(`${from.iata} to ${to.iata}`, i)));
  const part = legs[wish.part] ? wish.part : 0;
  $('m-part').value = part;
  const unknown = !typed && !legs.length;
  for (const box of document.querySelectorAll('.m-end')) box.hidden = !typed && !unknown;
  if (unknown) return void mineSay(`${name} is not in the list of flights. Enter the codes of the airports it flies between.`);
  const [from, to] = typed ? ends.map(([place]) => place) : legs[part];
  const leaves = wish.time ? momentAt(from.zone, wish.day || dayNow(), wish.time) : null;
  const dayAgo = Date.now() - 24 * 3_600_000;
  if ((leaves ?? (wish.day ? momentAt(from.zone, wish.day, '23:59') : Infinity)) < dayAgo) return void mineSay('That day is over. Enter a flight that is still to come.');
  // Without a time, the plane on its way now would be taken for the one of another day.
  if (!wish.time && wish.day && ![dayNow(), dayNow(from.zone)].includes(wish.day)) return void mineSay('Enter the time you leave too, as this is not a flight of today.');
  return { name, airline, number, from, to, leaves, flights };
}

/** Waits out the short pauses that the free flight data asks for. */
async function patiently(path, params) {
  try {
    return await api(path, params);
  } catch (error) {
    if (!(error.retryAfter <= 20)) throw error;
    await new Promise((done) => setTimeout(done, error.retryAfter * 1000));
    return api(path, params);
  }
}

/** The plane with a registration: from adsbdb, or from the planes on air where that does not know it yet. */
async function planeCalled(registration) {
  const same = (plane) => plane.registration?.replace('-', '') === registration.replace('-', '');
  const ways = spellings(registration);
  for (const way of ways) {
    const found = await findRegistered(way);
    if (found) return found;
  }
  return [...planes.values()].find(same) ?? (await patiently('/api/planes', { registration: ways[0] })).aircraft.find(same) ?? null;
}

async function findMine({ fit = false } = {}) {
  const turn = ++mineTurn;
  const wish = mine;
  const passed = () => turn !== mineTurn;
  for (const id of ['m-answer', 'm-more', 'm-buttons']) $(id).hidden = true;
  $('m-show').hidden = true;
  mineAnswer = null;
  showMine();
  mineSay('Looking for your plane');
  try {
    airports = airports.length ? airports : await loadAirports();
    const flight = await readWish(wish);
    if (!flight || passed()) return;
    const typed = wish.registration ? await planeCalled(wish.registration) : null;
    if (passed()) return;
    if (wish.registration && !typed) return mineSay(`No plane with the registration ${wish.registration} was found. Check it, or try again once it flies.`);
    const { flights } = flight;
    const heard = [...planes.values()]; // on the map already
    const known = typed?.id ?? wish.seen?.id;
    if (known) heard.push(...(await patiently('/api/planes', { ids: known })).aircraft);
    heard.push(...(await patiently('/api/flights', { callsigns: callsignsFor(flights, flight) })).aircraft);
    if (passed()) return;
    const now = time() * 1000;
    const byCode = new Map(airports.map((place) => [place.icao, place]));
    const pool = new Map(heard.filter((plane) => now / 1000 - plane.lastContact < 300).map((plane) => [plane.id, plane]));
    let found = findPlane([...pool.values()], flights, flight, byCode, now, wish.seen);
    let swapped = '';
    if (typed && found.how !== 'own') {
      const plane = pool.get(typed.id) ?? typed;
      found = { plane, how: 'typed', sure: 'certain', leg: legOf(plane, plane.callsign && (await stopsOf(plane.callsign)), byCode, now), others: [], another: found.another };
    } else if (typed && found.plane.id !== typed.id) swapped = `Another plane than ${typed.registration} flies ${flight.name} today.`;
    const airline = AIRLINES[flight.airline] ?? 'this airline';
    const notes = [swapped, found.another && `The ${flight.name} on air now is not yours, going by the time you entered.`];
    const live = found.plane && (pool.get(found.plane.id) ?? null);
    let plan = null;
    let track = null;
    let about = null;
    if (found.plane) {
      const { id } = found.plane;
      [track, about] = await Promise.all([patiently('/api/track', { id }).catch(() => null), typed?.id === id ? typed : findAircraft(id)]);
      if (passed()) return;
      plan = planFor({ flight, flights, live, leg: found.leg, how: found.how, track, airports, now });
      if (plan.missed && found.how === 'typed') notes.push(noneText(flight, airline, null, byCode, now));
    }
    if (found.plane && !(found.how === 'inbound' && !plan.over && (plan.missed || plan.moved))) {
      const { id } = found.plane;
      const registration = about?.registration ?? found.plane.registration ?? track?.registration ?? null; // not every source of live planes gives it
      if (found.how === 'inbound') mine = keepMine(storage, { ...wish, seen: { id, registration, callsign: found.plane.callsign, from: found.leg.from.icao, lands: Math.round(found.leg.lands) } });
      mineAnswer = { flight, found, plan, live, at: Date.now() };
      const name = registration ?? id.toUpperCase();
      const model = about?.model ?? TYPES[live?.type ?? track?.type] ?? track?.model;
      $('m-where').textContent = whereIsText(model ? `${name}, ${/^[AEFHILMNORSX]\d|^[AEIOU]/i.test(model) ? 'an' : 'a'} ${model},` : name, plan, flightName(live?.callsign), now);
      $('m-sure').textContent = sureText({ ...found, over: plan.over }, flight, airline, habitAt(flights, flight.from.icao));
      $('m-ready').textContent = readyText(plan, flight, now);
      $('m-ready').hidden = !$('m-ready').textContent;
      showMineLegs(now);
      $('m-answer').hidden = false;
      $('m-show').hidden = !live;
    } else {
      mineAnswer = { flight, found, plan: null, live: null, at: Date.now() };
      notes.push(noneText(flight, airline, usualBringer(flights, flight), byCode, now));
      const rows = found.others.slice(0, 6).map(({ plane, leg }) => worldRow(nameOf(plane), `${leg.from.iata} to ${leg.to.iata}, ${leg.state === 'landed' ? 'landed' : `lands ${whenThere(leg.to.zone, leg.lands, now)}`}`, () => goTo(plane), plane.id));
      $('m-others').replaceChildren(...rows);
      $('m-more').hidden = !rows.length;
    }
    mineSay(notes.filter(Boolean).join(' '));
    $('m-buttons').hidden = false;
    const name = $('mine').querySelector('summary').getBoundingClientRect(); // it stays at the top
    document.querySelector('.tools').scrollTop += $('m-ask').getBoundingClientRect().bottom - name.bottom; // past the boxes, to the answer
    showMine(fit);
  } catch (error) {
    if (passed()) return;
    mineSay(`${error.message}${error.retryAfter ? ` Try again in ${waitText(error.retryAfter)}.` : ''}`);
    $('m-buttons').hidden = false;
  }
}

/** The plane's flights in order, from the last ones it did to the reader's own. */
function showMineLegs(now) {
  const { flight, plan } = mineAnswer;
  const row = (kind, name, [from, to], text) => {
    const item = document.createElement('li');
    item.className = kind;
    const title = document.createElement('b');
    if (kind !== 'yours') title.style.fontWeight = 400;
    title.textContent = `${name ? `${name}, ` : ''}${from?.iata ?? 'unknown'} to ${to?.iata ?? 'unknown'}`;
    item.title = `${from ? placeName([from]) : 'Unknown'} to ${to ? placeName([to]) : 'unknown'}`;
    item.append(title, Object.assign(document.createElement('span'), { textContent: text }));
    return item;
  };
  const byCode = new Map(airports.map((place) => [place.icao, place]));
  const { current, next, own, over, done, astray } = plan;
  const landing = current && (current.state === 'leaving' ? 'about to leave' : `lands about ${whenThere(current.to.zone, Math.round(current.lands / 300_000) * 300_000, now)}`);
  const before = own || !current ? [] : [row('now', flightName(mineAnswer.live?.callsign), [current.from, current.to], landing)];
  const coming = (next ?? []).map(({ from, to, number }) => row('next', number && flightName(flight.airline + number), [byCode.get(from), byCode.get(to)], 'still to fly'));
  const landed = (one) => (one.unseen ? 'landed out of sight' : `landed ${whenThere(one.to.zone, one.landed, now)}`);
  const leaves = over ? landed(done.at(-1)) : own ? landing ?? (astray ? 'may have turned back' : 'landed') : flight.leaves === null ? 'your flight'
    : `${flight.leaves < now ? 'should have left' : 'leaves'} ${whenThere(flight.from.zone, flight.leaves, now)}`;
  // An own flight that has landed is the last of the ones done.
  const earlierOnes = (over || (own && !current && !astray) ? done.slice(0, -1) : done).slice(-3);
  $('m-legs').replaceChildren(
    ...earlierOnes.map((one) => row('done', flightName(one.callsign), [one.from, one.to], landed(one))),
    ...before, ...coming, row('yours', flight.name, [flight.from, flight.to], leaves),
  );
  $('m-count').textContent = countText(plan, flight);
}

/** Draws the plane's way on the map while the list is open. */
function showMine(fit = false) {
  const open = $('mine').open && mineAnswer?.plan;
  const { flight, plan } = open ? mineAnswer : {};
  const byCode = open && new Map(airports.map((place) => [place.icao, place]));
  const ways = !open ? [] : [
    ...plan.done.slice(-3).filter(({ from, to }) => from && to && from !== to).map(({ from, to }) => ['done', from, to]),
    ...(plan.current ? [['next', plan.current.from, plan.current.to]] : []),
    ...(plan.next ?? []).map(({ from, to }) => ['next', byCode.get(from), byCode.get(to)]),
    ...(plan.over || (plan.own && plan.current) ? [] : [['next', flight.from, flight.to]]),
  ];
  const ends = new Map(ways.flatMap(([, from, to]) => [from, to]).map((place) => [place.icao, place]));
  const drawnOnce = new Map(ways.map((way) => [[way[1].icao, way[2].icao].sort().join(), way])); // there and back is one line, for what is still to come
  map.getSource('mine')?.setData(collection([
    ...[...drawnOnce.values()].flatMap(([part, from, to]) => lines(greatCircle(from, to), { part }).features),
    ...[...ends.values()].map(({ lon, lat, iata }) => ({ type: 'Feature', properties: { code: iata }, geometry: { type: 'Point', coordinates: [lon, lat] } })),
  ]));
  const coming = ways.filter(([part]) => part === 'next');
  if (fit && ways.length) fitTo((coming.length ? coming : ways).flatMap(([, from, to]) => greatCircle(from, to)));
}

let ringed = false;

/** A ring and a name around the plane on the map, or at the airport where it is parked. */
function drawMine(t, ms) {
  const { found, live, plan } = ($('mine').open && mineAnswer) || {};
  const plane = live && (shown().get(live.id) ?? (replayAt === null ? live : null));
  const place = plane ? displayed(plane, t, ms) : plan?.here && replayAt === null ? [plan.here.lon, plan.here.lat] : null;
  if (!place && !ringed) return;
  ringed = Boolean(place);
  const properties = {
    name: SURE.includes(found?.how) ? 'Your plane' : 'Likely your plane',
    icon: plane ? planeIcon(map, lookOf(plane), plane.id === selectedId ? 'selected' : band(plane)) : '', // the other planes may not be there yet, or be hidden
    track: plane?.track ?? 0,
  };
  map.getSource('mine-now').setData(collection(place ? [{ type: 'Feature', properties, geometry: { type: 'Point', coordinates: place } }] : []));
}

$('mine').addEventListener('toggle', () => {
  if ($('mine').open && !$('m-day').value) $('m-day').value = dayNow();
  if ($('mine').open && mine && Date.now() - (mineAnswer?.at ?? 0) > MINE_FRESH) findMine();
  else showMine();
});
$('m-ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const wish = {
    text: $('m-flight').value.trim(), registration: $('m-plane').value.replace(/\s/g, '').toUpperCase(), day: $('m-day').value, time: $('m-time').value,
    from: $('m-from').value.trim(), to: $('m-to').value.trim(), part: 0,
  };
  if (mine?.text !== wish.text && $('m-from').value === (mine?.from ?? '')) wish.from = wish.to = $('m-from').value = $('m-to').value = ''; // they were for the flight before
  const same = mine && ['text', 'day', 'time', 'from', 'to'].every((key) => mine[key] === wish[key]);
  mine = keepMine(storage, { ...wish, ...(same && { part: mine.part, seen: mine.seen }) });
  findMine({ fit: true });
});
$('m-part').addEventListener('change', () => {
  mine = keepMine(storage, { ...mine, part: Number($('m-part').value), seen: undefined });
  findMine({ fit: true });
});
$('m-again').addEventListener('click', () => findMine());
$('m-show').addEventListener('click', () => mineAnswer?.live && goTo(planes.get(mineAnswer.live.id) ?? mineAnswer.live));
$('m-forget').addEventListener('click', () => {
  mineTurn++;
  mine = keepMine(storage, null);
  mineAnswer = null;
  fillMine();
  $('m-day').value = dayNow();
  for (const id of ['m-answer', 'm-more', 'm-buttons', 'm-parts']) $(id).hidden = true;
  for (const box of document.querySelectorAll('.m-end')) box.hidden = true;
  mineSay('');
  showMine();
  $('m-flight').focus();
});
fillMine();

// ---- The reader's own flights ----

const LOG_ROWS = 100;
const dayWords = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dayNow = (zone) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date()); // like 2026-03-12, in a time zone or else on this clock

function logNote(text) {
  $('l-note').textContent = text;
  $('l-note').hidden = !text;
}

function showFlown() {
  const open = $('log').open;
  const legs = open ? flownLegs(readFlown(storage), airports) : [];
  const ends = new Map(legs.flatMap(({ from, to }) => [from, to]).map((place) => [place.icao, place]));
  map.getSource('flown')?.setData(collection([
    ...flownWays(legs).flatMap(([from, to]) => lines(greatCircle(from, to)).features),
    ...[...ends.values()].map(({ lon, lat, iata }) => ({ type: 'Feature', properties: { code: iata }, geometry: { type: 'Point', coordinates: [lon, lat] } })),
  ]));
  if (!open) return;
  $('l-totals').textContent = legs.length ? totalsText(legs, distanceText) : 'Keep a list of flights you have taken, on this device only.';
  for (const id of ['l-save', 'l-globe', 'l-picture']) $(id).disabled = !legs.length;
  $('l-list').replaceChildren(...legs.slice(0, LOG_ROWS).map(({ flight, from, to, miles }) => {
    const item = document.createElement('li');
    const name = `${from.iata} to ${to.iata}`;
    const row = resultButton(name, [flight.flight, dayWords.format(new Date(flight.day))].filter(Boolean).join(', '), () => fitTo(greatCircle(from, to)));
    row.title = `${from.city || from.name} to ${to.city || to.name}, ${distanceText(miles)}`;
    item.append(row, removeButton(`Remove ${name} on ${dayWords.format(new Date(flight.day))}`, () => {
      removeFlown(storage, flight);
      showFlown();
    }));
    return item;
  }));
  if (legs.length > LOG_ROWS) logNote(`The newest ${LOG_ROWS} are listed here. All ${legs.length} count and are on the map.`);
}

let rounded = false; // whether the log made the Earth round for now
const GLOBE_CLOSEST = 3.4; // any closer, and it does not look like a globe any more

/** On narrow screens the list covers the map, so it is away while the globe shows. */
function lookAtGlobe(on) {
  $('log').classList.toggle('viewing', on);
  $('l-globe').textContent = !on ? 'See on the globe' : rounded ? 'Back to the flat map' : 'Back to the list';
}

/** All flights on a round Earth, which shows the ways as straight as they are flown. */
function seeOnGlobe() {
  if (shapeOfEarth() !== 'globe') {
    $('show-globe').checked = true;
    showGlobe();
    rounded = true;
  }
  lookAtGlobe(rounded || innerWidth <= 1060);
  fitTo(flownWays(flownLegs(readFlown(storage), airports)).flatMap(([from, to]) => greatCircle(from, to, 12)), GLOBE_CLOSEST);
}

function leaveGlobe() {
  if (rounded) {
    $('show-globe').checked = false;
    showGlobe();
  }
  rounded = false;
  lookAtGlobe(false);
}
$('l-globe').addEventListener('click', () => ($('log').classList.contains('viewing') ? leaveGlobe() : seeOnGlobe()));
$('show-globe').addEventListener('change', () => {
  rounded = false; // now it is the reader's own choice
  lookAtGlobe(false);
});

const IN_PICTURE = ['openmaptiles', 'ne2_shaded', 'photos', 'night', 'flown']; // the map itself and the reader's flights on it

async function pictureOfFlown() {
  const legs = flownLegs(readFlown(storage), airports);
  if (!legs.length) return null;
  if (shapeOfEarth() !== 'globe' || map.getZoom() > GLOBE_CLOSEST + 0.5) seeOnGlobe(); // otherwise the reader may have turned it
  const from = Date.now();
  while ((map.isMoving() || !map.areTilesLoaded()) && Date.now() - from < 5000) await new Promise((done) => setTimeout(done, 100));
  await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} 20px B612`)));
  // The planes in the air now have nothing to do with it, so they are away for a moment.
  const away = map.getStyle().layers.filter(({ source, layout }) => source && !IN_PICTURE.includes(source) && layout?.visibility !== 'none').map(({ id }) => id);
  const show = (visibility) => away.forEach((id) => map.setLayoutProperty(id, 'visibility', visibility));
  show('none');
  let photo;
  try {
    photo = await photoOfMap();
  } finally {
    show('visible');
  }
  const middle = map.getCenter();
  const { x, y } = map.project(middle);
  const sharp = photo.width / map.getCanvas().clientWidth;
  const crop = cropFor(photo, FLOWN, { x: x * sharp, y: y * sharp }, { down: 0.5, most: 2.2 * globeRadius(map.getZoom(), middle.lat) * sharp }); // the globe and a little around it
  const credits = creditText([...document.querySelectorAll('.maplibregl-ctrl-attrib-inner a')].filter((a) => /openfreemap|openmaptiles|openstreetmap|eox/.test(a.href)).map((a) => a.textContent).join(', '));
  return drawnPicture((canvas, colors) => drawFlown(canvas, { photo, crop, shape: FLOWN, flown: { ...flownTexts(legs, distanceText), credits: `Map: ${credits}` }, colors }));
}
pictures('l-picture', pictureOfFlown, () => 'my-flights');

$('log').addEventListener('toggle', () => {
  logNote('');
  if (!$('log').open) leaveGlobe();
  if ($('log').open) {
    $('l-day').max = dayNow();
    const plane = shown().get(selectedId);
    if (plane && route && !$('l-from').value) { // the open flight may be the one to add
      [$('l-from').value, $('l-to').value, $('l-day').value] = [route.origin.code, route.destination.code, dayNow()];
      $('l-flight').value = flightName(plane.callsign) ?? '';
    }
  }
  showFlown();
});

$('l-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const ends = [$('l-from'), $('l-to')].map((box) => ({ box, found: placesFor(airports, box.value) }));
  const unclear = ends.find(({ found }) => found.length !== 1);
  if (unclear) {
    logNote(whichText(unclear.box.value, unclear.found));
    unclear.box.focus();
    return;
  }
  const [from, to] = ends.map(({ found }) => found[0]);
  if (from === to) return logNote('Enter two different airports.');
  const flight = { day: $('l-day').value, from: from.icao, to: to.icao, flight: flightCode($('l-flight').value) };
  const list = addFlown(storage, flight);
  const kept = list.some((other) => other.day === flight.day && other.from === flight.from && other.to === flight.to);
  showFlown();
  logNote(kept ? `Added ${from.iata} to ${to.iata}.` : 'This browser does not allow saving it.');
  if (kept) for (const id of ['l-from', 'l-to', 'l-flight']) $(id).value = '';
});

$('l-save').addEventListener('click', () => {
  download(`flights-${dayNow()}.csv`, 'text/csv', flownFile(readFlown(storage)));
  logNote('Saved. Open the file on another device to have your flights there too.');
});
$('l-open').addEventListener('click', () => $('l-file').click());
$('l-file').addEventListener('change', async () => {
  const [file] = $('l-file').files;
  if (!file) return;
  const before = readFlown(storage).length;
  const { flights, skipped } = flownFrom(await file.text(), airports);
  $('l-file').value = ''; // so that the same file can be opened again
  const added = addFlown(storage, ...flights).length - before;
  showFlown();
  logNote(`${added} new ${added === 1 ? 'flight' : 'flights'} added.${skipped ? ` ${skipped} ${skipped === 1 ? 'row was' : 'rows were'} left out: each needs a date like 2026-03-12 and two airport codes.` : ''}`);
});

// ---- Planes near you ----

let watcher = null; // where to look from; stays in this page

/** Moves the map along, since only planes around the middle of the map are loaded. */
function lookFrom(place) {
  watcher = place;
  const nearest = airports.reduce((best, a) => {
    const miles = Math.abs(a.lat - place.lat) < 2 ? distanceNm(a, place) : Infinity;
    return miles < best.miles ? { miles, elevation: a.elevation } : best;
  }, { miles: 60, elevation: 0 });
  watcher.height ??= nearest.elevation * 0.3048;
  map.getSource('here')?.setData({ type: 'Point', coordinates: [watcher.lon, watcher.lat] });
  replay(null);
  const { x, y } = spotOf([watcher.lon, watcher.lat]);
  if (map.getZoom() < 7 || x < 0 || y < 0 || x > innerWidth || y > innerHeight) {
    map.flyTo({ center: [watcher.lon, watcher.lat], zoom: Math.max(map.getZoom(), 8.5), animate: !calm.matches });
  }
  showNear();
}

$('n-middle').addEventListener('click', () => {
  const { lng, lat } = map.getCenter();
  lookFrom({ lon: lng, lat });
});
$('n-here').addEventListener('click', () => {
  if (!navigator.geolocation) return void ($('n-note').textContent = 'This browser cannot tell where you are. Use the map centre instead.');
  $('n-note').textContent = 'Asking your browser where you are';
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => lookFrom({ lat: coords.latitude, lon: coords.longitude, height: coords.altitude ?? undefined }),
    ({ code }) => {
      $('n-note').textContent = code === 1
        ? 'Your browser did not share your location. Allow it in the address bar, or use the map centre.'
        : 'Your browser could not find your location. Try again, or use the map centre.';
    },
    { timeout: 15_000, maximumAge: 60_000 },
  );
});

let nearShown = '';

function showNear() {
  const open = $('near').open;
  if (map.getLayer('here')) map.setLayoutProperty('here', 'visibility', open ? 'visible' : 'none');
  if (!open || !watcher) return;
  const t = moment();
  const seen = planesInSky(watcher, [...shown().values()].filter((p) => t - p.lastContact < 60), (p) => displayed(p));
  for (const id of ['n-sky', 'n-caption']) $(id).removeAttribute('hidden');
  const note = seen.length
    ? `${seen.length} in the sky here, highest first. A fist held out at arm's length covers about 10°.`
    : request || !updatedAt ? 'Loading planes' : 'No planes in the sky here right now.';
  if ($('n-note').textContent !== note) $('n-note').textContent = note;

  $('n-dots').replaceChildren(...seen.map((spot) => {
    const { plane } = spot;
    const mark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const color = plane.id === selectedId ? SELECTED : BANDS.find(({ id }) => id === band(plane)).color;
    const [x, y] = onDome(spot);
    mark.setAttribute('d', lookOf(plane).path);
    mark.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${plane.track ?? 0}) scale(.6)`);
    mark.setAttribute('fill', color);
    mark.addEventListener('click', () => goTo(plane));
    return leading(mark, plane.id);
  }));

  const rows = seen.slice(0, 8).map((spot) => [spot.plane.id, nameOf(spot.plane), `${whereText(spot)}, ${distanceText(spot.miles)}`]);
  // Rebuilding the list would take the focus away from a button, so only do it when something changed.
  const now = JSON.stringify(rows);
  if (now === nearShown) return;
  nearShown = now;
  const focused = document.activeElement?.dataset?.near;
  $('n-planes').replaceChildren(...rows.map(([id, name, text]) => {
    const item = document.createElement('li');
    item.append(resultButton(name, text, () => shown().has(id) && goTo(shown().get(id)), id));
    item.firstChild.dataset.near = id;
    return item;
  }));
  if (focused) $('near').querySelector(`[data-near="${CSS.escape(focused)}"]`)?.focus();
}
$('near').addEventListener('toggle', showNear);
const TOOLS = [...document.querySelectorAll('.tools > details')];
const SIDE = [$('key'), $('settings')];

/** On small screens the tools are one row to swipe through. A button in front shows them all. */
function showAllTools(on) {
  const row = document.querySelector('.tools');
  if (row.classList.contains('all') === on) return;
  row.classList.toggle('all', on);
  row.scrollTo(0, 0);
  $('all-tools').setAttribute('aria-expanded', on);
  if (on && smallMap()) for (const other of SIDE) other.open = false; // there is no room for both
}
$('all-tools').addEventListener('click', () => showAllTools($('all-tools').getAttribute('aria-expanded') === 'false'));
document.addEventListener('pointerdown', ({ target }) => target.closest('.finder') || showAllTools(false)); // the map is what they want to see
for (const box of [...TOOLS, ...SIDE]) {
  box.addEventListener('toggle', () => {
    if (!box.open) return;
    box.parentElement.scrollTop = box.scrollTop = 0;
    foldCredits();
    if (smallMap()) for (const other of TOOLS.includes(box) ? SIDE : TOOLS) other.open = false; // there is no room for both
  });
}

// ---- Status and key ----

/** From where the reader looks at a round Earth. Nothing on a flat map, which has no far side. */
function readerNow() {
  const { lng: lon, lat } = map.getCenter();
  return shapeOfEarth() === 'globe' && { center: { lon, lat }, zoom: map.getZoom(), height: innerHeight };
}

function inView() {
  const area = view();
  const reader = readerNow();
  return [...shown().values()].filter((p) => p.lat >= area.south && p.lat <= area.north && p.lon >= area.west && p.lon <= area.east && (!reader || facesReader(p, reader)));
}

let summaryShown = '';

/** What is flying in view. Picking an airline or type filters the map to it, and picking it again undoes that. */
function showSummary() {
  if (!$('summary').open) return;
  const seen = inView().filter(visible);
  const { airlines, types, highest, fastest } = summaryOf(seen);
  const rounds = seen.filter(({ onGround }) => !onGround)
    .map((plane) => ({ plane, circles: circling(memory.path(plane.id)) }))
    .filter(({ circles }) => circles && !circles.misled).sort((a, b) => b.circles.rounds - a.circles.rounds || a.plane.id.localeCompare(b.plane.id)).slice(0, 6);
  const picked = $('filter-form').elements.text.value;
  const filterTo = (code) => () => {
    $('filter-form').elements.text.value = $('filter-form').elements.text.value === code ? '' : code;
    applyFilters();
    showSummary();
  };
  const flyTo = ({ id }) => () => shown().has(id) && goTo(shown().get(id));
  const lists = {
    airlines: airlines.map(([code, count]) => [code, AIRLINES[code], count.toLocaleString('en-US'), filterTo(code), ({ callsign }) => callsign?.startsWith(code), picked === code]),
    types: types.map(([code, count]) => [code, TYPES[code] ?? code, count.toLocaleString('en-US'), filterTo(code), ({ type }) => type === code, picked === code]),
    records: [
      highest && ['highest', `Highest: ${nameOf(highest)}`, altitudeText(highest), flyTo(highest), highest.id],
      fastest && ['fastest', `Fastest: ${nameOf(fastest)}`, speedText(fastest), flyTo(fastest), fastest.id],
    ].filter(Boolean),
    circles: rounds.map(({ plane, circles }) => [plane.id, nameOf(plane), roundsText(circles), flyTo(plane), plane.id]),
  };
  // Rebuilding the lists would take the focus away from a button, so only do it when something changed.
  const now = JSON.stringify([lists, highest?.id, fastest?.id, !seen.length]);
  if (now === summaryShown) return;
  summaryShown = now;
  $('v-none').hidden = Object.values(lists).some((rows) => rows.length);
  const focused = document.activeElement?.dataset?.row;
  for (const [list, rows] of Object.entries(lists)) {
    $(`v-${list}`).replaceChildren(...rows.map(([row, name, detail, go, about, pressed]) => {
      const item = document.createElement('li');
      item.append(resultButton(name, detail, go, about));
      item.firstChild.dataset.row = row;
      if (pressed !== undefined) item.firstChild.setAttribute('aria-pressed', pressed);
      return item;
    }));
    $(`v-${list}`).previousElementSibling.hidden = !rows.length && (list !== 'circles' || !seen.length);
  }
  $('v-circles-none').hidden = rounds.length > 0 || !seen.length;
  if (focused) $('summary').querySelector(`[data-row="${CSS.escape(focused)}"]`)?.focus();
}
$('summary').addEventListener('toggle', showSummary);

function showStatus() {
  $('status').classList.toggle('problem', Boolean(problem) || !navigator.onLine);
  let text = navigator.onLine ? problem : 'You are offline. Planes come back when you are connected.';
  if (!text && updatedAt) {
    const all = inView();
    const count = all.filter(visible).length;
    const total = passes || hiddenHeights.size ? ` of ${all.length.toLocaleString('en-US')}` : '';
    text = `${count.toLocaleString('en-US')}${total} aircraft in view, ${replayAt === null ? `updated ${Math.round((Date.now() - updatedAt) / 1000)} sec ago` : 'replayed'}`;
    if (loadedArea?.partial) text += '. Zoom in to see planes across the whole map.';
  }
  if (text && $('status').textContent !== text) $('status').textContent = text;
}

/** The key of the heights says how many planes in view fly at each, and which ones are off the map. */
function showHeights() {
  const seen = passes ? inView().filter(passes) : inView();
  for (const button of $('bands').querySelectorAll('button')) {
    const on = showsHeight(button.dataset.band);
    const text = on ? seen.filter((plane) => band(plane) === button.dataset.band).length.toLocaleString('en-US') : 'Hidden';
    if (button.lastChild.textContent !== text) button.lastChild.textContent = text;
    button.setAttribute('aria-pressed', on);
    button.title = on ? 'Hide these planes' : 'Show these planes';
  }
  $('bands-all').hidden = BANDS.every(({ id }) => showsHeight(id));
}

/** Puts the planes at some heights on the map, or takes them off. */
function showPlanesAt(ids, on) {
  for (const id of ids) {
    if (id !== 'ground') hiddenHeights[on ? 'delete' : 'add'](id);
    else if ($('ground').checked !== on) $('ground').click();
  }
  draw();
  showStatus();
  showHeights();
}
$('bands-all').addEventListener('click', () => {
  showPlanesAt(BANDS.map(({ id }) => id), true);
  $('bands').querySelector('button').focus(); // the button that was clicked is gone now
});

function showUnits() {
  $('bands').replaceChildren(...BANDS.map(({ id, label, color }) => {
    const item = document.createElement('li');
    const button = resultButton(label(), '', () => showPlanesAt([id], !showsHeight(id)));
    button.prepend(planeMark(PLAIN.jet, color));
    button.dataset.band = id;
    item.append(button);
    return item;
  }));
  showHeights();
  for (const mark of $('filter-form').querySelectorAll('[data-unit]')) mark.textContent = unitsNow()[mark.dataset.unit];
}
showUnits();

$('units').addEventListener('change', () => {
  const before = unitsNow();
  const now = useUnits($('units').value);
  try {
    storage.setItem('units', $('units').value);
  } catch {}
  // Numbers already typed into the filters keep their meaning.
  for (const [names, factor] of [[['lowest', 'highest'], now.perMetre / before.perMetre], [['slowest', 'fastest'], now.perMs / before.perMs]]) {
    for (const name of names) {
      const field = $('filter-form').elements[name];
      if (field.value !== '') field.value = Math.round(field.value * factor);
    }
  }
  scale.setUnit(now.scale);
  if (map.getSource('winds')) showWinds();
  showUnits();
  showWeather();
  applyFilters();
  showAll();
});
/** Dark or light, for the map and the panels. */
function showTheme() {
  const dark = isDark();
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // The bar around the page on phones, and the title bar of the installed app.
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
  if (map.getLayer('winds')) map.setLayoutProperty('winds', 'icon-image', dark ? 'wind-dark' : 'wind');
  for (const layer of map.getStyle()?.layers ?? []) {
    for (const [property, color] of Object.entries(darkPaint(layer))) {
      map.setPaintProperty(layer.id, property, dark ? color : lightPaint.get(layer.id)?.[property]);
    }
  }
}
function changeTheme() {
  showTheme();
  showCharts();
  showClouds(); // white clouds would not show on the light map
}
$('theme').addEventListener('change', () => {
  try {
    storage.setItem('theme', $('theme').value);
  } catch {}
  changeTheme();
});
darkDevice.addEventListener('change', () => $('theme').value === 'auto' && changeTheme()); // such as at sunset
$('names').addEventListener('change', () => {
  try {
    storage.setItem('names', $('names').value);
  } catch {}
  for (const [id, text] of Object.entries(nameTexts(drawnMap, $('names').value))) map.setLayoutProperty(id, 'text-field', text);
});
$('labels').addEventListener('change', () => {
  try {
    storage.setItem('labels', $('labels').value);
  } catch {}
  draw();
});
$('ground').addEventListener('change', () => {
  draw();
  showStatus();
  showHeights();
});
function showAll() {
  showStatus();
  showHeights();
  showSummary();
  showNear();
  showCompared();
  showStrip();
  showTraffic();
  showWall();
  if ($('measure').open) showMeasured();
  hintAgain();
  showRings();
  showReplay();
  showAlerts();
  if (!map.isMoving()) keepClear();
  showBack();
  if (endCockpit) showCockpit();
  loadFar();
  $('layers-on').textContent = `${LAYERS.filter((box) => box.checked).length} on`;
}
setInterval(showAll, 1000);

addEventListener('online', () => {
  if (map.getSource('planes')) load();
  else location.reload(); // the map itself never got here
});

// ---- Installed as an app ----

let installer = null; // the browser's own question, for browsers that let the page ask it
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installer = e;
  $('install').hidden = false;
});
$('install').addEventListener('click', () => {
  $('install').hidden = true; // it can be asked once, and comes back if the answer was no
  installer?.prompt();
});
addEventListener('appinstalled', () => ($('install').hidden = true));

/** Keeps the page's files for opening it without a connection. On later visits sw.js does that by itself. */
async function keepFiles() {
  const mine = performance.getEntriesByType('resource').map(({ name }) => new URL(name))
    .filter(({ origin, pathname }) => origin === location.origin && !pathname.startsWith('/api/'));
  await (await caches.open('files')).addAll([...new Set(['/', ...mine.map(({ pathname }) => pathname)])]);
}
addEventListener('load', async () => {
  if (!navigator.serviceWorker || embedded) return;
  try {
    const first = !navigator.serviceWorker.controller;
    await navigator.serviceWorker.register('/sw.js');
    if (first) await keepFiles();
  } catch {} // private windows may not allow it, and the app works without
});
