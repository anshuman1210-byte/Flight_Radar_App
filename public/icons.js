import { LANDING } from './airports.js';
import { BANDS } from './flight.js';

export const SELECTED = '#b3126b';
export const ALERT = '#c62828';

export const TOWER = 'M11.4 3.6h1.2v2.6h-1.2zM6.4 6.2h11.2v1.6H6.4zM7.2 8.7h9.6l-1.6 4H8.8zM10 13.6h4l.9 6.8H9.1z';

export const INK = '#14264f';

/** The pin for every airport, and one for each kind of weather. */
export function addAirportIcons(map) {
  addPin(map, 'airport-plain', INK, '#fff');
  for (const [id, { color, glyph = '#fff' }] of Object.entries(LANDING)) addPin(map, `airport-${id}`, color, glyph);
}

/** A control tower on a pin. The pin's point marks the airport, so parked planes sit below the badge. */
function addPin(map, name, fill, glyph) {
  const canvas = document.createElement('canvas');
  canvas.width = 52;
  canvas.height = 72;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(2, 2);
  ctx.translate(1, 1);
  const pin = new Path2D('M4 0h16a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4h-4.5L12 34 8.5 24H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z');
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = fill === '#fff' ? INK : '#fff';
  ctx.stroke(pin);
  ctx.fillStyle = fill;
  ctx.fill(pin);
  ctx.fillStyle = glyph;
  ctx.fill(new Path2D(TOWER));
  map.addImage(name, ctx.getImageData(0, 0, 52, 72), { pixelRatio: 2 });
}

/** An arrow for the wind, pointing north. */
export function addWindIcon(map, name, color, edge) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 88;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(2, 2);
  ctx.translate(22, 22);
  ctx.lineJoin = ctx.lineCap = 'round';
  const arrow = new Path2D('M0 16V-15M-7-7 0-15 7-7');
  for (const [ink, width] of [[edge, 6], [color, 2.5]]) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke(arrow);
  }
  map.addImage(name, ctx.getImageData(0, 0, 88, 88), { pixelRatio: 2 });
}

/** The sign for a tropical storm, whose arms turn the other way south of the equator. */
/** Marks for reports of bumps and ice: an outline for light, filled for moderate, larger and dark for severe. */
export function addReportIcons(map, color, dark) {
  const shapes = { bumps: 'M-6 2.5-3-1.5 0 2.5 3-1.5 6 2.5', ice: 'M0-5.5V5.5M-4.8-2.75 4.8 2.75M-4.8 2.75 4.8-2.75' };
  for (const [name, shape] of Object.entries(shapes)) {
    for (const [level, fill, ink, size] of [[1, '#fff', color, 1], [2, color, '#fff', 1], [3, dark, '#fff', 1.3]]) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 56;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.scale(2, 2);
      ctx.translate(14, 14);
      ctx.scale(size, size);
      ctx.lineJoin = ctx.lineCap = 'round';
      const badge = new Path2D('M-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0');
      ctx.fillStyle = fill;
      ctx.fill(badge);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = ink;
      ctx.stroke(badge);
      ctx.lineWidth = 2;
      ctx.stroke(new Path2D(shape));
      map.addImage(`${name}-${level}`, ctx.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
    }
  }
}

export function addStormIcons(map, color) {
  for (const [name, turn] of [['storm-north', 1], ['storm-south', -1]]) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 72;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.scale(2 * turn, 2);
    ctx.translate(18 * turn, 18);
    ctx.lineCap = 'round';
    const arms = new Path2D('M7 0C7 9 0 14-9 14M-7 0C-7-9 0-14 9-14');
    const eye = new Path2D('M-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0');
    for (const [ink, width] of [['#fff', 7], [color, 3.5]]) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.stroke(arms);
      ctx.stroke(eye);
    }
    ctx.fillStyle = '#fff';
    ctx.fill(new Path2D('M-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0'));
    map.addImage(name, ctx.getImageData(0, 0, 72, 72), { pixelRatio: 2 });
  }
}

/** Radio beacons, drawn like on pilots' charts: a hexagon, a square and a ring of dots. */
export function addBeaconIcons(map, color) {
  const draw = {
    vor: (ctx) => {
      ctx.stroke(new Path2D('M-8 0-4-7H4L8 0 4 7H-4Z'));
      ctx.fill(new Path2D('M-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'));
    },
    dme: (ctx) => {
      ctx.stroke(new Path2D('M-6-6H6V6H-6Z'));
      ctx.fill(new Path2D('M-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'));
    },
    ndb: (ctx) => {
      ctx.fill(new Path2D('M-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'));
      ctx.setLineDash([0.1, 3.27]);
      ctx.stroke(new Path2D('M-6.25 0a6.25 6.25 0 1 0 12.5 0a6.25 6.25 0 1 0-12.5 0'));
    },
  };
  for (const [name, shape] of Object.entries(draw)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 44;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.scale(2, 2);
    ctx.translate(11, 11);
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const [ink, width] of [['#fff', 5], [color, 2]]) {
      ctx.strokeStyle = ctx.fillStyle = ink;
      ctx.lineWidth = width;
      ctx.setLineDash([]);
      shape(ctx);
    }
    map.addImage(`beacon-${name}`, ctx.getImageData(0, 0, 44, 44), { pixelRatio: 2 });
  }
}

const PLANE_COLORS = { ...Object.fromEntries(BANDS.map(({ id, color }) => [id, color])), selected: SELECTED, alert: ALERT };

/** The name of the icon for a plane in one of the colours. It is drawn when it is first needed, with a white edge so that planes stand out from the map. */
export function planeIcon(map, { name, path, reach }, color) {
  const icon = `${name}-${color}`;
  if (map.hasImage(icon)) return icon;
  const ratio = 2.5; // sharp, also where the map draws planes larger
  const size = 2 * Math.ceil(Math.max(17, reach + 3)); // small planes are as easy to click as others
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * ratio;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(ratio, ratio);
  ctx.translate(size / 2, size / 2);
  const outline = new Path2D(path);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff';
  ctx.stroke(outline);
  ctx.fillStyle = PLANE_COLORS[color];
  ctx.fill(outline);
  map.addImage(icon, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
  return icon;
}
