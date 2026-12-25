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
