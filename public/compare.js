// Flights side by side: each has its own colour on the map, in the table and in the graphs.
import { distanceNm } from './geo.js';
import { GRAPH, LEAST } from './graph.js';
import { distanceText, heightText } from './units.js';

/** One for each flight that fits. These four also look different to people who are colour-blind. */
export const COLORS = ['#49b72c', '#a45c31', '#669bf1', '#9440c4'];

/** The first colour no flight has yet, or nothing when all are taken. */
export const freeColor = (flights) => COLORS.find((color) => !flights.some((flight) => flight.color === color));

/** One graph for several paths, over the same time and on the same scale, or null when there is too little to draw. */
export function sharedGraph(paths, measure) {
  const known = paths.map((path) => path.map((p) => ({ time: p.time, value: measure(p) })).filter((p) => p.value !== null));
  const all = known.flat();
  const [from, to, top] = all.reduce(([a, b, c], p) => [Math.min(a, p.time), Math.max(b, p.time), Math.max(c, p.value)], [Infinity, -Infinity, 0]);
  if (!(to - from >= LEAST)) return null;
  const x = (p) => (((p.time - from) / (to - from)) * GRAPH.width).toFixed(1);
  const y = (p) => (GRAPH.height * (1 - Math.max(0, p.value) / (top || 1))).toFixed(1);
  return { from, span: to - from, top, known, lines: known.map((path) => (path.length < 2 ? '' : `M${path.map((p) => `${x(p)} ${y(p)}`).join('L')}`)) };
}

const GAP = 10 * 60; // seconds; further from a report than this, nothing is known

/** What each path says at a moment, or null for the ones that say nothing about it. */
export const valuesAt = ({ known }, time) => known.map((path) => {
  const closest = path.reduce((best, p) => (best && Math.abs(best.time - time) <= Math.abs(p.time - time) ? best : p), null);
  return closest && Math.abs(closest.time - time) <= GAP ? closest.value : null;
});

/** How far two planes in the air are from each other, over the ground and in height. */
export function apartText(a, b) {
  if (a.onGround || b.onGround) return '';
  const heights = a.altitude == null || b.altitude == null ? '' : `, and ${heightText(Math.abs(a.altitude - b.altitude), 10)} in height`;
  return `${distanceText(distanceNm(a, b))} apart${heights}.`;
}
