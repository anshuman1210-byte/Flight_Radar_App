import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, parseBbox } from '../server/app.js';
import { createOpenSky, creditCost, snapBbox } from '../server/opensky.js';
import { altitudeText, band, climbText, project, searchAircraft } from '../public/flight.js';

const swiss = { south: 45.84, west: 6, north: 47.82, east: 10.52 };
const row = ['4bc8d4', 'PGT942  ', 'Turkey', 100, 100, 9.2, 47.5, 9243, false, 229, 103, 4.8, null, 9144, '6730', false, 0, 4];
const reply = (body, { status = 200, headers = {} } = {}) => new Response(JSON.stringify(body), { status, headers });

test('a moving plane is projected along its heading, and stops after a minute', () => {
  const plane = { lon: 0, lat: 0, speed: 111_320 / 60, track: 90, positionTime: 1000 };
  const [lon, lat] = project(plane, 1030);
  assert.ok(Math.abs(lon - 0.5) < 1e-9 && Math.abs(lat) < 1e-9);
  assert.deepEqual(project(plane, 5000), project(plane, 1060));
  assert.deepEqual(project({ ...plane, onGround: true }, 1030), [0, 0]);
  assert.ok(project({ ...plane, lon: 179.9 }, 1030)[0] < -179);
});

test('altitude bands and wording', () => {
  assert.equal(band({ altitude: 1000 }), 'low');
  assert.equal(band({ altitude: 5000 }), 'mid');
  assert.equal(band({ altitude: 11000 }), 'high');
  assert.equal(band({ onGround: true, altitude: 400 }), 'ground');
  assert.equal(altitudeText({ altitude: 10972.8 }), '36,000 ft');
  assert.equal(climbText({ climb: 0.3 }), 'Level');
  assert.equal(climbText({ climb: -5.08 }), 'Down 1,000 ft/min');
});

test('search puts callsigns that start with the query first', () => {
  const list = ['ASWR1', 'SWR22', 'DLH1'].map((callsign, i) => ({ callsign, id: `00000${i}` }));
  assert.deepEqual(searchAircraft(list, 'swr').map((a) => a.callsign), ['SWR22', 'ASWR1']);
  assert.deepEqual(searchAircraft(list, ' '), []);
});

test('views grow to a grid, stay on the globe and are priced by area', () => {
  const s = snapBbox(swiss);
  assert.ok(s.south <= swiss.south && s.west <= swiss.west && s.north >= swiss.north && s.east >= swiss.east);
  const world = { south: -90, west: -180, north: 90, east: 180 };
  assert.deepEqual(snapBbox(world), world);
  assert.deepEqual([creditCost(s), creditCost(world)], [1, 4]);
});

test('invalid map areas are refused', () => {
  assert.equal(parseBbox(new URLSearchParams('south=1&west=2&north=3')), null);
  assert.equal(parseBbox(new URLSearchParams('south=5&west=2&north=3&east=4')), null);
  assert.equal(parseBbox(new URLSearchParams('south=0&west=0&north=99&east=4')), null);
  assert.deepEqual(parseBbox(new URLSearchParams('south=0&west=0&north=3&east=4')), { south: 0, west: 0, north: 3, east: 4 });
});

test('simultaneous and repeat requests share one OpenSky call', async () => {
  let calls = 0;
  let clock = 0;
  const source = createOpenSky({
    now: () => clock,
    fetch: async () => (calls++, reply({ time: 100, states: [row, [...row.slice(0, 5), null, null]] })),
  });
  const [first] = await Promise.all([source.getAircraft(swiss), source.getAircraft(swiss)]);
  assert.equal(calls, 1);
  assert.equal(first.aircraft.length, 1);
  assert.equal(first.aircraft[0].callsign, 'PGT942');
  clock = 11_000;
  await source.getAircraft(swiss);
  assert.equal(calls, 2);
});

test('after a limit error OpenSky is left alone until the reset', async () => {
  let calls = 0;
  let clock = 0;
  const source = createOpenSky({
    now: () => clock,
    fetch: async () => (calls++, reply({}, { status: 429, headers: { 'X-Rate-Limit-Retry-After-Seconds': '120' } })),
  });
  await assert.rejects(source.getAircraft(swiss), { status: 429, retryAfter: 120 });
  clock = 60_000;
  await assert.rejects(source.getAircraft(swiss), { status: 429, retryAfter: 60 });
  assert.equal(calls, 1);
});

test('an expired token is renewed once', async () => {
  let tokens = 0;
  const source = createOpenSky({
    clientId: 'test-id',
    clientSecret: 'test-secret',
    fetch: async (url, options) => {
      if (url.includes('/token')) return reply({ access_token: `t${++tokens}`, expires_in: 1800 });
      return options.headers.Authorization === 'Bearer t2' ? reply({ time: 1, states: null }) : reply({}, { status: 401 });
    },
  });
  assert.deepEqual((await source.getAircraft(swiss)).aircraft, []);
  assert.equal(tokens, 2);
});

test('the server serves the page but nothing outside its folders', async (t) => {
  const app = createApp({ getAircraft: async () => ({ ok: true }), getTrack: async () => ({ path: [] }) });
  await new Promise((done) => app.listen(0, '127.0.0.1', done));
  t.after(() => app.close());
  const status = async (p) => (await fetch(`http://127.0.0.1:${app.address().port}${p}`)).status;
  assert.equal(await status('/'), 200);
  assert.equal(await status('/vendor/maplibre/maplibre-gl.mjs'), 200);
  assert.equal(await status('/..%2fpackage.json'), 404);
  assert.equal(await status('/%zz'), 400);
  assert.equal(await status('/api/aircraft?south=x'), 400);
  assert.equal(await status('/api/track?id=../../x'), 400);
  assert.equal(await status('/api/track?id=4bc8d4'), 200);
});
