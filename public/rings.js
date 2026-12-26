// Rings around a place on the map, to see how far away things are.
import { placeFrom } from './geo.js';
import { distanceText, unitsNow } from './units.js';

const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000]; // in the reader's unit
const RINGS = 6;
const FARTHEST = 9000; // nautical miles. Beyond a quarter of the way round the Earth, rings get smaller again
const CORNERS = 90;

/** How far apart rings are when the map shows this many nautical miles on each side of the middle. */
export function ringStep(reach) {
  const shown = reach * unitsNow().perMile;
  return (STEPS.findLast((step) => step * 2.5 <= shown) ?? STEPS[0]) / unitsNow().perMile;
}

/** The rings as map shapes, each with its distance as a title. Past the date line, longitudes count on. */
export function ringShapes(place, step) {
  const rings = Array.from({ length: RINGS }, (_, i) => (i + 1) * step).filter((miles) => miles <= FARTHEST);
  return rings.map((miles) => {
    const line = [];
    for (let i = 0; i <= CORNERS; i++) {
      const { lat, lon } = placeFrom(place, (i * 360) / CORNERS, miles);
      const before = line.at(-1)?.[0] ?? place.lon;
      line.push([lon + 360 * Math.round((before - lon) / 360), lat]);
    }
    return { type: 'Feature', properties: { title: distanceText(miles) }, geometry: { type: 'LineString', coordinates: line } };
  });
}
