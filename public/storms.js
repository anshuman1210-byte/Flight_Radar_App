// Tropical storms: where they are, where they came from and where they may go.
import { pace } from './units.js';

/** Everything to draw for the storms. Each shape says which storm it belongs to and which part of it this is. */
export function stormShapes(storms) {
  return storms.flatMap((storm, index) => {
    const shape = (part, type, coordinates, more) => ({ type: 'Feature', properties: { index, part, ...more }, geometry: { type, coordinates } });
    const [past, ahead] = [storm.past, storm.ahead].map((places) => places.map(({ place }) => place));
    return [
      storm.cone && shape('cone', 'Polygon', [storm.cone]),
      storm.windy && shape('windy', 'Polygon', [storm.windy]),
      past.length && shape('past', 'LineString', [...past, storm.at]),
      ahead.length && shape('ahead', 'LineString', [storm.at, ...ahead]),
      ...storm.ahead.map(({ time, place }) => shape('later', 'Point', place, { time })),
      shape('now', 'Point', storm.at, { name: storm.name, icon: storm.at[1] < 0 ? 'storm-south' : 'storm-north' }),
    ].filter(Boolean);
  });
}

/** Like "Tropical storm, winds up to 65 kt so far. Reported at 23:30." `clock` writes a time, given in seconds. */
export function stormText({ kind, strongest, time, ahead, cone }, clock) {
  const forecast = ahead.length ? ` The dashed line is its forecast until ${clock(ahead.at(-1).time)}${cone ? ', and the shape around it shows how sure that is' : ''}.` : '';
  return `${kind}, winds up to ${pace(strongest)} so far. Reported at ${clock(time)}.${forecast}`;
}
