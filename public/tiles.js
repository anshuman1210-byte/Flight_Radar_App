// Reads gates, taxiways and runways out of the free map's own tiles, so that they are known without zooming in to them.
const ZOOM = 14; // the closest the tiles go, and the only one with gates
const EDGE = 0.06; // of a tile, about 100 metres. A gate that close can be on the next tile
const KEPT = 40; // tiles

const POINT = 1;
const LINE = 2;

/** Which tiles hold a place and what is close around it, as "x/y". */
export function tilesAround({ lat, lon }, edge = EDGE) {
  const across = 2 ** ZOOM;
  const x = ((lon + 180) / 360) * across;
  const y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * across;
  const cells = (at) => [...new Set([at - edge, at, at + edge].map(Math.floor))];
  return cells(x).flatMap((i) => cells(y).map((j) => `${i}/${j}`));
}

// Tiles are written as protocol buffers: numbers in as few bytes as they need, and parts that each start with their length.
function readNumber(bytes, at) {
  let value = 0;
  let size = 1;
  let byte;
  do {
    byte = bytes[at.i++];
    value += (byte & 127) * size;
    size *= 128;
  } while (byte > 127);
  return value;
}

/** Each field of a message as [its number, value], or [its number, start, end] for the ones with a length. */
function* fieldsOf(bytes, start, end) {
  const at = { i: start };
  while (at.i < end) {
    const key = readNumber(bytes, at);
    const [field, type] = [Math.floor(key / 8), key % 8];
    if (type === 0) yield [field, readNumber(bytes, at)];
    else {
      const length = type === 2 ? readNumber(bytes, at) : type === 1 ? 8 : 4;
      at.i += length;
      yield [field, at.i - length, at.i];
    }
  }
}

function numbersOf(bytes, start, end) {
  const at = { i: start };
  const numbers = [];
  while (at.i < end) numbers.push(readNumber(bytes, at));
  return numbers;
}

/** The points or lines of a shape, on the tile's own grid. They are drawn like with a pen: move to, line to, each from the last place. */
function strokesOf(commands) {
  const strokes = [];
  let [x, y] = [0, 0];
  const step = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
  for (let i = 0; i < commands.length;) {
    const [command, count] = [commands[i] % 8, Math.floor(commands[i] / 8)];
    i++;
    if (command === 7) continue; // back to the start, for areas
    for (let k = 0; k < count; k++, i += 2) {
      [x, y] = [x + step(commands[i]), y + step(commands[i + 1])];
      if (command === 1) strokes.push([]);
      strokes.at(-1).push([x, y]);
    }
  }
  return strokes;
}

/** The named gates, taxiways and runways of a tile, in the form that the map library gives them. */
export function apronOf(bytes, tile) {
  const text = (start, end) => new TextDecoder().decode(bytes.subarray(start, end));
  for (const [field, start, end] of fieldsOf(bytes, 0, bytes.length)) {
    if (field !== 3) continue;
    const [keys, values, shapes] = [[], [], []];
    let name = '';
    let extent = 4096;
    for (const [part, a, b] of fieldsOf(bytes, start, end)) {
      if (part === 1) name = text(a, b);
      else if (part === 2) shapes.push([a, b]);
      else if (part === 3) keys.push(text(a, b));
      else if (part === 4) values.push([...fieldsOf(bytes, a, b)].map(([kind, from, to]) => (kind === 1 ? text(from, to) : null))[0]);
      else if (part === 5) extent = a;
    }
    if (name !== 'aeroway') continue;
    const [column, row] = tile.split('/').map(Number);
    const across = 2 ** ZOOM;
    const place = ([x, y]) => [((column + x / extent) / across) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * (row + y / extent)) / across))) * 180) / Math.PI];
    return shapes.flatMap(([a, b]) => {
      const parts = new Map([...fieldsOf(bytes, a, b)].map(([part, ...where]) => [part, where]));
      const type = parts.get(3)?.[0];
      if (![POINT, LINE].includes(type) || !parts.has(2) || !parts.has(4)) return [];
      const tags = numbersOf(bytes, ...parts.get(2));
      const properties = {};
      for (let i = 0; i < tags.length; i += 2) properties[keys[tags[i]]] = values[tags[i + 1]];
      if (!properties.ref) return [];
      const strokes = strokesOf(numbersOf(bytes, ...parts.get(4))).map((points) => points.map(place));
      return [{ properties, geometry: type === POINT ? { type: 'MultiPoint', coordinates: strokes.flat() } : { type: 'MultiLineString', coordinates: strokes } }];
    });
  }
  return [];
}

/** Knows what is around places at airports. `address` gives the map's address for tiles, once it is known. */
export function createAprons(address, { fetch = globalThis.fetch, now = Date.now } = {}) {
  const tiles = new Map(); // "x/y" -> { features, retry }

  async function load(tile, url) {
    const entry = { features: null, retry: Infinity };
    tiles.set(tile, entry);
    if (tiles.size > KEPT) tiles.delete(tiles.keys().next().value);
    try {
      const [x, y] = tile.split('/');
      const res = await fetch(url.replace('{z}', ZOOM).replace('{x}', x).replace('{y}', y));
      if (!res.ok) throw new Error(`No tile (${res.status})`);
      entry.features = apronOf(new Uint8Array(await res.arrayBuffer()), tile);
    } catch {
      entry.retry = now() + 60_000;
    }
  }

  return {
    /** What is around a place, or null while that is still loading. Asking for it loads it. */
    around(place) {
      const url = address();
      if (!url) return null;
      const wanted = tilesAround(place);
      for (const tile of wanted) if (!tiles.has(tile) || now() > tiles.get(tile).retry) load(tile, url);
      const found = wanted.map((tile) => tiles.get(tile)?.features);
      return found.every(Boolean) ? found.flat() : null;
    },
  };
}
