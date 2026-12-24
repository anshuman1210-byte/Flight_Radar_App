// The view from a plane: satellite photos over real ground heights, seen from where the plane is.
import { Map as MapView } from '/vendor/maplibre/maplibre-gl.mjs';
import { PHOTOS, PHOTO_SEA } from './layers.js';

const GROUND = {
  type: 'raster-dem',
  encoding: 'terrarium',
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  tileSize: 256,
  maxzoom: 12,
  attribution: 'Ground heights: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>',
};
const LEVEL = 90; // degrees up from straight down
const AHEAD = 78; // a little below level, so there is ground to see
const EYE = 60; // metres to stay above the ground, for planes that are parked or landing

const turn = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

/**
 * Shows the view in `container`. `whereNow` gives the plane's place, altitude in metres and heading, or
 * null once it is gone. Returns a function that ends the view.
 */
export function openCockpit(container, whereNow) {
  const start = whereNow();
  const map = new MapView({
    container,
    interactive: false, // the camera belongs to the plane, and dragging turns the head
    center: [start.lon, start.lat],
    zoom: 10,
    maxPitch: 110,
    centerClampedToGround: false,
    fadeDuration: 0,
    attributionControl: { compact: true },
    style: {
      version: 8,
      sources: { photos: PHOTOS, ground: GROUND },
      layers: [
        { id: 'sea', type: 'background', paint: { 'background-color': PHOTO_SEA } },
        { id: 'photos', type: 'raster', source: 'photos' },
      ],
      terrain: { source: 'ground' },
      sky: {
        'sky-color': '#3f7fc4', 'horizon-color': '#d9e8f2', 'fog-color': '#cfdfea',
        'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75,
      },
    },
  });

  let { altitude, heading } = start;
  const look = { side: 0, tilt: AHEAD };
  let running = true;
  let last = performance.now();

  function frame(ms) {
    if (!running) return;
    requestAnimationFrame(frame);
    const now = whereNow();
    if (!now) return;
    // Reports come in steps, so ease towards each new height and heading.
    const k = 1 - Math.exp(-(ms - last) / 1500);
    last = ms;
    altitude += (now.altitude - altitude) * k;
    heading += turn(heading, now.heading) * k;
    const ground = map.queryTerrainElevation([now.lon, now.lat]) ?? 0;
    const eye = Math.max(altitude, ground + EYE);
    map.jumpTo(map.calculateCameraOptionsFromCameraLngLatAltRotation([now.lon, now.lat], eye, heading + look.side, look.tilt));
  }
  map.once('load', () => requestAnimationFrame(frame));

  const turnHead = (side, tilt) => {
    look.side = turn(0, look.side + side);
    look.tilt = Math.min(LEVEL + 15, Math.max(20, look.tilt + tilt));
  };
  const onDrag = (e) => e.buttons && turnHead(-e.movementX * 0.15, e.movementY * 0.15);
  const onKey = (e) => {
    const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key];
    if (step) turnHead(...step);
  };
  container.addEventListener('pointermove', onDrag);
  addEventListener('keydown', onKey);

  return function close() {
    running = false;
    container.removeEventListener('pointermove', onDrag);
    removeEventListener('keydown', onKey);
    map.remove();
  };
}
