// Small line graphs of a flight's height and speed, one above the other in time but each on its own scale.
import { distanceNm } from './geo.js';

const METRES_PER_NM = 1852;
export const GRAPH = { width: 300, height: 40 }; // drawing units, stretched to fit the page
const FASTEST = 360; // metres a second, about 700 knots, which no airliner flies
export const LEAST = 120; // seconds a path must cover before a graph says anything

export const heightOf = (p) => (p.onGround ? 0 : (p.altitude ?? null));
export const speedOf = (p) => p.speed ?? null;

/** Fills in missing speeds from the distance covered up to the next report. */
export const withSpeeds = (path) => path.map((p, i) => {
  const next = path[i + 1];
  const seconds = next ? next.time - p.time : 0;
  if (p.speed != null || seconds < 20) return p; // too close together for a fair answer
  const speed = (distanceNm(p, next) * METRES_PER_NM) / seconds;
  return speed > FASTEST ? p : { ...p, speed }; // interference with GPS makes positions jump
});

/** The line for one measure over a whole path, or null when there is too little to draw. The scale goes up to `least` or more. */
export function graphOf(path, measure, least = 0) {
  const known = path.map((p) => ({ time: p.time, value: measure(p) })).filter((p) => p.value !== null);
  if (known.length < 2) return null;
  const from = path[0].time;
  const span = path.at(-1).time - from;
  if (span < LEAST) return null;
  const top = Math.max(least, ...known.map((p) => p.value));
  const x = (p) => (((p.time - from) / span) * GRAPH.width).toFixed(1);
  const y = (p) => (GRAPH.height * (1 - Math.max(0, p.value) / (top || 1))).toFixed(1);
  const line = `M${known.map((p) => `${x(p)} ${y(p)}`).join('L')}`;
  return { line, area: `${line}L${x(known.at(-1))} ${GRAPH.height}L${x(known[0])} ${GRAPH.height}Z`, top, known, from, span };
}

/** The ground below a flight, from a list of { time, value }, on the scale of its height graph. */
export function groundShape(ground, { from, span, top }) {
  const below = ground.filter(({ time }) => time >= from && time <= from + span);
  if (!below.length || !top) return '';
  const spots = [{ ...below[0], time: from }, ...below, { ...below.at(-1), time: from + span }]; // all the way to both ends
  const line = spots.map(({ time, value }) => `${(((time - from) / span) * GRAPH.width).toFixed(1)} ${(GRAPH.height * (1 - value / top)).toFixed(1)}`);
  return `M0 ${GRAPH.height}L${line.join('L')}L${GRAPH.width} ${GRAPH.height}Z`;
}

/** The report closest to a place along the graph, from 0 at the start to 1 at the end. */
export function reportAt({ known, from, span }, fraction) {
  const time = from + span * fraction;
  return known.reduce((best, p) => (Math.abs(p.time - time) < Math.abs(best.time - time) ? p : best));
}
