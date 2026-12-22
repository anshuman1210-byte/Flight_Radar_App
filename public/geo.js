// Distances and map areas, shared by the page, the server and the tests.
const RAD = Math.PI / 180;
const EARTH_NM = 3440.065;

export function distanceNm(a, b) {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * EARTH_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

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
