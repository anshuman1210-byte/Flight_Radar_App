// Where planes report trouble with GPS. Every plane says how sure it is of its position. When several in one place
// are unsure at the same time, something on the ground is usually drowning out the satellites.
const WIDE = 1.5; // degrees of longitude from one side of a hexagon to the other
const SIDE = WIDE / Math.sqrt(3);
const KEEP = 3600; // seconds to remember a plane
const FEWEST = 3; // planes it takes to say something about a place
const RAD = Math.PI / 180;

// The map stretches towards the poles, so hexagons are laid out on the stretched map to look regular.
const stretched = (lat) => Math.asinh(Math.tan(Math.min(85, Math.max(-85, lat)) * RAD)) / RAD;
const unstretched = (y) => Math.atan(Math.sinh(y * RAD)) / RAD;

/** The hexagon a place is in, as its column and row. */
export function hexagonAt({ lat, lon }) {
  const y = stretched(lat);
  const r = (2 / 3) * (y / SIDE);
  const q = lon / WIDE - r / 2;
  const [cq, cr] = [Math.round(q), Math.round(r)];
  const cs = Math.round(-q - r);
  const [dq, dr, ds] = [Math.abs(cq - q), Math.abs(cr - r), Math.abs(cs + q + r)];
  if (dq > dr && dq > ds) return [-cr - cs, cr];
  return dr > ds ? [cq, -cq - cs] : [cq, cr];
}

/** Its outline, as a ring of [longitude, latitude]. */
export function outlineOf([q, r]) {
  const [x, y] = [WIDE * (q + r / 2), SIDE * 1.5 * r];
  return [0, 1, 2, 3, 4, 5, 0].map((i) => {
    const angle = (60 * i - 30) * RAD;
    return [x + SIDE * Math.cos(angle), unstretched(y + SIDE * Math.sin(angle))];
  });
}

export const GPS_LEVELS = {
  fine: { name: 'Fine', color: '#3f8f6b' },
  some: { name: 'Some trouble', color: '#d99a00' },
  many: { name: 'Much trouble', color: '#c62828' },
};

/** One plane alone may simply have a fault, so it does not count. */
export function gpsLevel(bad, total) {
  const share = Math.max(0, bad - 1) / total;
  return share > 0.1 ? 'many' : share > 0.02 ? 'some' : 'fine';
}

/** Collects what planes report for as long as the page is open, since few are in one place at any moment. */
export function createGpsMap() {
  const cells = new Map(); // "column,row" -> { cell, planes: id -> { time, bad } }

  return {
    add(aircraft) {
      for (const plane of aircraft) {
        if (!plane.gps || plane.onGround) continue; // indoors and between buildings, GPS is often poor
        const cell = hexagonAt(plane);
        const key = cell.join();
        if (!cells.has(key)) cells.set(key, { cell, planes: new Map() });
        cells.get(key).planes.set(plane.id, { time: plane.positionTime, bad: plane.gps === 'bad' });
      }
    },

    /** The hexagons there is something to say about. */
    cells(now) {
      const found = [];
      for (const [key, { cell, planes }] of cells) {
        for (const [id, { time }] of planes) if (now - time > KEEP) planes.delete(id);
        if (!planes.size) cells.delete(key);
        if (planes.size < FEWEST) continue;
        const bad = [...planes.values()].filter((p) => p.bad).length;
        found.push({ ring: outlineOf(cell), bad, total: planes.size, level: gpsLevel(bad, planes.size) });
      }
      return found;
    },
  };
}

export const gpsText = ({ bad, total }) => `${bad || 'None'} of the ${total} planes seen here had poor GPS`;
