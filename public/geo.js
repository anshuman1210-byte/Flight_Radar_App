// Distances and map areas, shared by the page, the server and the tests.
const RAD = Math.PI / 180;
const EARTH_NM = 3440.065;

export function distanceNm(a, b) {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * EARTH_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Direction from one point towards another, in degrees clockwise from north. */
export function bearing(from, to) {
  const turn = (to.lon - from.lon) * RAD;
  const y = Math.sin(turn) * Math.cos(to.lat * RAD);
  const x = Math.cos(from.lat * RAD) * Math.sin(to.lat * RAD) - Math.sin(from.lat * RAD) * Math.cos(to.lat * RAD) * Math.cos(turn);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** The place some nautical miles away in a direction, as { lat, lon }. */
export function placeFrom({ lat, lon }, towards, miles) {
  const [a, b, d] = [lat * RAD, towards * RAD, miles / EARTH_NM];
  const there = Math.asin(Math.min(1, Math.max(-1, Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(b))));
  const turn = Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(there));
  return { lat: there / RAD, lon: ((((lon + turn / RAD + 180) % 360) + 360) % 360) - 180 };
}

/** The box around a path of [longitude, latitude] places. Past the date line, longitudes count on beyond 180 or -180. */
export function boundsOf(path) {
  const lons = [];
  for (const [lon] of path) lons.push(lons.length ? lon + 360 * Math.round((lons.at(-1) - lon) / 360) : lon);
  const lats = path.map(([, lat]) => lat);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compassPoint = (degrees) => POINTS[Math.round(degrees / 45) % 8];

export const centreOf = (v) => ({ lat: (v.south + v.north) / 2, lon: (v.west + v.east) / 2 });

/** Distance from a point to the farthest part of a view's edge. */
export function reachNm(point, v) {
  const mid = centreOf(v);
  let far = 0;
  for (const lat of [v.south, mid.lat, v.north]) {
    for (const lon of [v.west, mid.lon, v.east]) far = Math.max(far, distanceNm(point, { lat, lon }));
  }
  return far;
}

/** Whether loaded data still covers what is on screen. Areas are circles or boxes. */
export function covers(area, view) {
  if (!area) return false;
  if (area.partial) return distanceNm(area, centreOf(view)) < area.radius / 4;
  if (area.radius) return reachNm(area, view) <= area.radius;
  return area.south <= view.south && area.north >= view.north && area.west <= view.west && area.east >= view.east;
}

/** The same view with extra room on every side, as a share of its size. */
export function grow(v, share) {
  const [dy, dx] = [(v.north - v.south) * share, (v.east - v.west) * share];
  return {
    south: Math.max(-90, v.south - dy), north: Math.min(90, v.north + dy),
    west: Math.max(-180, v.west - dx), east: Math.min(180, v.east + dx),
  };
}

// Radius in nautical miles, and the grid in degrees that circle centres snap to.
const CIRCLES = [[40, 0.1], [80, 0.2], [150, 0.4], [250, 0.5]];
const ROOM = 3; // how much bigger than the view a circle should be, so most scrolls need no loading

/**
 * The circle of live data to load for a view. Standard sizes and centres mean people looking at one
 * place share an answer. Bigger circles cost no more, so leave room to scroll where possible.
 */
export function circleFor(view) {
  const mid = centreOf(view);
  let circle;
  for (const [radius, grid] of CIRCLES) {
    const snap = (v) => Number((Math.round(v / grid) * grid).toFixed(1));
    circle = { lat: snap(mid.lat), lon: snap(mid.lon), radius };
    if (reachNm(circle, view) * ROOM <= radius) return circle;
  }
  return reachNm(circle, view) <= circle.radius ? circle : { ...circle, partial: true };
}

/** Whether one circle reaches well past this view, so loading during a scroll will not be wasted. */
export function hasRoom(view) {
  const circle = circleFor(view);
  return reachNm(circle, view) * 2 <= circle.radius;
}

/** Whether a view needs new data, given the area already loaded and the view it was loaded for. */
export function needsLoad(area, view, loadedFor) {
  if (!covers(area, view)) return true;
  // Close to the edge of a circle, load the next one before the edge comes into view.
  if (area.radius) return !area.partial && distanceNm(area, centreOf(view)) > area.radius / 4 && !covers(area, grow(view, 0.15));
  // After zooming in from a very wide view, switch to the fresher close-up data.
  return Boolean(circleFor(loadedFor).partial) && !circleFor(view).partial;
}

/** A place as a point on a ball of size one. */
const onBall = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const TILE = 512; // pixels around the equator at zoom 0

/** How far the globe reaches from its middle, in pixels. */
export const globeRadius = (zoom, lat) => (TILE * 2 ** zoom) / (2 * Math.PI * Math.cos(lat * RAD));

const alongside = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const FACING = 0.2; // less than this is close to the edge of the globe, or past it

/** From where the most places can be seen, for ones too far apart to show at once. `middle` is kept where nothing is better. */
function bestSide(spots, middle) {
  const seen = (from) => spots.filter((spot) => alongside(spot, from) > FACING);
  let best = { from: middle, count: seen(middle).length };
  const step = Math.ceil(spots.length / 200); // plenty to choose from
  for (let i = 0; i < spots.length; i += step) {
    const sum = seen(spots[i]).reduce((all, spot) => all.map((v, k) => v + spot[k]), [0, 0, 0]);
    const from = sum.map((v) => v / (Math.hypot(...sum) || 1)); // the middle of all that can be seen from there
    const count = seen(from).length;
    if (count > best.count) best = { from, count };
  }
  return best.from;
}

/** The middle and zoom at which a globe shows a path of [longitude, latitude] places in a space of this size. */
export function globeFit(path, { width, height }, closest) {
  const spots = path.map(([lon, lat]) => onBall(lon, lat));
  const [x, y, z] = [0, 1, 2].map((i) => spots.reduce(([low, high], spot) => [Math.min(low, spot[i]), Math.max(high, spot[i])], [1, -1])).map(([low, high]) => low + high);
  const size = Math.hypot(x, y, z) || 1;
  const [mx, my, mz] = bestSide(spots, [x / size, y / size, z / size]);
  const middle = { lon: Math.atan2(my, mx) / RAD, lat: Math.min(80, Math.max(-80, Math.atan2(mz, Math.hypot(mx, my)) / RAD)) };
  const [east, north, up] = [onBall(middle.lon + 90, 0), onBall(middle.lon, middle.lat + 90), onBall(middle.lon, middle.lat)];
  const most = (axis) => spots.reduce((far, spot) => Math.max(far, Math.abs(alongside(spot, axis))), 1e-6);
  const behind = spots.some((spot) => alongside(spot, up) < FACING); // then show the whole ball
  const radius = Math.min(width / 2 / (behind ? 1 : most(east)), height / 2 / (behind ? 1 : most(north)));
  const zoom = Math.log2((radius * 2 * Math.PI * Math.cos(middle.lat * RAD)) / TILE);
  return { center: [middle.lon, middle.lat], zoom: Math.min(closest, zoom) };
}

const EYE = 1.5; // the map library looks from this many map heights away

/** Whether a place is on the side of the globe that faces the reader. */
export function facesReader(place, { center, zoom, height }) {
  const [a, b] = [onBall(place.lon, place.lat), onBall(center.lon, center.lat)];
  const radius = globeRadius(zoom, center.lat);
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > radius / (radius + EYE * height);
}

/** Points along the shortest path between two places. */
export function greatCircle(a, b, steps = 48) {
  const angle = distanceNm(a, b) / EARTH_NM;
  if (angle < 1e-6) return [[a.lon, a.lat], [b.lon, b.lat]];
  const xyz = (p) => [
    Math.cos(p.lat * RAD) * Math.cos(p.lon * RAD),
    Math.cos(p.lat * RAD) * Math.sin(p.lon * RAD),
    Math.sin(p.lat * RAD),
  ];
  const [p, q] = [xyz(a), xyz(b)];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const s = Math.sin((1 - i / steps) * angle) / Math.sin(angle);
    const t = Math.sin((i / steps) * angle) / Math.sin(angle);
    const [x, y, z] = p.map((v, k) => v * s + q[k] * t);
    return [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD];
  });
}

/**
 * Progress along a route, or null when the plane is nowhere near it. Routes are looked up by
 * callsign, and airlines reuse callsigns, so a mismatch means the route is wrong.
 */
export function routeProgress(route, plane) {
  const flown = distanceNm(route.origin, plane);
  const left = distanceNm(plane, route.destination);
  const direct = distanceNm(route.origin, route.destination);
  if (flown + left > direct * 1.3 + 100) return null;
  return { left, fraction: flown + left ? flown / (flown + left) : 0 };
}

/**
 * The route the right way round. Lists have some routes backwards, which shows when a flight began at its destination
 * and is well away from it by now. `start` is where its path begins.
 */
export function turnedRoute(route, start, plane) {
  const away = distanceNm(route.destination, start);
  const backwards = away < 40 && distanceNm(route.origin, start) > 80 && distanceNm(route.destination, plane) > away + 30;
  return backwards ? { ...route, origin: route.destination, destination: route.origin } : route;
}
