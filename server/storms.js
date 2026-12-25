// Tropical storms worldwide from GDACS, the disaster alert service of the United Nations and the European Commission.
// Free and without a key, but its answers do not allow calls straight from a web page.
import { createCache, createReader } from './shared.js';

const API = 'https://www.gdacs.org/gdacsapi/api';
const LIST = `${API}/events/geteventlist/SEARCH?eventlist=TC&alertlevel=Green;Orange;Red`; // without the levels, weaker storms are missing
const KEEP = 30 * 60_000; // new forecasts come every 6 hours
const MOST = 12;

const seconds = (text) => Date.parse(`${text}Z`) / 1000; // their times are in UTC but do not say so
const round = (number) => Math.round(number * 100) / 100;

/** "ZITA-26" becomes "Zita" and "IN-FA-26" "In-fa". Storms without a name have a number, like "03-20262027-27". */
export function stormName(text) {
  const [, number] = /^(\d+)-/.exec(text) ?? [];
  if (number) return `Storm ${Number(number)}`;
  const name = text.replace(/-\d+$/, '').toLowerCase();
  return name[0].toUpperCase() + name.slice(1).replace(/-\w$/, (end) => end.toUpperCase());
}

const KINDS = { 'Hurricane/Typhoon > 74 mph': 'Full tropical cyclone' };

/** Its place, forecast and reach out of the shapes on their map. Without shapes, it is just a place. */
export function toStorm({ properties: about, geometry }, shapes) {
  const at = geometry.coordinates;
  const kind = about.severitydata.severitytext.split('(')[0].trim();
  const reported = seconds(about.todate);
  // Counting on past the date line keeps the shapes in one piece.
  const near = ([lon, lat]) => [round(lon + 360 * Math.round((at[0] - lon) / 360)), round(lat)];
  const ring = (found, step) => found && found.geometry.coordinates[0].filter((_, i, all) => i % step === 0 || i === all.length - 1).map(near);

  const places = shapes.filter(({ properties }) => /^Point_Polygon_Point_/.test(properties.Class)).map(({ properties, geometry: { coordinates: [circle] } }) => {
    // Every place is a small circle, labelled like "24/12 18:00 UTC".
    const middle = [0, 1].map((axis) => circle.map((point) => point[axis])).map((all) => (Math.min(...all) + Math.max(...all)) / 2);
    const [day, month, hour, minute] = properties.polygonlabel.match(/\d+/g).map(Number);
    const year = new Date(reported * 1000).getUTCFullYear();
    const times = [year - 1, year, year + 1].map((y) => Date.UTC(y, month - 1, day, hour, minute) / 1000);
    const time = times.sort((a, b) => Math.abs(a - reported) - Math.abs(b - reported))[0];
    return { time, place: near(middle) };
  }).sort((a, b) => a.time - b.time);
  const strong = shapes.find(({ properties: { Class, featuretype, polygondate } }) => Class === 'Poly_Green' && featuretype === 'WindRadii' && polygondate === about.todate);

  return {
    name: stormName(about.eventname),
    kind: KINDS[kind] ?? kind[0] + kind.slice(1).toLowerCase(),
    strongest: about.severitydata.severity / 3.6, // m/s, over its life so far
    time: reported,
    at: near(at),
    past: places.filter(({ time }) => time < reported),
    ahead: places.filter(({ time }) => time > reported),
    cone: ring(shapes.find(({ properties }) => properties.Class === 'Poly_Cones'), 2) ?? null,
    windy: ring(strong, 6) ?? null, // where winds are above 60 km/h
    link: `https://www.gdacs.org/report.aspx?eventtype=TC&eventid=${Number(about.eventid)}`,
  };
}

export function createStorms({ fetch = globalThis.fetch, now = Date.now } = {}) {
  const cached = createCache(now);
  const read = createReader(fetch, now)('GDACS is not sending tropical storms right now.', (body) => Array.isArray(body?.features));

  async function load() {
    const { features } = await read(LIST);
    const current = features.filter(({ properties: p, geometry }) => p.eventtype === 'TC' && p.iscurrent === 'true' && geometry?.type === 'Point').slice(0, MOST);
    return Promise.all(current.map(async (storm) => {
      const { eventid, episodeid } = storm.properties;
      const shapes = await read(`${API}/polygons/getgeometry?eventtype=TC&eventid=${Number(eventid)}&episodeid=${Number(episodeid)}`).then((body) => body.features, () => []);
      return toStorm(storm, shapes);
    }));
  }

  return { getStorms: async () => ({ storms: await cached('storms', KEEP, load) }) };
}
