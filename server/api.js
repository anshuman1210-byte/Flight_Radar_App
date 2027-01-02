// The app's API, shared by the local Node server and the Cloudflare Worker.
import { AT_ONCE } from '../public/routes.js';
import { LISTS } from '../public/world.js';

export function parseBbox(params) {
  const [south, west, north, east] = ['south', 'west', 'north', 'east'].map((k) =>
    params.get(k) ? Number(params.get(k)) : NaN,
  );
  const ok =
    [south, west, north, east].every(Number.isFinite) &&
    south >= -90 && north <= 90 && west >= -180 && east <= 180 && south < north && west < east;
  return ok ? { south, west, north, east } : null;
}

const bad = (error) => ({ status: 400, body: { error } });

async function route(source, { pathname, searchParams }) {
  if (pathname === '/api/aircraft') {
    const view = parseBbox(searchParams);
    return view ? { status: 200, body: await source.getAircraft(view) } : bad('Invalid map area');
  }
  if (pathname === '/api/track') {
    const id = searchParams.get('id') ?? '';
    return /^[0-9a-f]{6}$/.test(id) ? { status: 200, body: await source.getTrack(id) } : bad('Invalid aircraft id');
  }
  if (pathname === '/api/planes' && searchParams.has('registration')) {
    const registration = searchParams.get('registration');
    return /^[A-Z0-9][A-Z0-9-]{1,9}$/.test(registration) ? { status: 200, body: await source.getRegistered(registration) } : bad('Invalid registration');
  }
  if (pathname === '/api/planes') {
    const ids = searchParams.get('ids') ?? '';
    return /^[0-9a-f]{6}(,[0-9a-f]{6}){0,4}$/.test(ids) ? { status: 200, body: await source.getPlanes(ids.split(',')) } : bad('Invalid aircraft ids');
  }
  if (pathname === '/api/flights') {
    const callsigns = (searchParams.get('callsigns') ?? '').split(',');
    return callsigns.length <= AT_ONCE && callsigns.every((callsign) => /^[A-Z0-9]{2,8}$/.test(callsign))
      ? { status: 200, body: await source.getFlights(callsigns) }
      : bad('Invalid callsigns');
  }
  if (pathname === '/api/weather' || pathname === '/api/forecast') {
    const airport = searchParams.get('airport') ?? '';
    return /^[A-Z][A-Z0-9]{3}$/.test(airport)
      ? { status: 200, body: await (pathname === '/api/weather' ? source.getWeather(airport) : source.getForecast(airport)) }
      : bad('Invalid airport code');
  }
  if (pathname === '/api/sky') return { status: 200, body: await source.getSky() };
  if (pathname === '/api/us-areas') return { status: 200, body: await source.getUsAreas() };
  if (pathname === '/api/reports') return { status: 200, body: await source.getReports() };
  if (pathname === '/api/storms') return { status: 200, body: await source.getStorms() };
  if (pathname === '/api/delays') return { status: 200, body: await source.getDelays() };
  if (pathname === '/api/tracks') return { status: 200, body: await source.getTracks() };
  if (pathname === '/api/warnings') return { status: 200, body: await source.getWarnings() };
  if (pathname === '/api/world') {
    const list = searchParams.get('list') ?? '';
    return Object.hasOwn(LISTS, list) ? { status: 200, body: await source.getWorld(list) } : bad('Unknown list');
  }
  if (pathname === '/api/search') {
    const query = (searchParams.get('q') ?? '').replace(/\s+/g, '').toUpperCase();
    return /^[A-Z0-9]{2,8}$/.test(query)
      ? { status: 200, body: await source.search(query) }
      : bad('Enter a flight number like LH573, or a callsign like DLH573.');
  }
  return { status: 404, body: { error: 'Not found' } };
}

export async function handleApi(source, url) {
  try {
    return await route(source, url);
  } catch (error) {
    if (error.status) {
      return { status: error.status, body: { error: error.message, retryAfter: error.retryAfter } };
    }
    console.error(error);
    return { status: 500, body: { error: 'Something went wrong on the server.' } };
  }
}
