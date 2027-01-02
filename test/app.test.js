import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { createApp } from '../server/app.js';
import { handleApi, parseBbox } from '../server/api.js';
import { createAdsbLol, toAircraft } from '../server/adsblol.js';
import { createOpenSky, creditCost, snapBbox } from '../server/opensky.js';
import { createLimits, isOwn, visitorOf } from '../server/guard.js';
import { HEADERS, headersFile } from '../server/headers.js';
import { createSource } from '../server/source.js';
import { flightsFrom } from '../server/trace.js';
import { createForecasts, toForecast, toUsArea } from '../server/forecast.js';
import { ceilingOf, createWeather, toSky } from '../server/weather.js';
import { circlesOf, roundsText } from '../public/circles.js';
import { findPhoto } from '../public/details.js';
import { brokenLandings, brokenText } from '../public/goaround.js';
import { apronOf, createAprons, tilesAround } from '../public/tiles.js';
import { sunAhead, sunAheadText, sunFrom, sunTimes, sunTimesText } from '../public/daylight.js';
import { ringShapes, ringStep } from '../public/rings.js';
import { comingWeather, forecastRow, landingLevel } from '../public/forecast.js';
import { boardRows, flightTour, otherEnd, stopAt, tourOf } from '../public/wall.js';
import { legOn, routesOf } from '../public/legs.js';
import { reportShapes, reportText, reportTitle } from '../public/reports.js';
import { createWinds, windGrid, windShapes } from '../public/winds.js';
import { createStorms, stormName, toStorm } from '../server/storms.js';
import { legText, legsOf, measuredLines, wholeText } from '../public/measure.js';
import { AT_ONCE, inParts, onTheWay, placeName, routeIn, usualFlights } from '../public/routes.js';
import { stormShapes, stormText } from '../public/storms.js';
import { createFaa, toDelays, toTracks } from '../server/faa.js';
import { delayLabel, delayText, reasonText } from '../public/delays.js';
import { SourceError } from '../server/shared.js';
import { landingText, lengthText, localTimeText, minutesAhead, momentAt, whenThere } from '../public/clock.js';
import { COLORS, apartText, freeColor, sharedGraph, valuesAt } from '../public/compare.js';
import { darkPaint, darkened } from '../public/dark.js';
import { graphOf, groundShape, heightOf, reportAt, speedOf, withSpeeds } from '../public/graph.js';
import { addFlown, flownFile, flownFrom, flownLegs, flownTexts, flownWays, readFlown, removeFlown, totals, totalsText, whichText } from '../public/logbook.js';
import { KEYS, shortcutOf } from '../public/keys.js';
import {
  callsignsFor, countText, findPlane, flightMinutes, flightsIn, flightsTo, flownOf, habitAt, keepMine, legOf, noneText, numbered, planFor, readMine, readyText, returnOf,
  spellings, sureText, turnOf, usualBringer, whereIsText,
} from '../public/myplane.js';
import { metresToLine, signLayers, spotText } from '../public/apron.js';
import { bumpsText, findBumps, heightAt, indexOf, placesAhead, stretches } from '../public/bumps.js';
import { LANGUAGES, nameTexts } from '../public/names.js';
import { groundAt, metresOf, spotsAlong, tileOf, zoomFor } from '../public/ground.js';
import { createGpsMap, gpsLevel, gpsText, hexagonAt, outlineOf } from '../public/gps.js';
import { createHistory } from '../public/history.js';
import {
  chartHint, CHARTS, chartSource, cloudTiles, nightRing, sunAt, toClouds, usAreaHeights, usAreaShapes, warningHeights, warningShapes, warningTitle,
} from '../public/layers.js';
import { embedCode, nameFor, readPlaces, removePlace, savePlace, viewFrom, viewLink } from '../public/places.js';
import { airlinesOf, callsignsOf, callsignsWith, flightCode, flightName, flightNumber, knownOf, numberIn, readFlight, sameFlight } from '../public/flightnumbers.js';
import { NUMBERS, SEASON_END, WAYS } from '../public/numbers.js';
import { addRecent, forgetRecent, isSaved, itemFrom, linkTo, readRecent, readSaved, toggleSaved } from '../public/saved.js';
import { areaAt, beaconIcon, beaconText, isInside, toArea, toBeacon, trackLine, trackText, trackWay } from '../public/airspace.js';
import { bearing, boundsOf, circleFor, covers, distanceNm, facesReader, globeFit, globeRadius, greatCircle, isAstray, needsLoad, placeFrom, reachNm, routeProgress, turnedRoute } from '../public/geo.js';
import { airportTraffic, conditionsText, intoWind, radioOf, runwayUse, runwayUseText, runwayWindText, runwaysText, searchAirports, sightText, skyText, toAirport, visibilityText, windText } from '../public/airports.js';
import { csvOf, kmlOf, pathParts, tripText } from '../public/path.js';
import { PLAIN, PLANES, lookOf } from '../public/planes.js';
import { TYPES } from '../public/types.js';
import { FLOWN, creditText, cropFor, linesOf, shapeFor, shortened } from '../public/picture.js';
import { distanceText, typedFeet, typedKnots, useUnits } from '../public/units.js';
import { lookAt, onDome, planesInSky, whereText } from '../public/sky.js';
import { keepWish, messagesFor, wantsMessages } from '../public/notify.js';
import { keepMoves, readMoves, readWatched, unwatch, watch, watchName, watchedPlanes } from '../public/watch.js';
import { LISTS, cityNear, surpriseOf, surprises, worldRows } from '../public/world.js';
import { airAt, airText, levelsAround, measuredAir, needsAir, pressureAt } from '../public/wind.js';
import { BANDS, LABELS, alertsFor, altitudeText, band, categoryText, climbText, doesText, filterFrom, instrumentsText, minutesLeft, project, searchAircraft, speedText, summaryOf, whatText } from '../public/flight.js';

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

test('labels say what was asked for, and never stay empty by accident', () => {
  const a = { id: 'abc123', callsign: 'IGO1', registration: 'VT-IZA', type: 'A20N', altitude: 10_668, speed: 230 };
  assert.deepEqual(Object.values(LABELS).map((label) => label.text(a)), ['6E1', '6E1\nA20N', 'IGO1', 'VT-IZA', '6E1\n35,000 ft\n447 kt', '']);
  const unknown = { id: 'abc123', callsign: '', onGround: true, altitude: null, speed: null };
  assert.deepEqual(Object.values(LABELS).map((label) => label.text(unknown)), ['ABC123', 'ABC123', 'ABC123', 'ABC123', 'ABC123', '']);
});

test('two short lines say what a plane is and does', () => {
  const plane = { callsign: 'AFR358', type: 'B772', altitude: 3657.6, climb: 9.144, speed: 164.6 };
  assert.deepEqual([whatText(plane), doesText(plane)], ['Air France, Boeing 777-200', '12,000 ft, up 1,800 ft/min, 320 kt']);
  assert.equal(doesText({ ...plane, climb: 0.2 }), '12,000 ft, 320 kt');
  assert.equal(whatText({ callsign: 'GCEZM', type: 'XYZ1' }), 'XYZ1'); // a registration, not an airline
  assert.equal(whatText({ callsign: '', type: null, category: 8 }), 'Helicopter');
  assert.equal(whatText({ callsign: '', type: null }), 'Aircraft type unknown');
  assert.equal(whatText({ callsign: 'FIRE1', type: 'GND' }), 'Airport vehicle');
  assert.deepEqual([doesText({ onGround: true, speed: 0 }), doesText({ onGround: true, speed: 8 })], ['On the ground', 'On the ground, 16 kt']);
  assert.equal(doesText({ altitude: null, speed: null, climb: null }), '');
});

test('search takes flight numbers and callsigns, and puts those that start with the query first', () => {
  const list = ['ASWR1', 'SWR22', 'DLH1', 'DAL573', 'DLH5731', 'DLH573', 'DLH4AB'].map((callsign, i) => ({ callsign, id: `00000${i}` }));
  const found = (query) => searchAircraft(list, query).map((a) => a.callsign);
  assert.deepEqual(found('swr'), ['SWR22', 'ASWR1']);
  assert.deepEqual(['lh573', 'LH 0573', 'dlh573'].map(found), Array(3).fill(['DLH573', 'DLH5731']));
  assert.deepEqual(found('dl'), ['DAL573', 'DLH4AB', 'DLH1', 'DLH573', 'DLH5731']); // Delta's DL573 before the callsigns of Lufthansa
  assert.deepEqual(found('4ab'), ['DLH4AB']);
  assert.deepEqual(found(' '), []);
});

test('filters combine airline, type, kind, altitude and speed', () => {
  const list = [
    { callsign: 'IGO6E1', type: 'A20N', registration: 'VT-IZA', category: 4, altitude: 10_000, speed: 230 },
    { callsign: 'AIC101', type: 'B788', registration: 'VT-ANB', category: 6, altitude: 3_000, speed: 150 },
    { callsign: 'VTHEL', type: 'EC35', registration: 'VT-HEL', category: 8, altitude: null, speed: null },
    { callsign: 'UAE5', type: 'A388', registration: 'A6-EDA', category: 6, onGround: true, altitude: null, speed: 0 },
  ];
  const shown = (filters) => list.filter(filterFrom(filters)).map((a) => a.callsign);
  assert.equal(filterFrom({}), null);
  assert.equal(filterFrom({ text: ' , ' }), null);
  assert.deepEqual(shown({ text: 'indigo' }), ['IGO6E1']); // by name
  assert.deepEqual(shown({ text: 'aic, a38' }), ['AIC101', 'UAE5']); // by code or type
  assert.deepEqual(shown({ text: 'A380, a320' }), ['UAE5']); // "A380" is a name for A388, but A320 is not an A320neo
  assert.deepEqual(shown({ text: 'boeing 787' }), ['AIC101']);
  assert.deepEqual(shown({ text: 'air' }), ['AIC101']); // airlines, and not every Airbus
  assert.deepEqual(['ek', 'EK 5', 'ai101, lh1', 'UAE5'].map((text) => shown({ text })), [['UAE5'], ['UAE5'], ['AIC101'], ['UAE5']]); // as on tickets
  const aegean = filterFrom({ text: 'a3, a330' }); // Airbus planes, and not the flights A3 1 and A3 301
  assert.deepEqual([aegean({ callsign: 'AEE301', type: 'B738' }), aegean({ callsign: 'AEE1', type: 'A333' })], [false, true]);
  assert.deepEqual(shown({ text: 'vt-' }), ['IGO6E1', 'AIC101', 'VTHEL']);
  assert.deepEqual(shown({ kind: 'rotor' }), ['VTHEL']);
  assert.deepEqual(shown({ lowest: 20_000 }), ['IGO6E1']); // unknown altitudes do not match
  assert.deepEqual(shown({ highest: 12_000 }), ['AIC101', 'UAE5']); // the ground counts as zero
  assert.deepEqual(shown({ text: 'vt-', slowest: 200, fastest: 400 }), ['AIC101']);
});

test('airports are found by code, city or name, whatever the accents', async () => {
  const list = JSON.parse(await readFile(new URL('../public/airports.json', import.meta.url))).map(toAirport);
  const codes = (query) => searchAirports(list, query).map((a) => a.iata);
  assert.ok(list.length > 3000);
  assert.equal(codes('maa')[0], 'MAA');
  assert.equal(codes('EGLL')[0], 'LHR');
  assert.equal(codes('zürich')[0], 'ZRH');
  assert.ok(codes('sao paulo').includes('GRU'));
  assert.ok(codes('kennedy').includes('JFK'));
  assert.deepEqual(codes('z'), []);
});

test('airports know their local time', async () => {
  const list = JSON.parse(await readFile(new URL('../public/airports.json', import.meta.url))).map(toAirport);
  const summer = Date.UTC(2026, 6, 15, 20, 30);
  const winter = Date.UTC(2026, 11, 25, 20, 30);
  const zone = (code) => list.find(({ iata }) => iata === code).zone;
  for (const { iata, zone } of list) assert.ok(Number.isFinite(minutesAhead(zone, winter)), iata);
  const ahead = (code, ms) => minutesAhead(zone(code), ms) / 60;
  assert.deepEqual(['DEL', 'KTM', 'URC', 'BAH', 'JFK', 'PHX', 'CVN', 'GAM', 'ULY'].map((code) => ahead(code, winter)), [5.5, 5.75, 8, 3, -5, -7, -7, -9, 4]);
  assert.deepEqual(['JFK', 'PHX', 'LHR', 'SYD'].map((code) => ahead(code, summer)), [-4, -7, 1, 10]);

  // Clocks are written the way the reader's computer is set up, so allow for both.
  assert.match(localTimeText('Asia/Kolkata', winter, 'Europe/London'), /^Local time 0?2:00( AM)? on Saturday, 5 h 30 min ahead of you$/);
  assert.match(localTimeText('America/New_York', winter, 'Europe/London'), /^Local time (15:30|3:30 PM), 5 h behind you$/);
  assert.match(localTimeText('Europe/Lisbon', winter, 'Europe/London'), /^Local time (20:30|8:30 PM)$/);
  assert.equal(localTimeText('Mars/Base', winter), '');
  assert.match(landingText('Europe/Paris', winter + 127_000, 'Europe/London'), /^Lands about (21:30|9:30 PM) there$/);
  assert.match(landingText('Europe/London', winter + 153_000, 'Europe/London'), /^Lands about (20:35|8:35 PM)$/);
  assert.equal(landingText('Mars/Base', winter), '');
});

test('traffic near an airport is sorted into landing, leaving and parked', () => {
  const airport = { lat: 0, lon: 0, elevation: 0 };
  const plane = (id, lat, feet, climb, track, onGround = false) => ({ id, lat, lon: 0, altitude: feet / 3.28084, climb, track, onGround });
  const traffic = airportTraffic(airport, [
    plane('final', 0.1, 1900, -4, 180), // 6 nm north, coming down towards it
    plane('level', 0.2, 3000, 0, 170),
    plane('leaving', -0.2, 7000, 10, 180),
    plane('overhead', 0.05, 36_000, 0, 180),
    plane('elsewhere', 0.3, 6000, -5, 0), // coming down, but going away
    plane('parked', 0.01, 0, 0, 0, true),
    plane('other airport', 0.4, 0, 0, 0, true),
    { ...plane('fire engine', 0.01, 0, 0, 0, true), category: 17 },
    { ...plane('tug', 0.01, 0, 0, 0, true), type: 'GND' },
  ]);
  const ids = Object.fromEntries(Object.entries(traffic).map(([k, list]) => [k, list.map((t) => t.plane.id)]));
  assert.deepEqual(ids, { arriving: ['final', 'level'], departed: ['leaving'], ground: ['parked'] });
  assert.ok(Math.abs(bearing({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) - 90) < 1e-9);
});

test('weather reports are put into words', () => {
  assert.equal(conditionsText({ conditions: '-SHRA BR', cloud: 'BKN' }), 'Light rain showers, mist');
  assert.equal(conditionsText({ conditions: '+TSRA' }), 'Heavy thunderstorm and rain');
  assert.equal(conditionsText({ conditions: 'FZFG' }), 'Freezing fog');
  assert.equal(conditionsText({ conditions: null, cloud: 'SCT' }), 'Scattered clouds');
  assert.equal(windText({ windFrom: 240, windSpeed: 18, windGust: 30 }), '18 kt from SW, gusts 30');
  assert.equal(windText({ windFrom: null, windSpeed: 3 }), '3 kt');
  assert.equal(windText({ windSpeed: 0 }), 'Calm');
  assert.deepEqual(['6+', '3.11', '0.25', null].map((visibility) => visibilityText({ visibility })), ['10 km or more', '5 km', '0.4 km', 'Not reported']);
});

test('airport weather is shared for ten minutes, and airports without reports are fine', async () => {
  let calls = 0;
  let clock = 0;
  const answers = [reply([{ obsTime: 5, temp: 26, wdir: 'VRB', wspd: 4, visib: 3.11, wxString: 'BR', cover: 'SCT' }]), new Response(null, { status: 204 }), reply({}, { status: 503 }), reply({}, { status: 503 }), reply({}, { status: 429 })];
  const { getWeather } = createWeather({ now: () => clock, patience: [500, 500], fetch: async () => answers[calls++] });
  const [a, b] = await Promise.all([getWeather('VOMM'), getWeather('VOMM')]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
  assert.deepEqual(a.weather, { time: 5, temperature: 26, windFrom: null, windSpeed: 4, windGust: null, visibility: '3.11', conditions: 'BR', cloud: 'SCT', ceiling: null });
  assert.deepEqual(await getWeather('ZZZZ'), { weather: null });
  clock = 11 * 60_000;
  await assert.rejects(getWeather('VOMM'), { status: 502, retryAfter: 15 }); // tried twice
  assert.equal(calls, 4);
  await assert.rejects(getWeather('EGLL'), { status: 502, retryAfter: 60 });
  await assert.rejects(getWeather('LSZH'), { status: 502, retryAfter: 60 }); // over the limit, so left alone
  assert.equal(calls, 5);
  assert.equal((await handleApi({ getWeather }, new URL('http://x/api/weather?airport=../a'))).status, 400);
});

test('a stalled weather request is tried again, and does not hold up other airports', async () => {
  const stalled = new Set(['VOMM']);
  let calls = 0;
  const fetch = (url) => {
    calls++;
    const airport = new URL(url).searchParams.get('ids');
    if (airport === 'YSSY' || stalled.delete(airport)) return new Promise(() => {}); // never answers
    return Promise.resolve(reply([{ temp: 20, obsTime: Date.now() / 1000 }]));
  };
  const { getWeather } = createWeather({ fetch, patience: [20, 20] });
  assert.equal((await getWeather('VOMM')).weather.temperature, 20);
  assert.equal(calls, 2);
  await assert.rejects(getWeather('YSSY'), { status: 502, retryAfter: 15 });
  assert.equal((await getWeather('EGLL')).weather.temperature, 20);
});

test('the sun is overhead where it should be, and night is on the other side', () => {
  const close = (a, b, by) => assert.ok(Math.abs(a - b) < by, `${a} is not close to ${b}`);
  const solstice = sunAt(Date.UTC(2026, 11, 21, 12)); // almanac: 23.44 south, near Greenwich at noon
  close(solstice.lat, -23.44, 0.05);
  close(solstice.lon, -0.5, 0.3);
  close(sunAt(Date.UTC(2026, 2, 20, 14, 46)).lat, 0, 0.05); // the March equinox
  close(Math.abs(sunAt(Date.UTC(2026, 5, 21, 0)).lon), 180, 1.5); // midnight at Greenwich

  const ring = nightRing(Date.UTC(2026, 11, 21, 12));
  assert.deepEqual(ring[0], ring.at(-1));
  assert.equal(ring.at(-2)[1], 90); // the North Pole is dark in December
  close(ring.find(([lon]) => lon === 0)[1], 66.5, 0.5); // the Arctic Circle, at noon
  assert.ok(ring.every(([lon, lat]) => Math.abs(lon) <= 180 && Math.abs(lat) <= 90));
});

test('an old weather report is checked again, and the newest one wins', async () => {
  const now = () => 100_000_000;
  const [old, older, fresh] = [80_000, 70_000, 99_000].map((obsTime) => ({ obsTime }));
  const ask = async (...reports) => {
    const dates = [];
    const fetch = async (url) => reply([reports[dates.push(new URL(url).searchParams.get('date')) - 1]]);
    const { getWeather } = createWeather({ now, patience: [500, 500], fetch });
    return [(await getWeather('VOMM')).weather.time, dates];
  };
  const pastTheCache = [null, '1970-01-02T03:50:00Z']; // the next ten-minute mark
  assert.deepEqual(await ask(fresh), [99_000, [null]]);
  assert.deepEqual(await ask(old, fresh), [99_000, pastTheCache]);
  assert.deepEqual(await ask(old, older), [80_000, pastTheCache]);

  // When no newer report can be had, the old one is only kept for a minute.
  let clock = 100_000_000;
  const reports = [old, old, fresh];
  const { getWeather } = createWeather({ now: () => clock, patience: [500, 500], fetch: async () => reply([reports.shift()]) });
  assert.equal((await getWeather('VOMM')).weather.time, 80_000);
  assert.equal((await getWeather('VOMM')).weather.time, 80_000);
  clock += 61_000;
  assert.equal((await getWeather('VOMM')).weather.time, 99_000);
});

test('current weather warnings come from both lists, even when one is down', async () => {
  const coords = [{ lon: 1, lat: 2 }, { lon: 3, lat: 4 }, { lon: 1, lat: 2 }];
  const valid = { validTimeFrom: 99_000, validTimeTo: 101_000, coords };
  const world = [
    { ...valid, hazard: 'VA', qualifier: 'ERUPTION MT SEMERU', base: 0, top: 14000 },
    { ...valid, hazard: 'TURB', base: 25000, top: 39000, coords: [coords, coords] },
    { ...valid, hazard: 'ICE', validTimeTo: 99_999 }, // over
    { ...valid, hazard: 'ICE', validTimeFrom: 100_001 }, // still to come
  ];
  const states = [{ ...valid, hazard: 'CONVECTIVE', altitudeHi1: 45000, altitudeLow1: null }];
  let down = false;
  const fetch = async (url) => (url.includes('/airsigmet') ? (down ? { status: 503 } : reply(states)) : reply(world));
  const options = { now: () => 100_000_000, patience: [500, 500], fetch };
  const { warnings } = await createWeather(options).getWarnings();
  assert.deepEqual(warnings.map(warningTitle), ['Volcanic ash from Semeru', 'Severe turbulence', 'Thunderstorms']);
  assert.deepEqual(warnings.map(warningHeights), ['Up to 14,000 ft', '25,000 ft to 39,000 ft', 'Up to 45,000 ft']);
  assert.deepEqual(warningShapes(warnings).map((s) => s.geometry.coordinates.length), [1, 2, 1]);
  assert.deepEqual(warningShapes(warnings)[0].geometry.coordinates, [[[[1, 2], [3, 4], [1, 2]]]]);
  down = true;
  assert.equal((await createWeather(options).getWarnings()).warnings.length, 2);
});

test('flights between two airports', async (t) => {
  const airport = (iata, icao, city, country, lat, lon) => ({ iata, icao, city, country, name: `${iata} Airport`, lat, lon, large: true });
  const airports = [
    airport('DXB', 'OMDB', 'Dubai', 'AE', 25.25, 55.36), airport('DWC', 'OMDW', 'Dubai(Jebel Ali)', 'AE', 24.9, 55.16),
    airport('LHR', 'EGLL', 'London', 'GB', 51.47, -0.45), airport('YXU', 'CYXU', 'London', 'CA', 43.04, -81.15),
    airport('LOS', 'DNMM', 'Lagos', 'NG', 6.58, 3.32), airport('LAX', 'KLAX', 'Los Angeles', 'US', 33.94, -118.41),
  ];
  const [dubai, jebelAli, london, , lagos] = airports;
  for (const query of ['DXB LHR', 'omdb-egll', 'dxb to LHR', 'DXB>LHR']) assert.deepEqual(routeIn(airports, query), [[dubai], [london]], query);
  assert.deepEqual(routeIn(airports, 'dubai to London'), [[dubai, jebelAli], [london]]);
  for (const query of ['Los Angeles', 'DXB', 'DXB DXB', 'Dubai to', 'Dubai to DWC', 'UAE1']) assert.equal(routeIn(airports, query), null, query);
  assert.deepEqual([placeName([dubai, jebelAli]), placeName([london])], ['Dubai', 'London']);
  assert.deepEqual(inParts(Array(AT_ONCE + 1).fill('A')).map((part) => part.length), [AT_ONCE, 1]);

  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    asked.push(url);
    return url.includes('/EG') ? { ok: true, json: async () => ({ EGLL: { OMDB: 'BAW105,107 UAE2|UAE1,3,5,7' } }) } : { status: 404 };
  });
  const legs = await usualFlights([dubai, jebelAli], [london]);
  assert.deepEqual(legs.map(({ from, back, callsigns }) => [from.iata, back, callsigns]), [
    ['DXB', false, ['UAE1', 'UAE3', 'UAE5', 'UAE7']], ['LHR', true, ['BAW105', 'BAW107', 'UAE2']],
  ]);
  assert.deepEqual(await usualFlights([lagos], [dubai]), []);
  assert.deepEqual(asked, ['/routes/EG.json', '/routes/DN.json']);

  const plane = (callsign, lat, lon, onGround = false) => ({ id: callsign, callsign, lat, lon, onGround });
  const planes = [plane('UAE1', 30, 48), plane('UAE3', 51.47, -0.45, true), plane('UAE5', 6, 100), plane('BAW1', 40, 30), plane('UAE7', 45, 20), plane('UAE2', 45, 20)];
  assert.deepEqual(onTheWay(planes, legs).map((f) => [f.plane.callsign, f.leg.to.iata, f.landed]), [
    ['UAE3', 'LHR', true], ['UAE7', 'LHR', false], ['UAE2', 'DXB', false], ['UAE1', 'LHR', false],
  ]);
});

test('a route listed backwards is turned round', () => {
  const route = { origin: { code: 'LHR', lat: 51.47, lon: -0.45 }, destination: { code: 'KUL', lat: 2.75, lon: 101.7 } };
  const [kualaLumpur, london, arabia, nearKualaLumpur] = [{ lat: 2.8, lon: 101.6 }, { lat: 51.4, lon: -0.5 }, { lat: 25, lon: 50 }, { lat: 2.9, lon: 101.8 }];
  assert.deepEqual(['origin', 'destination'].map((end) => turnedRoute(route, kualaLumpur, arabia)[end].code), ['KUL', 'LHR']);
  assert.equal(turnedRoute(route, london, arabia), route);
  assert.equal(turnedRoute(route, kualaLumpur, nearKualaLumpur), route); // seen only as it lands
});

test('a plane that turns back is noticed, and one that goes a long way round is not', () => {
  const [zurich, athens, telAviv] = [[47.46, 8.55], [37.94, 23.95], [32.01, 34.89]].map(([lat, lon]) => ({ lat, lon }));
  const route = { origin: zurich, destination: telAviv };
  /** Points on the way between places, and the plane at the last one. */
  const fly = (...places) => {
    const path = places.slice(1).flatMap((to, i) => Array.from({ length: 21 }, (_, n) => ({ lat: places[i].lat + ((to.lat - places[i].lat) * n) / 20, lon: places[i].lon + ((to.lon - places[i].lon) * n) / 20 })));
    return [path, { ...path.at(-1), track: bearing(path.at(-2), path.at(-1)) }];
  };
  const halfBack = { lat: 43, lon: 16 };
  assert.equal(isAstray(route, ...fly(zurich, athens)), false);
  assert.equal(isAstray(route, ...fly(zurich, telAviv)), false);
  assert.equal(isAstray(route, ...fly(zurich, athens, halfBack)), true);
  assert.equal(isAstray(route, ...fly(athens, halfBack)), true); // after a landing on the way, the path starts there
  assert.equal(isAstray(route, ...fly(zurich, telAviv, { lat: 34.8, lon: 38 })), true); // on to another airport
  const [path, plane] = fly(zurich, athens, halfBack);
  assert.equal(isAstray(route, path, { ...plane, onGround: true }), false);
  assert.equal(isAstray(route, path, { ...plane, track: null }), false);
  assert.equal(isAstray(route, ...fly(zurich, athens, { lat: 38.8, lon: 23 })), false); // just a turn, or a queue

  // From Amritsar to Birmingham, planes first fly south around closed airspace, away from both.
  const [amritsar, birmingham] = [{ lat: 31.71, lon: 74.8 }, { lat: 52.45, lon: -1.75 }];
  for (const places of [[{ lat: 24, lon: 71 }], [{ lat: 24, lon: 71 }, { lat: 23, lon: 62 }]]) assert.equal(isAstray({ origin: amritsar, destination: birmingham }, ...fly(amritsar, ...places)), false);
});

test('the stops of a flight are found by its number where the callsign does not tell it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(SEASON_END) - 1 });
  t.mock.method(globalThis, 'fetch', async (url) => (url === '/flights/ETD.json' ? Response.json({ 'OMAA-EGCC': '21', 'OMAA-EGLL-CYYZ': '7MF' }) : new Response('', { status: 404 })));
  const ports = [['AUH', 'OMAA'], ['MAN', 'EGCC'], ['LHR', 'EGLL'], ['YYZ', 'CYYZ']].map(([iata, icao]) => ({ iata, icao, city: iata, name: iata, lat: 0, lon: 0 }));
  const { routes } = await routesOf('ETD7MF', ports);
  assert.deepEqual(routes.flat().map(({ origin, destination }) => [origin.code, destination.code]), [['AUH', 'LHR'], ['LHR', 'YYZ']]);
});

test('a flight with stops shows the leg the plane is on', async (t) => {
  const ports = [['JFK', 'KJFK', 'New York', 40.64, -73.78], ['MXP', 'LIMC', 'Milan', 45.63, 8.73], ['DXB', 'OMDB', 'Dubai', 25.25, 55.36], ['LHR', 'EGLL', 'London', 51.47, -0.45]]
    .map(([iata, icao, city, lat, lon]) => ({ iata, icao, city, name: city, lat, lon }));
  const [newYork, milan, dubai, london] = ports;
  const asAnswer = ({ iata, icao, city, lat, lon }) => ({ iata_code: iata, icao_code: icao, municipality: city, latitude: lat, longitude: lon });
  const known = { TST5: [newYork, milan], TST6: [london, dubai], TST7: [newYork, milan] };
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === '/flights/TST.json') return Response.json({ 'KJFK-LIMC-OMDB': '5,6,9', 'EGLL-OMDB': '7,8', 'LIMC-EGLL-LIMC': '10', 'LIMC-XXXX-EGLL': '11' });
    const pair = known[url.split('/').at(-1)];
    if (!url.startsWith('https://api.adsbdb.com/v0/callsign/')) throw new Error('offline');
    return pair ? Response.json({ response: { flightroute: { airline: { name: 'Test' }, origin: asAnswer(pair[0]), destination: asAnswer(pair[1]) } } }) : new Response('', { status: 404 });
  });
  const leg = async (callsign, plane, start) => {
    const found = legOn((await routesOf(callsign, ports)).routes, plane, start);
    return found && `${found.origin.code}-${found.destination.code}`;
  };
  const gulf = { lat: 25.79, lon: 54.07, track: 105 };
  const atlantic = { lat: 50, lon: -30, track: 90 };
  assert.equal(await leg('TST5', gulf), 'MXP-DXB'); // adsbdb knows only the leg before
  assert.equal(await leg('TST5', atlantic), 'JFK-MXP');
  assert.equal(await leg('TST9', gulf), 'MXP-DXB'); // adsbdb knows nothing
  assert.equal(await leg('TST6', { lat: 38, lon: 32, track: 120 }), 'LHR-DXB'); // the lists contradict each other
  assert.equal(await leg('TST6', atlantic), 'JFK-MXP');
  assert.equal(await leg('TST7', gulf), 'LHR-DXB'); // the one from adsbdb does not fit
  assert.equal(await leg('TST5', { lat: -30, lon: 20, track: 0 }), null);

  // Around the stop, the way it flies and where it began tell the two legs apart.
  assert.equal(await leg('TST5', { lat: 46, lon: 7.8, track: 120 }), 'JFK-MXP');
  assert.equal(await leg('TST5', { lat: 45.2, lon: 9.6, track: 125 }), 'MXP-DXB');
  const turningAfterTakeOff = { lat: 45.8, lon: 8.5, track: 300 };
  assert.equal(await leg('TST5', turningAfterTakeOff, { ...milan, onGround: true }), 'MXP-DXB');
  assert.equal(await leg('TST5', turningAfterTakeOff, { ...newYork, onGround: true }), 'JFK-MXP');
  const between = { lat: 48.6, lon: 4.2 };
  assert.deepEqual([await leg('TST10', { ...between, track: 315 }), await leg('TST10', { ...between, track: 135 })], ['MXP-LHR', 'LHR-MXP']);

  const suburb = ports.map((port) => (port === milan ? { ...port, city: 'Ferno (VA)' } : port));
  assert.deepEqual((await routesOf('TST5', suburb)).routes[0].map(({ origin, destination }) => [origin.city, destination.city]), [['New York', 'Milan'], ['Milan', 'Dubai']]);
  assert.deepEqual(await routesOf('', ports), { airline: '', routes: [[], []] });
  assert.deepEqual((await routesOf('TST11', ports)).routes, [[], []]); // an airport the app does not have
  assert.deepEqual((await routesOf('ABC1', ports)).routes, [[], []]); // without the list
});

test('a picture shows the plane, the map around it and all credits', () => {
  const wide = shapeFor({ width: 1440, height: 700 });
  const tall = shapeFor({ width: 390, height: 844 });
  assert.ok(wide.width > wide.height && tall.width < tall.height);
  assert.deepEqual(cropFor({ width: 1440, height: 700 }, wide, { x: 100, y: 100 }), { x: 0, y: 0, width: 1440, height: 504 });
  for (const plane of [{ x: 5, y: 5 }, { x: 1430, y: 690 }, { x: 700, y: 350 }]) {
    const { x, y, width, height } = cropFor({ width: 1440, height: 300 }, wide, plane);
    assert.ok(x >= 0 && y >= 0 && x + width <= 1440.01 && y + height <= 300.01);
    assert.ok(plane.x >= x && plane.x <= x + width);
  }
  const letters = (text) => text.length;
  assert.deepEqual(linesOf('Flights: adsb.lol  (ODbL), The OpenSky Network', 20, letters), ['Flights: adsb.lol', '(ODbL), The OpenSky', 'Network']);
  assert.deepEqual([shortened('Air India', 9, letters), shortened('Air India Express', 10, letters)], ['Air India', 'Air India…']);
  assert.equal(creditText('OpenFreeMap © OpenMapTiles  Data from OpenStreetMap'), 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap (openstreetmap.org/copyright)');
});

test('a globe turns to a route and shows only its near side', () => {
  const room = { width: 800, height: 400 };
  const across = globeFit([[-20, 0], [20, 0]], room, 11);
  assert.deepEqual(across.center.map(Math.round), [0, 0]);
  const halfWay = globeRadius(across.zoom, 0) * Math.sin((20 * Math.PI) / 180);
  assert.ok(Math.abs(halfWay - 400) < 1); // reaches from edge to edge
  const pacific = globeFit([[170, 10], [-170, 10]], room, 11);
  assert.equal(Math.round(Math.abs(pacific.center[0])), 180);
  const farApart = globeFit([[0, 0], [175, 0]], room, 11);
  assert.ok(globeRadius(farApart.zoom, 0) <= 200.1); // the whole ball fits
  assert.equal(globeFit([[8, 47], [8, 47]], room, 11).zoom, 11);
  const reader = { center: { lon: 80, lat: 13 }, zoom: 1.6, height: 700 };
  assert.deepEqual([{ lon: 77, lat: 28 }, { lon: -100, lat: 40 }, { lon: 175, lat: 13 }].map((place) => facesReader(place, reader)), [true, false, false]);
});

test('airports list the radio frequencies people talk on', () => {
  const heathrow = [['ATIS', 113.75], ['ATIS', 121.935], ['CLD', 121.975], ['DIR', 119.725], ['GND', 121.9], ['GND', 121.7], ['GND', 121.7], ['TWR', 118.5], ['UNIC', 122.95], ['TWR', 257.8]];
  assert.deepEqual(radioOf(heathrow), [['Information', 121.935], ['Delivery', 121.975], ['Ground', 121.7, 121.9], ['Tower', 118.5], ['Approach', 119.725]]);
  assert.deepEqual(radioOf([['CTAF', 122.8], ['ASOS', 119.9]]), [['Pilots', 122.8]]);
  assert.deepEqual(radioOf([]), []);
});

test('the ground below a flight comes from a few height pictures', () => {
  const path = [{ time: 0, lat: 47, lon: 8 }, { time: 60, lat: 47, lon: 8.1 }, { time: 3600, lat: 47, lon: 15 }];
  const spots = spotsAlong(path);
  assert.ok(spots.length > 140 && spots.length < 160);
  assert.ok(spots.every(({ time }, i) => !i || time > spots[i - 1].time));
  assert.deepEqual([spots[0].lon, spots.at(-1).lon], [8, 15]);
  assert.ok(Math.abs(spots.find(({ time }) => time > 1800).lon - 11.5) < 0.2); // fills the gap
  assert.ok(new Set(spots.map((spot) => tileOf(spot, zoomFor(spots)).tile)).size <= 6);
  assert.equal(zoomFor([path[0]]), 9);
  assert.deepEqual(tileOf({ lon: 0, lat: 0 }, 1), { tile: '1/1/1', x: 0, y: 0 });
  assert.deepEqual(tileOf({ lon: 180, lat: 90 }, 1).tile, '1/1/0');
  assert.deepEqual([metresOf(128, 0, 0), metresOf(130, 100, 128), metresOf(120, 0, 0)], [0, 612.5, 0]);
  const ground = [{ time: 0, value: 0 }, { time: 100, value: 200 }];
  assert.deepEqual([-5, 50, 100, 200].map((time) => groundAt(ground, time)), [0, 100, 200, 200]);
  assert.equal(groundShape(ground, { from: 0, span: 200, top: 400 }), 'M0 40L0.0 40.0L0.0 40.0L150.0 20.0L300.0 20.0L300 40Z');
  assert.equal(groundShape([], { from: 0, span: 200, top: 400 }), '');
});

test('a surprise is an airline flight in the air that has not come up before', () => {
  const airports = [{ large: true, lat: 13, lon: 80 }, { large: false, lat: 1, lon: 1 }, { large: true, lat: -17, lon: 179 }];
  const looks = surprises(airports, () => 0.99);
  assert.deepEqual(looks.map(({ path }) => path), ['/api/aircraft', '/api/world', '/api/aircraft', '/api/world']);
  assert.deepEqual(looks[0].query, { south: -19, north: -15, west: 177, east: 180 });
  assert.ok(surprises(airports).filter(({ query }) => query.list).every(({ query }) => query.list in LISTS));
  const aircraft = [{ id: 'a', callsign: 'UAE1' }, { id: 'b', callsign: 'N123' }, { id: 'c', callsign: 'SIA2', onGround: true }, { id: 'd' }, { id: 'e', callsign: 'QFA9' }];
  assert.equal(surpriseOf(aircraft, new Set(['a']), () => 0).id, 'e');
  assert.equal(surpriseOf(aircraft, new Set(['a', 'e'])), undefined);
});

test('place names come in the chosen language, and in English where there is none', () => {
  const own = ['case', ['has', 'name:nonlatin'], ['concat', ['get', 'name:latin'], ' ', ['get', 'name:nonlatin']], ['get', 'name']];
  const layers = [{ id: 'city', layout: { 'text-field': own } }, { id: 'road-number', layout: { 'text-field': ['get', 'ref'] } }, { id: 'water' }];
  assert.deepEqual(nameTexts(layers, ''), { city: own });
  assert.deepEqual(nameTexts(layers, 'nonsense'), { city: own });
  assert.deepEqual(nameTexts(layers, 'ta').city.slice(0, 3), ['coalesce', ['get', 'name:ta'], ['get', 'name:en']]);
  assert.ok(Object.keys(LANGUAGES).length > 20);
  assert.match(embedCode('https://example.com/', { lat: 1, lon: 2, zoom: 3 }, { names: 'ta' }), /&amp;names=ta#/);
});

test('distances are measured along the shortest line over the globe', () => {
  const [london, newYork] = [{ lat: 51.47, lon: -0.45 }, { lat: 40.64, lon: -73.78 }];
  const legs = legsOf([london, newYork, london]);
  assert.deepEqual(legs.map(legText), ['2,992 nm to the W (288°)', '2,992 nm to the NE (051°)']);
  assert.equal(wholeText(legs.slice(0, 1), lengthText), '2,992 nm, about 6 h 25 min at 467 kt.');
  assert.equal(wholeText(legs, lengthText), 'Altogether 5,983 nm, about 12 h 50 min at 467 kt.');
  const [{ line, middle, text }] = measuredLines(legs);
  assert.ok(line.length > 40 && middle[1] > 51.5 && text === '2,992 nm');
  assert.deepEqual([legsOf([]), legsOf([london])], [[], []]);
});

test('pilot reports tell how strong the bumps and the ice were', async () => {
  const blank = { obsTime: 99_000, lat: 40, lon: -100, fltLvl: 360, pirepType: 'PIREP', acType: 'BCS3', tbInt1: '', tbInt2: '', icgInt1: '', icgInt2: '' };
  const list = [
    { ...blank, tbInt1: 'LGT', tbInt2: 'MOD-SEV', tbBas1: 330, tbTop1: 360 },
    { ...blank, icgInt1: 'LGT-MOD', tbInt1: 'LGT', pirepType: 'AIREP', acType: 'UAL14' },
    { ...blank, tbInt1: 'NEG' },
    { ...blank, tbInt1: 'SEV', lat: null },
  ];
  let asked;
  const fetch = async (url) => ((asked = url), reply(list));
  const { reports } = await createWeather({ now: () => 100_000_000, patience: [500, 500], fetch }).getReports();
  assert.ok(asked.includes('/pirep?') && asked.includes('inten=lgt'));
  assert.deepEqual(reports.map(reportTitle), ['Severe turbulence', 'Light turbulence and moderate icing']);
  assert.deepEqual(reports.map((report) => reportText(report, () => '9:41')), [
    'Between 33,000 ft and 36,000 ft, reported at 9:41 from an Airbus A220-300.', 'At 36,000 ft, reported at 9:41 by flight UAL14.',
  ]);
  assert.deepEqual(reportShapes(reports).map(({ properties }) => properties.icon), ['bumps-3', 'ice-2']);
});

test('airports are sorted by their weather for landing', async () => {
  const csv = [
    'raw_text,station_id,observation_time,latitude,flight_category,metar_type',
    '"SPECI EGLL, WITH A COMMA",EGLL,1970-01-01T02:50:00.000Z,51.5,IFR,SPECI',
    '"METAR EGLL",EGLL,1970-01-01T02:20:00.000Z,51.5,VFR,METAR', // older than the one above
    '"METAR VOMM",VOMM,1970-01-01T02:30:00.000Z,13,MVFR,METAR',
    '"METAR KJFK",KJFK,1970-01-01T02:30:00.000Z,40.6,,METAR',
    'METAR OMDB,OMDB,1970-01-01T02:30:00.000Z,25.2,VFR,METAR',
    '"METAR YSSY",YSSY,1969-12-31T20:00:00.000Z,-33.9,VFR,METAR', // too old
  ].join('\n');
  const sky = { VFR: ['OMDB'], MVFR: ['VOMM'], IFR: ['EGLL'], LIFR: [] };
  assert.deepEqual(toSky(csv, 10_800), sky);

  const zipped = gzipSync(csv);
  const answers = [new Response(null, { status: 503 }), new Response(zipped.subarray(0, 40)), new Response(zipped)];
  let calls = 0;
  const { getSky } = createWeather({ now: () => 10_800_000, patience: [500, 500, 500], fetch: async () => answers[calls++] });
  assert.deepEqual(await Promise.all([getSky(), getSky()]), [{ sky }, { sky }]); // no answer, then half of one, then all of it
  assert.equal(calls, 3);
  assert.deepEqual((await handleApi({ getSky }, new URL('http://x/api/sky'))).body, { sky });
});

test('the dark map changes colours and nothing else', () => {
  const layers = [
    { id: 'background', type: 'background', paint: { 'background-color': 'white' } },
    { id: 'highway_minor', type: 'line', layout: { 'line-cap': 'round' }, paint: { 'line-color': 'grey', 'line-width': 2 } },
    { id: 'label_city', type: 'symbol' },
    { id: 'road_shield_us', type: 'symbol' }, // a white sign, which suits both
    { id: 'gps', type: 'fill', paint: { 'fill-color': 'red' } },
    { id: 'photos', type: 'raster' },
  ];
  const dark = darkened(layers);
  assert.deepEqual(dark.map((l) => l.id), layers.map((l) => l.id));
  assert.deepEqual([dark[1].paint['line-width'], dark[1].layout], [2, layers[1].layout]);
  assert.notEqual(dark[1].paint['line-color'], 'grey');
  assert.deepEqual(layers.map((l) => Object.keys(darkPaint(l)).length), [1, 1, 2, 0, 0, 0]);
  assert.equal(dark[4].paint['fill-color'], 'red');
});

test('traffic seen earlier can be replayed', () => {
  const memory = createHistory({ keep: 300 });
  const plane = (id, positionTime, lon, more) =>
    ({ id, callsign: id, positionTime, lat: 0, lon, altitude: lon * 1000, speed: 100, track: 90, onGround: false, ...more });
  memory.add([plane('a', 1000, 1), plane('b', 1000, 5)], 1000);
  memory.add([plane('a', 1020, 2)], 1020);
  memory.add([plane('a', 1020, 2)], 1040); // the same report again
  memory.add([plane('a', 1200, 9, { callsign: 'new' })], 1200);
  assert.equal(memory.start, 1000);
  assert.deepEqual(memory.path('a').map((p) => p.time), [1000, 1020, 1200]);
  assert.deepEqual(memory.path('nobody'), []);

  const half = memory.at(1010).get('a');
  assert.deepEqual([half.lon, half.altitude, half.lastContact, half.callsign], [1.5, 1500, 1000, 'new']);
  const on = memory.at(1050).get('b'); // no report since 1000, so carried on at its speed
  assert.ok(on.lon > 5.04 && on.lon < 5.05);
  assert.deepEqual([...memory.at(1100).keys()], []); // both were silent for too long
  assert.equal(memory.at(1200).get('a').lon, 9);
  assert.equal(memory.at(999).size, 0);

  memory.add([plane('a', 1410, 10)], 1410);
  assert.equal(memory.start, 1110);
  assert.deepEqual(memory.path('a').map((p) => p.time), [1020, 1200, 1410]); // one report from before is kept
  assert.deepEqual(memory.path('b'), []);

  const small = createHistory({ limit: 100 });
  for (let t = 0; t <= 600; t += 20) small.add(Array.from({ length: 10 }, (_, i) => plane(`p${i}`, t, 1)), t);
  assert.ok(small.start > 300 && small.start < 600, `starts at ${small.start}`);
});

test('height and speed graphs follow the reports', () => {
  const path = [
    { time: 0, lat: 0, lon: 0, altitude: null, onGround: true, speed: null },
    { time: 60, lat: 0, lon: 0.1, altitude: 500, speed: 50 },
    { time: 240, lat: 0, lon: 0.4, altitude: 1000, speed: null },
  ];
  const height = graphOf(path, heightOf);
  assert.equal(height.line, 'M0.0 40.0L75.0 20.0L300.0 0.0');
  assert.equal(height.area, 'M0.0 40.0L75.0 20.0L300.0 0.0L300.0 40L0.0 40Z');
  assert.equal(height.top, 1000);
  assert.equal(reportAt(height, 0.3).value, 500);
  assert.equal(graphOf(path, speedOf), null); // one speed is not a line
  const speeds = withSpeeds(path).map((p) => p.speed);
  assert.ok(Math.abs(speeds[0] - 185.3) < 0.5); // 6 nm in a minute
  assert.deepEqual(speeds.slice(1), [50, null]);
  assert.equal(withSpeeds([{ time: 0, lat: 0, lon: 0 }, { time: 60, lat: 1, lon: 0 }])[0].speed, undefined); // a jump, not a flight
  assert.equal(graphOf(path.slice(0, 2), heightOf), null); // only a minute long
  assert.ok(graphOf(path.map((p) => ({ ...p, onGround: true })), heightOf).line.endsWith('300.0 40.0')); // never left the ground
});

test('compared flights share one time and one scale', () => {
  const path = (from, heights) => heights.map((altitude, i) => ({ time: from + i * 100, altitude }));
  const long = path(1000, [0, 5000, 10_000, null, 10_000]);
  const late = path(1200, [2500, 5000]);
  const graph = sharedGraph([long, late, [], path(1300, [100])], heightOf);
  assert.deepEqual([graph.from, graph.span, graph.top], [1000, 400, 10_000]);
  assert.deepEqual(graph.lines, ['M0.0 40.0L75.0 20.0L150.0 0.0L300.0 0.0', 'M150.0 30.0L225.0 20.0', '', '']);
  assert.deepEqual(valuesAt(graph, 1210), [10_000, 2500, null, 100]);
  assert.deepEqual(valuesAt(graph, 1950), [10_000, null, null, null]); // too long after the others were heard
  assert.equal(sharedGraph([path(1000, [5, 5])], heightOf), null);
  assert.equal(sharedGraph([], heightOf), null);

  const flights = COLORS.map((color) => ({ color }));
  assert.equal(freeColor([]), COLORS[0]);
  assert.equal(freeColor([flights[0], flights[2]]), COLORS[1]); // a colour someone gave back
  assert.equal(freeColor(flights), undefined);

  const [a, b] = [{ lat: 50, lon: 8, altitude: 10_000 }, { lat: 51, lon: 8, altitude: 9_390 }];
  assert.equal(apartText(a, b), '60 nm apart, and 2,000 ft in height.');
  assert.equal(apartText(a, { ...b, altitude: null }), '60 nm apart.');
  assert.equal(apartText(a, { ...b, onGround: true }), '');
});

test('several planes are asked for at once, and only with proper ids', async () => {
  const asked = [];
  const near = createAdsbLol({
    now: () => 1_000_000,
    fetch: async (url) => {
      asked.push(url.split('/v2')[1]);
      return reply({ now: 1_000_000, ac: [plane] });
    },
  });
  const source = createSource({ near });
  const planes = (ids) => handleApi(source, new URL(`http://x/api/planes?ids=${ids}`));
  const [first] = await Promise.all([planes('4d2414,3c6444'), planes('3c6444,4d2414')]);
  assert.deepEqual(asked, ['/hex/3c6444,4d2414']);
  assert.equal(first.body.aircraft[0].callsign, 'EWG3592');
  const refused = ['', '4d2414,', '../x', '4d2414,3c6444,4d2414,3c6444,4d2414,3c6444'];
  assert.deepEqual((await Promise.all(refused.map(planes))).map(({ status }) => status), refused.map(() => 400));
});

test('cold cloud tops are drawn and warm ground is left clear', () => {
  const pixels = Uint8ClampedArray.from([60, 60, 60, 255, 170, 170, 170, 255, 250, 250, 250, 255, 250, 250, 250, 0]);
  const alphas = [...toClouds(pixels, [1, 2, 3])].filter((_, i) => i % 4 === 3);
  assert.deepEqual(alphas, [0, 128, 255, 0]); // ground, thin cloud, thick cloud, outside the picture
  assert.deepEqual([...pixels.slice(4, 7)], [1, 2, 3]);
  assert.match(cloudTiles('2026-12-24T03:00:00Z', 'dark'), /^clouds:\/\/dark\/https:.*time=2026-12-24T03:00:00Z&bbox=\{bbox-epsg-3857\}$/);
});

test('heights, speeds and distances follow the chosen units', () => {
  const plane = { altitude: 10_668, speed: 231.5, climb: -5.08 };
  const words = () => [altitudeText(plane), speedText(plane), climbText(plane), distanceText(100), BANDS[2].label(), windText({ windFrom: 90, windSpeed: 10, windGust: 20 })];
  try {
    assert.deepEqual(words(), ['35,000 ft', '450 kt', 'Down 1,000 ft/min', '100 nm', '10,000 to 25,000 ft', '10 kt from E, gusts 20']);
    useUnits('metric');
    assert.deepEqual(words(), ['10,668 m', '833 km/h', 'Down 5.1 m/s', '185 km', '3,000 to 7,600 m', '19 km/h from E, gusts 37']);
    assert.equal(Math.round(typedFeet(3048)), 10_000); // filters work in feet and knots
    assert.equal(Math.round(typedKnots(1852)), 1000);
    assert.equal(typedFeet(null), null);
  } finally {
    useUnits('aviation');
  }
});

test('a flown path can be saved for maps and spreadsheets', () => {
  const path = [
    { time: 1_798_086_600, lat: 28.5, lon: 77.1, altitude: null, speed: 10, onGround: true },
    { time: 1_798_086_660, lat: 28.6, lon: 77.2, altitude: 3048, speed: 200, onGround: false },
    { time: 1_798_086_720, lat: 28.7, lon: 77.3, altitude: null, speed: null, onGround: false },
  ];
  const kml = kmlOf('A<B&1', path);
  assert.match(kml, /<name>A&#60;B&#38;1<\/name>/);
  assert.match(kml, /\n77\.10000,28\.50000,0\n77\.20000,28\.60000,3048\n77\.30000,28\.70000,3048\n/);
  assert.match(kml, /ODbL/);
  assert.deepEqual(csvOf(path).trim().split('\r\n'), [
    'Time (UTC),Latitude,Longitude,Height (ft),Speed (kt),Source',
    '2026-12-24 04:30:00,28.50000,77.10000,0,19,Positions from adsb.lol (ODbL 1.0) and The OpenSky Network',
    '2026-12-24 04:31:00,28.60000,77.20000,10000,389,',
    '2026-12-24 04:32:00,28.70000,77.30000,,,',
  ]);
});

test('the summary counts airlines and types, and finds the highest and fastest', () => {
  const plane = (callsign, type, altitude, speed, more) => ({ id: callsign, callsign, type, altitude, speed, ...more });
  const found = summaryOf([
    plane('IGO12', 'A20N', 9000, 230), plane('IGO7', 'A21N', 11_000, 220), plane('AIC1', 'A20N', null, null),
    plane('ZZZ1', 'B738', 5000, 250), plane('VTABC', null, 300, 40), plane('SVA5', 'A20N', 0, 300, { onGround: true }),
    plane('TUG', 'GND', null, 5), plane('', null, 100, 10),
  ]);
  assert.deepEqual(found.airlines, [['IGO', 2], ['AIC', 1], ['SVA', 1]]); // unknown airlines and tail numbers are left out
  assert.deepEqual(found.types, [['A20N', 3], ['A21N', 1], ['B738', 1]]);
  assert.deepEqual([found.highest.id, found.fastest.id], ['IGO7', 'ZZZ1']);
  assert.deepEqual(summaryOf([]), { airlines: [], types: [], highest: null, fastest: null });
});

test('the wind picks the runways that point into it', async () => {
  const delhi = [['11R', '29L', 14_534, 103], ['10', '28', 12_510, 104], ['09', '27', 9239, 91]];
  assert.equal(runwaysText(delhi.slice(1)), 'Runways 10/28 (12,510 ft), 09/27 (9,240 ft)');
  assert.match(runwaysText([...delhi, ...delhi]), /^Runways .* and 2 more$/);
  assert.equal(runwaysText([['01', '19', 0, 10]]), 'Runway 01/19');
  assert.deepEqual(intoWind(delhi, { windFrom: 280, windSpeed: 12 }), ['29L', '28', '27']);
  assert.equal(runwayWindText(delhi, { windFrom: 100, windSpeed: 12 }), 'Wind favours 11R, 10, 09');
  assert.equal(runwayWindText(delhi, { windFrom: 100, windSpeed: 3 }), 'Too little steady wind to favour one');
  assert.equal(runwayWindText(delhi, { windFrom: null, windSpeed: 9 }), 'Too little steady wind to favour one');
  assert.equal(runwayWindText(delhi, null), '');
  const francisco = [['10L', '28R', 11_870, 118], ['1R', '19L', 8660, 28]]; // crossing runways
  assert.deepEqual(intoWind(francisco, { windFrom: 290, windSpeed: 15 }), ['28R']);

  const all = JSON.parse(await readFile(new URL('../public/runways.json', import.meta.url)));
  assert.ok(Object.keys(all).length > 3000);
  assert.ok(Object.values(all).flat().every(([one, other, length, heading]) => one && other && length >= 0 && heading >= 0 && heading < 360));
});

test('planes show which runways are in use, even where two lie side by side', async () => {
  const runways = JSON.parse(await readFile(new URL('../public/runways.json', import.meta.url), 'utf8')).EGLL;
  const heathrow = { lat: 51.4706, lon: -0.4619, elevation: 83 };
  const plane = (more) => ({ time: 1000, onGround: false, track: 270, climb: -3.5, altitude: 300, ...more });
  const paths = [
    [plane({ lat: 51.4652, lon: -0.32 })], // in line with the southern runway, coming down
    [plane({ lat: 51.4652, lon: -0.28 }), plane({ lat: 51.4651, lon: -0.38, altitude: 150, time: 1020 })], // counts once
    [plane({ lat: 51.4776, lon: -0.5, climb: 9 })], // leaving the northern one
    [plane({ lat: 51.4776, lon: -0.32, altitude: 3000, climb: 0 })], // passing high above
    [plane({ lat: 51.4652, lon: -0.32, track: 200 })], // crossing
    [plane({ lat: 51.4776, lon: -0.6, track: 90, time: -2000 })], // long ago, the other way round
  ];
  const use = runwayUse(heathrow, runways, paths, 1030);
  assert.deepEqual(use, { landing: ['27L'], takeoff: ['27R'], planes: 3 });
  assert.equal(runwayUseText(use), 'In use: 27L for landing; 27R for take-off (3 planes seen)');
  assert.equal(runwayUseText({ landing: ['09'], takeoff: ['09'], planes: 1 }), 'In use: 09 for landing and take-off (1 plane seen)');
  assert.equal(runwayUseText(runwayUse(heathrow, runways.map((r) => r.slice(0, 4)), paths, 1030)), '');
  const [coming, leaving] = [plane({ lat: 51.4652, lon: -0.38, altitude: 150, time: 500 }), plane({ lat: 51.4648, lon: -0.5, climb: 9, time: 560 })];
  assert.deepEqual(runwayUse(heathrow, runways, [[coming, leaving]], 1030), { landing: ['27L'], takeoff: [], planes: 1 }); // broke off its landing
  assert.deepEqual(runwayUse(heathrow, runways, [[coming, plane({ onGround: true, time: 530 }), leaving]], 1030), { landing: ['27L'], takeoff: ['27L'], planes: 1 });
});

test('a path is drawn in pieces by height, and stretches nobody saw are marked', () => {
  const at = (time, lon, altitude, onGround = false) => ({ time, lat: 0, lon, altitude, onGround });
  const parts = pathParts([
    at(0, 0, null, true), at(60, 0.1, 500), at(120, 0.2, 1000), at(180, 0.3, 4000),
    at(4000, 5, 11_000), // over an hour later
    at(8000, 5.01, 11_000), // hardly moved since
  ]);
  assert.deepEqual(parts.map((p) => p.kind), ['low', 'mid', 'unseen', 'high']);
  assert.deepEqual(parts[0].coordinates, [[0, 0], [0.1, 0], [0.2, 0]]);
  assert.deepEqual(parts[1].coordinates[0], [0.2, 0]); // no gap between the pieces
  assert.equal(parts[2].coordinates.length, 25);
  assert.deepEqual(pathParts([at(0, 0, 0)]), []);
});

test("a plane's day is split into flights", () => {
  const row = (after, height, { flight, flags = 0, lon = 0 } = {}) => [after, 10, lon, height, 100, 90, flags, 0, flight ? { flight } : null];
  const flights = flightsFrom([
    { timestamp: 1000, trace: [
      row(0, 'ground'), // parked all night
      row(30_000, 'ground', { flight: 'IGO1    ' }), row(30_300, 100), row(30_303, 200), row(33_000, 20_000, { flight: 'IGO1    ' }), row(36_000, 'ground'),
      row(36_002, -150, { flight: 'IGO1    ' }), row(36_004, 'ground'), // a hop while slowing down is no new flight
      row(38_000, 'ground', { flight: 'IGO2    ' }), row(38_100, 100), row(38_200, 9000, { flight: 'IGO2    ' }),
      // Lands and leaves again where nobody sees it, and its new name comes late.
      row(45_000, 5000, { lon: 1 }), row(45_060, 4000, { flight: 'IGO3    ' }), row(45_100, 100),
    ] },
    { timestamp: 46_000, trace: [row(0, 100), row(100, 100), row(3000, 200, { flags: 2 }), [3100, null, null, 0, 0, 0, 0, 0, null]] },
  ]);
  assert.deepEqual(flights.map((f) => [f.callsign, f.path[0].time, f.path.at(-1).time]), [
    ['IGO1', 31_000, 37_000], ['IGO2', 39_000, 39_200], ['IGO3', 46_000, 46_100], ['', 49_000, 49_000],
  ]);
  assert.equal(flights[0].path.length, 4); // two reports three seconds apart are one too many
  assert.deepEqual(flights[1].path[1], { time: 39_100, lat: 10, lon: 0, altitude: 30, speed: 51.4, onGround: false });
  assert.deepEqual(flightsFrom([{ timestamp: 0, trace: [row(0, 'ground')] }]), []);
});

test('an earlier flight says where and when it went', async () => {
  const airports = JSON.parse(await readFile(new URL('../public/airports.json', import.meta.url))).map(toAirport);
  const clock = (seconds) => `at ${seconds}`;
  const bengaluru = { lat: 13.2, lon: 77.7 };
  const kochi = { lat: 10.15, lon: 76.38 };
  const path = [
    { ...bengaluru, time: 1, onGround: true }, { ...bengaluru, time: 2, altitude: 1000 },
    { lat: 11.5, lon: 77, time: 3, altitude: 8000 }, { ...kochi, time: 4, altitude: 99 },
  ];
  assert.equal(tripText(path, airports, clock), 'BLR to COK, landed at 4');
  assert.equal(tripText(path.slice(2), airports, clock), 'to COK, landed at 4');
  assert.equal(tripText(path.slice(0, 3), airports, clock), 'from BLR, left at 2');
  assert.equal(tripText(path.slice(2, 3), airports, clock), 'seen at 3');
  assert.equal(tripText([{ ...kochi, time: 5, altitude: 11_000 }], airports, clock), 'seen at 5'); // high above it
});

test('the whole path comes from adsb.lol, and never at the cost of the live map', async () => {
  const asked = [];
  const answers = {
    full: { timestamp: 0, r: 'VT-IYA', t: 'AT76', desc: 'ATR-72-600', year: '2017', ownOp: 'Someone', trace: [[0, 10, 20, 1000, 100, 90, 0, 0, null], [20, 10, 21, 1000, 100, 90, 0, 0, null]] },
    recent: { timestamp: 0, trace: [[900, 10, 22, 1000, 100, 90, 0, 0, null]] },
  };
  let left = '500';
  let clock = 1_000_000;
  const near = createAdsbLol({
    now: () => clock,
    fetch: async (url) => {
      const kind = /trace\/(\w+)/.exec(url)?.[1] ?? 'live';
      asked.push(kind);
      if (kind !== 'live' && url.endsWith('aaaaaa')) return reply({}, { status: 404 });
      if (kind !== 'live' && url.endsWith('bbbbbb')) return reply({}, { status: 500 });
      if (answers[kind] === null) return reply({}, { status: 500 });
      return reply(answers[kind] ?? { now: 1_000_000, ac: [] }, { headers: { 'x-ratelimit-remaining': left } });
    },
  });
  const track = await near.getTrack('801465');
  assert.deepEqual([track.path.map((p) => p.lon), track.earlier, track.model, track.built], [[20, 21, 22], [], 'ATR-72-600', 2017]);
  assert.deepEqual([track.registration, track.type, JSON.stringify(track).includes('Someone')], ['VT-IYA', 'AT76', false]); // not whose it is
  await near.getTrack('801465');
  assert.deepEqual(asked, ['full', 'recent']); // the recent one only because the whole one ran late
  answers.recent = null; // fails for a moment, so the path is asked for again soon
  const cut = await near.getTrack('dddddd');
  assert.deepEqual([cut.partial, cut.path.length], [true, 2]);
  clock += 16_000;
  answers.recent = { timestamp: 0, trace: [[900, 10, 22, 1000, 100, 90, 0, 0, null]] };
  assert.deepEqual([(await near.getTrack('dddddd')).path.length, (await near.getTrack('801465')).partial], [3, false]);
  assert.deepEqual(await near.getTrack('aaaaaa'), { path: [], earlier: [] });
  await assert.rejects(near.getTrack('bbbbbb'), { status: 502 });
  left = '99';
  await near.getAircraft(swiss); // still answers after that failure
  await assert.rejects(near.getTrack('cccccc'), { status: 429 });
  const wide = { getTrack: async () => ({ path: ['OpenSky'] }) };
  assert.deepEqual(await createSource({ near, wide }).getTrack('cccccc'), { path: ['OpenSky'] });
});

test('the wind at a plane is worked out between two heights', () => {
  assert.equal(Math.round(pressureAt(0)), 1013);
  assert.equal(Math.round(pressureAt(11_887)), 197); // 39,000 ft
  const at = (metres) => (({ low, high }) => [low, high])(levelsAround(metres));
  assert.deepEqual([at(-50), at(10_668), at(40_000)], [[1000, 975], [250, 200], [50, 30]]);

  const calm = { speed: 0, from: 0, temperature: -40 };
  const west = { speed: 40, from: 270, temperature: -50 };
  const report = { lat: 50, lon: 0, askedAt: Date.now(), low: 250, high: 200, below: calm, above: west };
  const high = { lat: 50, lon: 0, altitude: 11_784, track: 90 };
  assert.equal(Math.round(airAt(report, high).along), 40);
  assert.equal(airText(airAt(report, high)), 'Tailwind of 78 kt (wind 78 kt from W), -50 °C outside');
  assert.equal(airText(airAt(report, { ...high, track: 270 })), 'Headwind of 78 kt (wind 78 kt from W), -50 °C outside');
  assert.equal(airText(airAt(report, { ...high, track: 0 })), 'Wind 78 kt from W, across the flight, -50 °C outside');
  assert.equal(airText(airAt(report, { ...high, altitude: 10_365 })), 'Hardly any wind, -40 °C outside');

  // North-west and north-east winds meet as a north wind, not a south one.
  const turning = { ...report, below: { ...west, from: 315 }, above: { ...west, from: 45 } };
  const { from } = airAt(turning, { altitude: 11_050, track: null });
  assert.ok(from > 330 || from < 30, `from ${from}`);

  // Where the plane measures the wind itself, that is used instead.
  assert.equal(measuredAir({ track: 90 }), null);
  assert.equal(airText(measuredAir({ track: 90, instruments: { wind: [40, 270], outside: -51 } })), 'Tailwind of 78 kt (wind 78 kt from W), -51 °C outside');
  assert.equal(airText(measuredAir({ track: 90, instruments: { wind: [40, 60] } })), 'Headwind of 67 kt (wind 78 kt from NE)');

  assert.equal(needsAir(report, high), false);
  assert.equal(needsAir(report, { ...high, lat: 52 }), true); // 120 nautical miles on
  assert.equal(needsAir(report, { ...high, altitude: 9000 }), true);
});

test('emergencies come before saved flights in the alerts', () => {
  const planes = [
    { callsign: 'SWR1', squawk: '1000' },
    { callsign: 'SWR2', squawk: '1000', onGround: true },
    { callsign: 'SWR3', squawk: '7700' },
    { callsign: '', squawk: null },
  ];
  const texts = (saved) => alertsFor(planes, new Set(saved)).map(({ plane, text }) => `${plane.callsign}: ${text}`);
  assert.deepEqual(texts([]), ['SWR3: Emergency code (7700)']);
  assert.deepEqual(texts(['SWR1', 'SWR2', 'SWR3']), ['SWR3: Emergency code (7700)', 'SWR1: Saved, flying now', 'SWR2: Saved, on the ground']);
});

test('alerts wait for airlines, types and registrations', () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.deepEqual(readWatched(storage), []);
  assert.deepEqual(watch(storage, ' emirates , A380,, x, Emirates'), ['emirates', 'A380']);
  assert.deepEqual(watch(storage, 'EMIRATES'), ['emirates', 'A380']);
  assert.deepEqual(watch(storage, 'vt-ala'), ['vt-ala', 'emirates', 'A380']);
  assert.deepEqual(['emirates', 'UAE', 'air india', 'a380', 'boeing 777', 'B77W', 'vt-ala', 'constructor'].map(watchName), ['Emirates', 'Emirates', 'Air India', 'Airbus A380', 'Boeing 777', 'Boeing 777-300ER', 'vt-ala', 'constructor']);
  const planes = [
    { callsign: 'UAE1', type: 'A388', at: 9 }, { callsign: 'UAE2', type: 'B77W', at: 5 }, { callsign: 'UAE3', type: 'A388', onGround: true, at: 1 },
    { callsign: 'QFA1', type: 'A388', at: 2 }, { callsign: 'AIC1', type: 'A20N', registration: 'VT-ALA', at: 3 },
  ];
  const found = watchedPlanes(readWatched(storage), planes, (plane) => plane.at);
  assert.deepEqual(found.map((w) => [w.name, w.planes.map((p) => p.callsign)]), [
    ['vt-ala', ['AIC1']], ['Emirates', ['UAE2', 'UAE1']], ['Airbus A380', ['QFA1', 'UAE1']],
  ]);
  assert.deepEqual(unwatch(storage, 'EMIRATES'), ['vt-ala', 'A380']);
  assert.equal(watch(storage, Array.from({ length: 30 }, (_, i) => `N${i}00`).join()).length, 20);
  for (const junk of ['nonsense', '{}', '[null, 5, "x"]']) {
    storage.setItem('watched', junk);
    assert.deepEqual(readWatched(storage), []);
  }
  assert.deepEqual(watch(null, 'A380'), []); // storage is blocked
});

test('a plane that is just taking off gets sensible numbers', () => {
  assert.equal(altitudeText({ altitude: -60 }), '0 ft');
  assert.equal(minutesLeft(3000, 58), null); // 113 knots on the runway, a long way to go
  assert.equal(minutesLeft(3, 77), 2); // 150 knots, about to land
  assert.equal(minutesLeft(20, 77), 10);
  assert.equal(minutesLeft(200, 231.5), 40); // 27 at this speed, and the time for slowing down and turning in
  assert.equal(minutesLeft(3000, 257.2), 387);
  assert.equal(minutesLeft(20, null), null);
});

test('flights and airports can be saved, removed and linked to', () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const [flight, airport] = [{ kind: 'flight', code: 'IGO6174' }, { kind: 'airport', code: 'VOMM' }];
  assert.deepEqual(readSaved(storage), []);
  assert.equal(toggleSaved(storage, flight), true);
  assert.equal(toggleSaved(storage, airport), true);
  assert.deepEqual(readSaved(storage), [airport, flight]);
  assert.equal(toggleSaved(storage, flight), false);
  assert.deepEqual([isSaved(storage, flight), isSaved(storage, airport)], [false, true]);
  for (const junk of ['nonsense', '{}', '[null, {"kind":"toString","code":"X"}]']) {
    storage.setItem('saved', junk);
    assert.deepEqual(readSaved(storage), []);
  }
  assert.deepEqual([readSaved(null), toggleSaved(null, flight)], [[], false]); // storage is blocked
  assert.equal(linkTo(flight), '#flight=6E6174');
  assert.equal(linkTo({ kind: 'flight', code: 'BAW4MJ' }), '#flight=BAW4MJ');
  assert.ok(['#flight=6E6174', '#flight=IGO6174'].map(itemFrom).every(({ code }) => sameFlight(code, flight.code))); // old links still work
  assert.deepEqual(itemFrom('#airport=vomm'), airport);
  assert.deepEqual(['', '#flight=', '#flight=<b>', '#constructor=ABCD', '#airport=MAA'].map(itemFrom), [null, null, null, null, null]);
});

test('what was opened lately comes newest first, once each, and without what is saved', () => {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const flight = (code) => ({ kind: 'flight', code });
  const codes = () => readRecent(storage).map(({ code }) => code);
  assert.deepEqual(codes(), []);
  for (const code of ['AAL1', 'BAW2', 'AAL1', 'DLH3', 'EZY4', 'SWR5']) addRecent(storage, flight(code));
  assert.deepEqual(codes(), ['SWR5', 'EZY4', 'DLH3', 'AAL1']);
  toggleSaved(storage, flight('EZY4'));
  assert.deepEqual(codes(), ['SWR5', 'DLH3', 'AAL1', 'BAW2']);
  for (let i = 0; i < 30; i++) addRecent(storage, flight(`UAE${i}`));
  assert.equal(JSON.parse(kept.get('recent')).length, 12);
  storage.setItem('recent', '[{"kind":"flight","code":"<b>"}]');
  assert.deepEqual(codes(), []);
  addRecent(storage, flight('AAL1'));
  forgetRecent(storage);
  assert.deepEqual([codes(), readSaved(storage)], [[], [flight('EZY4')]]);
  for (const blocked of [null, { getItem: () => null, setItem: () => { throw new Error('full'); }, removeItem: () => {} }]) {
    addRecent(blocked, flight('AAL1'));
    forgetRecent(blocked);
    assert.deepEqual(readRecent(blocked), []);
  }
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
  const { headers } = await fetch(`http://127.0.0.1:${app.address().port}/`);
  for (const [name, value] of Object.entries(HEADERS)) assert.equal(headers.get(name), value);
  const manifest = await (await fetch(`http://127.0.0.1:${app.address().port}/app.webmanifest`)).json();
  for (const { src, type } of manifest.icons) {
    const icon = await fetch(`http://127.0.0.1:${app.address().port}${src}`);
    assert.deepEqual([icon.status, icon.headers.get('content-type')], [200, type]);
  }
  assert.equal(await status('/..%2fpackage.json'), 404);
  assert.equal(await status('/%zz'), 400);
  assert.equal(await status('/api/aircraft?south=x'), 400);
  assert.equal(await status('/api/track?id=../../x'), 400);
  assert.equal(await status('/api/track?id=4bc8d4'), 200);
  assert.equal(await status('/api/search?q=%2e%2e%2fx'), 400);
  assert.equal(await status('/api/nothing'), 404);
  const from = async (site) => (await fetch(`http://127.0.0.1:${app.address().port}/api/track?id=4bc8d4`, { headers: { 'Sec-Fetch-Site': site } })).status;
  assert.deepEqual([await from('same-origin'), await from('cross-site')], [200, 403]);
});

test('one visitor can only cause so many downloads, and what is at hand costs nothing', () => {
  let ms = 0;
  const limits = createLimits({ now: () => ms, burst: 3, refill: 10 });
  const ask = (visitor, downloads) => {
    const wait = limits.start(visitor);
    if (!wait) limits.finish(visitor, downloads);
    return wait;
  };
  for (let i = 0; i < 20; i++) assert.equal(ask('a', 0), 0);
  assert.equal(limits.size(), 0, 'nobody is remembered for nothing');
  assert.deepEqual([ask('a', 1), ask('a', 2), ask('a', 1)], [0, 0, 10]);
  assert.equal(ask('b', 1), 0, 'others carry on');
  ms += 10_000;
  assert.deepEqual([ask('a', 1), ask('a', 1)], [0, 10]);
  // All at the same moment, before any of them is done.
  assert.deepEqual([1, 2, 3, 4].map(() => limits.start('c')), [0, 0, 0, 10]);
  // One answer can take more than is left. That is paid back first.
  assert.deepEqual([ask('d', 5), ask('d', 0)], [0, 30]);
  ms += 60_000;
  assert.equal(ask('d', 0), 0);
});

test('visitors are told apart by their home, and other websites are turned away', () => {
  assert.equal(visitorOf('203.0.113.7'), '203.0.113.7');
  assert.equal(visitorOf('2001:DB8:0:1:aaaa::1'), visitorOf('2001:db8::1:2:3:4:5'));
  assert.equal(visitorOf('2001:db8::1'), '2001:db8:0:0');
  assert.notEqual(visitorOf('2001:db8:0:1::1'), visitorOf('2001:db8:0:2::1'));
  assert.equal(visitorOf(null), 'unknown');
  assert.deepEqual([undefined, null, 'none', 'same-origin', 'same-site', 'cross-site'].map(isOwn), [true, true, true, true, false, false]);
});

test('browsers may only run the files of the app, and only ask servers it needs', async () => {
  const folder = new URL('../public/', import.meta.url);
  const page = await readFile(new URL('index.html', folder), 'utf8');
  assert.ok(!/<script(?![^>]*\bsrc="\/)|\son\w+="|\sstyle="|<style/.test(page), 'nothing inside the page needs an exception');
  const rules = HEADERS['Content-Security-Policy'];
  assert.ok(!/unsafe|\*(?!\.plnspttrs)|http:/.test(rules));
  // A server that is missing from the list would only show as a broken layer. Links may lead anywhere.
  const names = (await readdir(folder)).filter((name) => name.endsWith('.js'));
  const code = (await Promise.all(names.map((name) => readFile(new URL(name, folder), 'utf8')))).join('\n');
  const asked = new Set([...code.matchAll(/(?<!href="|link: ')(?:https|charts):\/\/((?:[a-z0-9-]+\.)+[a-z]+)/g)].map(([, host]) => host));
  for (const host of asked) if (host !== 'example.com') assert.ok(rules.includes(`https://${host}`), host);
  assert.ok(asked.size > 8);
  assert.ok(headersFile().startsWith('/*\n  Content-Security-Policy: '));
  assert.ok(headersFile().split('\n').every((line) => line.length < 2000), 'Cloudflare skips longer lines');
});

test('the information page names every service that browsers ask, and every link in it leads somewhere', async () => {
  const folder = new URL('../public/', import.meta.url);
  const [page, app, licences] = await Promise.all(['about.html', 'index.html', 'licences.txt'].map((name) => readFile(new URL(name, folder), 'utf8')));
  assert.ok(!/<script(?![^>]*\bsrc="\/)|\son\w+="|\sstyle="|<style/.test(page));
  const hosts = [...HEADERS['Content-Security-Policy'].matchAll(/https:\/\/([a-z0-9.-]+)/g)].map(([, host]) => host);
  assert.ok(hosts.length > 8);
  for (const host of hosts.filter((name) => name !== 'plnspttrs.net')) {
    const name = host.split('.').at(-2).replace('amazonaws', 'amazon').replace('plnspttrs', 'planespotters');
    assert.ok(page.toLowerCase().includes(name), host);
  }
  const files = await readdir(folder);
  for (const [, file] of page.matchAll(/(?:href|src)="\/([^"#]*)/g)) assert.ok(!file || files.includes(file), file);
  assert.ok(app.includes('href="/about.html"') && page.includes('id="care"'), 'the app links to it');
  // The licences have to come with the letters and the map, as they are in the versions in use.
  for (const from of ['@fontsource/b612/LICENSE', 'maplibre-gl/LICENSE.txt']) {
    assert.ok(licences.includes((await readFile(new URL(`../node_modules/${from}`, import.meta.url), 'utf8')).trim()), from);
  }
});

test('a shared link shows a picture that is there, at the address the app is published to', async () => {
  const [page, settings, picture] = await Promise.all(['public/index.html', 'wrangler.jsonc', 'public/preview.png'].map((name) => readFile(new URL(`../${name}`, import.meta.url))));
  const shown = Object.fromEntries([...page.toString().matchAll(/property="og:([a-z:]+)" content="([^"]*)"/g)].map(([, name, value]) => [name, value]));
  const { name } = JSON.parse(settings);
  assert.ok(shown.url.startsWith(`https://${name}.`) && shown.image === `${shown.url}preview.png`);
  assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [Number(shown['image:width']), Number(shown['image:height'])]);
});

test('inside another website, the page is always the small map', async () => {
  const code = await readFile(new URL('../public/look.js', import.meta.url), 'utf8');
  const lookOf = (search, { framed = false, saved = null, night = false } = {}) => {
    const dataset = {};
    const top = framed ? Object.defineProperty({}, 'document', { get() { throw new Error('Not allowed'); } }) : { document: {} };
    runInNewContext(code, {
      top, URLSearchParams, location: { search }, document: { documentElement: { dataset } },
      localStorage: { getItem: () => saved }, matchMedia: () => ({ matches: night }),
    });
    return dataset;
  };
  assert.deepEqual(lookOf(''), { theme: 'light' });
  assert.deepEqual([lookOf('', { saved: 'dark' }), lookOf('', { saved: 'auto', night: true })], [{ theme: 'dark' }, { theme: 'dark' }]);
  assert.deepEqual(lookOf('', { framed: true, saved: 'dark' }), { embed: '', theme: 'light' });
  assert.deepEqual(lookOf('?embed&theme=dark', { framed: true }), { embed: '', theme: 'dark' });
  assert.deepEqual(lookOf('?embed'), { embed: '', theme: 'light' });
});

test('the key never follows adsb.lol to another address', async (t) => {
  const seen = [];
  const start = async (answer) => {
    const server = http.createServer(answer);
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    t.after(() => server.close());
    return `http://127.0.0.1:${server.address().port}`;
  };
  const other = await start((req, res) => {
    seen.push(req.headers['x-api-key']);
    res.end('{"ac":[]}');
  });
  const moved = await start((req, res) => res.writeHead(302, { Location: other + req.url }).end());
  const near = createAdsbLol({ apiKey: 'test-key', fetch: (url, options) => fetch(url.replace('https://api.adsb.lol', moved), options) });
  await assert.rejects(near.getAircraft(swiss), { status: 502 });
  assert.deepEqual(seen, []);
});

test('the local copy only answers to its own name', async (t) => {
  const app = createApp({ getDelays: async () => ({ delays: {} }) });
  await new Promise((done) => app.listen(0, '127.0.0.1', done));
  t.after(() => app.close());
  const { port } = app.address();
  const as = (host) => new Promise((done, fail) => {
    http.get({ host: '127.0.0.1', port, path: '/api/delays', headers: { Host: host } }, (res) => done(res.resume().statusCode)).on('error', fail);
  });
  for (const host of ['localhost', `localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]) assert.equal(await as(host), 200, host);
  for (const host of ['radar.example', `localhost.radar.example:${port}`, '127.0.0.1.radar.example']) assert.equal(await as(host), 403, host);
});

test('photos only come from Planespotters, and only lead there', async (t) => {
  const real = globalThis.fetch;
  t.after(() => (globalThis.fetch = real));
  let id = 0;
  const photo = (src, link) => {
    globalThis.fetch = async () => reply({ photos: [{ thumbnail_large: { src }, link, photographer: 'Ann' }] });
    return findPhoto((0xabc000 + id++).toString(16)); // answers are kept, so each needs a plane of its own
  };
  const [src, link] = ['https://t.plnspttrs.net/1/2_280.jpg', 'https://www.planespotters.net/photo/2'];
  assert.deepEqual(await photo(src, link), { src, link, photographer: 'Ann' });
  for (const bad of ['http://www.planespotters.net/photo/2', 'https://planespotters.net.example/2', 'https://example.com/planespotters.net/', 'https://x@example.com/', 'javascript:alert(1)', undefined]) {
    assert.equal(await photo(src, bad), null, String(bad));
  }
  assert.equal(await photo('https://plnspttrs.net.example/a.jpg', link), null);
});

test('control areas say who guides planes at a place', async () => {
  const areas = JSON.parse(await readFile(new URL('../public/areas.json', import.meta.url), 'utf8')).map(toArea);
  const at = (lat, lon) => areaAt(areas, { lat, lon })?.name;
  assert.deepEqual(
    [[13, 80.2], [51.5, 0], [48.9, 2.4], [49.9, -97.2], [40.6, -73.8], [32.3, -64.7], [53, -25], [53, -45], [-33.9, 151.2], [45.7, 16]].map((place) => at(...place)),
    ['Chennai', 'London', 'Paris', 'Winnipeg', 'New York', 'New York Oceanic', 'Shanwick Oceanic', 'Gander Oceanic', 'Melbourne', 'Zagreb'],
  );
  assert.ok(areas.every(({ id, name, label, rings }) => id && name && label.every(Number.isFinite) && rings.length));
  const holed = toArea(['X', 'Holed', 0, 0, [[0, 0, 10, 0, 10, 10, 0, 10], [4, 4, 6, 4, 6, 6, 4, 6]]]);
  assert.deepEqual([[1, 1], [5, 5], [11, 1]].map(([lon, lat]) => isInside(holed, lon, lat)), [true, false, false]);
});

test('radio beacons say what they are and where to tune', async () => {
  const beacons = JSON.parse(await readFile(new URL('../public/beacons.json', import.meta.url), 'utf8')).map(toBeacon);
  assert.ok(beacons.length > 10_000 && beacons.every(({ code, khz, lat, lon }) => code && khz > 0 && Math.abs(lat) <= 90 && Math.abs(lon) <= 180));
  const london = beacons.find(({ code, name }) => code === 'LON' && name === 'London');
  assert.deepEqual([beaconIcon(london), beaconText(london)], ['vor', 'Direction and distance beacon (VOR-DME), 113.60 MHz']);
  assert.deepEqual([beaconIcon({ type: 'NDB' }), beaconText({ type: 'NDB', khz: 373 })], ['ndb', 'Simple radio beacon (NDB), 373 kHz']);
});

test('ocean tracks are read out of the messages for pilots', async () => {
  const message = (condition_message, start_datetime = '2026-12-25T01:00:00Z', end_datetime = '2026-12-25T08:00:00Z') => ({ condition_message, start_datetime, end_datetime });
  const east = message('NAT-1/3 TRACKS FLS 340/400 INCLUSIVE\r\nDEC 25/0100Z TO DEC 25/0800Z\r\nPART ONE OF THREE PARTS-\r\nR NEEKO 54/50 55/40 RESNO NETKI\r\nEAST LVLS 340 360 400\r\nWEST LVLS NIL\r\nEUR RTS EAST NIL\r\nNAR N701A N693A-\r\nU BUDAR 5030/50 5130/40 TOBOR\r\nEAST LVLS 350\r\nWEST LVLS NIL\r\nEND OF PART ONE');
  const now = Date.parse('2026-12-24T19:00:00Z') / 1000;
  const [r, u, ...more] = toTracks([east, message('REMARKS:\r\n1.TMI IS 359.\r\nTRACK T')], now);
  assert.deepEqual(r, { name: 'R', from: 1798160400, until: 1798185600, points: ['NEEKO', [-50, 54], [-40, 55], 'RESNO', 'NETKI'], east: [340, 360, 400], west: [] });
  assert.deepEqual([u.name, u.points[1], u.east, more], ['U', [-50, 50.5], [350], []]);
  assert.deepEqual(toTracks([east], now + 86_400), []); // over
  assert.deepEqual(toTracks([{}, message(null)], now), []);
  assert.deepEqual([trackWay(r), trackText(r)], ['eastbound', 'From NEEKO to NETKI, between 34,000 ft and 40,000 ft']);
  const line = trackLine(r, new Map([['RESNO', [-15, 55]], ['NETKI', [-14, 55]]])); // NEEKO's place is not known
  assert.deepEqual([line[0], line.at(-1).map(Math.round)], [[-50, 54], [-14, 55]]);
  assert.ok(line.length === 37 && line.every((point) => point.every(Number.isFinite)));
});

test('delays at US airports in plain words', () => {
  const now = Date.parse('2026-12-24T19:22:00Z') / 1000;
  const day = { startTime: '2026-12-24T16:09:00Z', endTime: '2026-12-25T04:59:00Z' };
  const delays = toDelays([
    { airportId: 'JFK', groundDelay: { ...day, impactingCondition: 'wind', avgDelay: 93, maxDelay: 243 }, deicing: { eventTime: day.startTime, expTime: day.endTime } },
    { airportId: 'FLL', departureDelay: { reason: 'TM Initiatives:MIT:WX', arrivalDeparture: { min: '16 minutes', max: '1 hour and 30 minutes', trend: 'Increasing' } } },
    { airportId: 'SFO', groundStop: { startTime: day.startTime, endTime: day.endTime, impactingCondition: 'low ceilings' } },
    { airportId: 'CDW', airportClosure: { ...day, text: '' } },
    { airportId: 'LAS', airportClosure: { ...day, text: 'TO NON SKED TRANSIENT GA ACFT' } }, // still open to airlines
    { airportId: 'ORD', groundStop: { ...day, endTime: '2026-12-24T19:00:00Z' } }, // over
    { airportId: 'MSP', groundDelay: { ...day, startTime: '2026-12-24T20:00:00Z' } }, // still to come
  ], now);
  const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 16);
  assert.deepEqual(Object.fromEntries(Object.entries(delays).map(([code, list]) => [code, [delayLabel(list), ...list.map((delay) => delayText(delay, clock))]])), {
    JFK: ['About 1 h 33 min', 'Flights to here wait before take-off because of wind: 1 h 33 min on average, and up to 4 h 3 min. This goes on until 04:59.', 'Ice is being removed from planes before they leave.'],
    FLL: ['Up to 1 h 30 min', 'Flights leave 16 min to 1 h 30 min late because of weather. It is getting worse.'],
    SFO: ['Flights stopped', 'No flights may leave for here until 04:59 because of low ceilings.'],
    CDW: ['Closed', 'Closed until 04:59.'],
  });
  assert.equal(delayLabel([{ kind: 'deicing' }]), '');
  assert.deepEqual(['TM Initiatives:STOP:VOL', 'RWY:XYZ', undefined].map(reasonText), ['many flights', '', '']);
});

test('the FAA is asked once for everyone, and left alone for a minute after a failure', async () => {
  let clock = 0;
  let calls = 0;
  const answers = [new Response('<html>', { status: 200 }), Response.json([])];
  const { getTracks } = createFaa({ now: () => clock, fetch: async () => answers[calls++] });
  await assert.rejects(getTracks(), { status: 502, message: 'The FAA is not sending the ocean tracks right now.' });
  await assert.rejects(getTracks(), { retryAfter: 60 });
  clock = 61_000;
  assert.deepEqual(await Promise.all([getTracks(), getTracks()]), [{ tracks: [] }, { tracks: [] }]);
  assert.equal(calls, 2);
  assert.deepEqual((await handleApi({ getTracks }, new URL('http://x/api/tracks'))).body, { tracks: [] });
});

test('parts of the map are kept under a name and shared as links', () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const home = { name: 'Home', lat: 12.99, lon: 80.17, zoom: 8.5 };
  assert.deepEqual(savePlace(storage, { ...home, name: '  Home ' }), [home]);
  assert.deepEqual(savePlace(storage, { ...home, name: 'Alps', lat: 46.5 }).map(({ name }) => name), ['Alps', 'Home']);
  assert.deepEqual(savePlace(storage, { ...home, name: 'HOME', zoom: 5 }).map(({ name, zoom }) => [name, zoom]), [['HOME', 5], ['Alps', 8.5]]);
  assert.equal(savePlace(storage, { ...home, name: ' ' }).length, 2);
  assert.deepEqual(removePlace(storage, 'alps').map(({ name }) => name), ['HOME']);
  kept.set('places', '[{"name":"Bad","lat":"x"},null,3]');
  assert.deepEqual([readPlaces(storage), readPlaces(null), savePlace(null, home)], [[], [], []]);
  assert.equal(viewLink(home), '#map=12.9900,80.1700,8.5');
  assert.deepEqual(viewFrom('#map=-12.99,-80.17,8.5'), { lat: -12.99, lon: -80.17, zoom: 8.5 });
  assert.deepEqual(['', '#map=', '#map=1,2', '#map=99,2,3', '#map=1,2,3x', '#map=1.2.3,2,3', '#airport=VOMM'].map(viewFrom), Array(7).fill(null));
  assert.equal(
    embedCode('https://radar.test/', home, { theme: 'dark', units: 'metric' }),
    '<iframe src="https://radar.test/?embed&amp;theme=dark&amp;units=metric#map=12.9900,80.1700,8.5" title="Live flights" style="width: 100%; height: 450px; border: 0" loading="lazy"></iframe>',
  );
  assert.ok(embedCode('https://radar.test/', home, { theme: 'light', units: 'aviation' }).includes('"https://radar.test/?embed#map='));
  const airports = [{ city: 'Chennai', lat: 12.99, lon: 80.17, large: true }, { city: 'Arakkonam', lat: 13.07, lon: 79.69 }];
  assert.deepEqual([nameFor({ lat: 13, lon: 79.9 }, airports), nameFor({ lat: 13.07, lon: 79.7 }, airports), nameFor({ lat: 0, lon: -30 }, airports)], ['Chennai', 'Arakkonam', '']);
});

test('tropical storms with their way so far, forecast and reach', async () => {
  const circle = (lon, lat) => [[[lon, lat - 0.03], [lon + 0.03, lat], [lon, lat + 0.03], [lon - 0.03, lat], [lon, lat - 0.03]]];
  const shape = (Class, coordinates, more) => ({ properties: { Class, ...more }, geometry: { coordinates } });
  const event = (name, more) => ({
    properties: {
      eventtype: 'TC', eventid: 7, episodeid: 2, eventname: name, iscurrent: 'true', todate: '2026-12-31T18:00:00',
      severitydata: { severity: 120.3696, severitytext: 'Tropical Storm (maximum wind speed of 120 km/h)' }, ...more,
    },
    geometry: { type: 'Point', coordinates: [179.5, -14.9] },
  });
  const shapes = [
    shape('Point_Polygon_Point_0', circle(178, -14), { polygonlabel: '31/12 06:00 UTC' }),
    shape('Point_Polygon_Point_2', circle(-179, -16), { polygonlabel: '01/01 06:00 UTC' }), // next year, and past the date line
    shape('Point_Polygon_Point_1', circle(179.5, -14.9), { polygonlabel: '31/12 18:00 UTC' }),
    shape('Poly_Green', circle(179.5, -14.9), { featuretype: 'WindRadii', polygondate: '2026-12-31T18:00:00' }),
    shape('Poly_Cones', circle(-179.5, -15), {}),
  ];
  const at = (text) => Date.parse(text) / 1000;
  const zita = toStorm(event('ZITA-26'), shapes);
  assert.deepEqual([zita.name, zita.kind, zita.time, zita.at, zita.link], ['Zita', 'Tropical storm', at('2026-12-31T18:00Z'), [179.5, -14.9], 'https://www.gdacs.org/report.aspx?eventtype=TC&eventid=7']);
  assert.deepEqual([zita.past, zita.ahead], [[{ time: at('2026-12-31T06:00Z'), place: [178, -14] }], [{ time: at('2027-01-01T06:00Z'), place: [181, -16] }]]);
  assert.ok(zita.cone.every(([lon]) => lon > 180) && zita.windy.length > 1);
  assert.deepEqual(['IN-FA-26', 'THREE-C-26', '03-20262027-27'].map(stormName), ['In-fa', 'Three-C', 'Storm 3']);
  assert.deepEqual(stormShapes([zita]).map(({ properties: { part }, geometry: { type } }) => `${part} ${type}`), ['cone Polygon', 'windy Polygon', 'past LineString', 'ahead LineString', 'later Point', 'now Point']);
  const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(5, 16);
  assert.equal(stormText(zita, clock), 'Tropical storm, winds up to 65 kt so far. Reported at 12-31T18:00. The dashed line is its forecast until 01-01T06:00, and the shape around it shows how sure that is.');

  const asked = [];
  const { getStorms } = createStorms({ fetch: async (url) => {
    asked.push(url);
    return url.includes('getgeometry') ? new Response('', { status: 500 }) : Response.json({ features: [event('OLD-26', { iscurrent: 'false' }), event('ZITA-26')] });
  } });
  const { storms: [alone, ...others] } = await getStorms();
  assert.deepEqual([alone.name, alone.past, alone.cone, others.length, asked.length], ['Zita', [], null, 0, 2]); // still a place without its shapes
  assert.deepEqual(stormShapes([alone]).map(({ properties }) => properties.part), ['now']);
});

test('winds over the map, asking only for places not known yet', async () => {
  const view = { south: 40, west: -5, north: 52, east: 15 };
  const grid = windGrid(view, 900); // 20 degrees over 900 pixels
  assert.deepEqual([grid.length, grid[0], grid.at(-1)], [70, [40, -4], [52, 14]]);
  assert.ok(windGrid({ south: -85, west: -180, north: 85, east: 180 }, 1500).length <= 180);
  assert.ok(windGrid({ south: 10, west: 170, north: 20, east: 200 }, 900).some(([, lon]) => lon > 180)); // both sides of the date line
  const asked = [];
  let clock = 0;
  let broken = false;
  const windsAt = createWinds({ now: () => clock, fetch: async (url) => {
    const places = new URL(url).searchParams.get('longitude').split(',');
    asked.push(places);
    if (broken) return new Response('', { status: 429 });
    const answers = places.map(() => ({ hourly: { wind_speed_250hPa: [50], wind_direction_250hPa: [270] } }));
    return Response.json(answers.length > 1 ? answers : answers[0]);
  } });
  assert.deepEqual(await windsAt(250, [[10, 180], [10, 190]]), [{ lat: 10, lon: 180, speed: 50, from: 270 }, { lat: 10, lon: 190, speed: 50, from: 270 }]);
  assert.equal((await windsAt(250, [[10, 190], [10, 200]])).length, 2);
  assert.deepEqual(asked, [['-180', '-170'], ['-160']]);
  broken = true;
  clock = 3_600_000; // a new hour has new winds
  await assert.rejects(windsAt(250, [[10, 180]]));
  await assert.rejects(windsAt(250, [[10, 180]])); // without asking
  assert.equal(asked.length, 3);
  assert.deepEqual(windShapes([{ lat: 1, lon: 2, speed: 50, from: 270 }])[0].properties, { to: 90, size: 1.125, text: '97' });
});

test('the full-screen board tours the saved airports', () => {
  assert.deepEqual([tourOf('A', []), tourOf('A', ['B', 'C']), tourOf('B', ['A', 'B', 'C'])], [['A'], ['A', 'B', 'C'], ['B', 'C', 'A']]);
  assert.deepEqual([0, 59.5, 60, 185].map((s) => stopAt(s, 3)), [{ stop: 0, left: 60 }, { stop: 0, left: 1 }, { stop: 1, left: 60 }, { stop: 0, left: 55 }]);
  const chennai = { iata: 'MAA', icao: 'VOMM' };
  const route = { origin: { code: 'DEL', city: 'Delhi' }, destination: { code: 'MAA', city: 'Chennai' } };
  const dubai = { iata: 'DXB', icao: 'OMDB' };
  assert.deepEqual([otherEnd(route, chennai), otherEnd(route, dubai), otherEnd(null, chennai)], ['Delhi', '', '']);
  const [open, quiet, other] = [{ id: 'a', callsign: 'SWR1' }, { id: 'b', callsign: '' }, { id: 'c', callsign: '' }];
  assert.deepEqual(flightTour([open, quiet, other, quiet, { callsign: 'SWR1' }, { callsign: 'UAE2' }]), [open, quiet, other, { callsign: 'UAE2' }]);
  const plane = { id: 'abc123', callsign: '', registration: 'VT-ABC', type: 'A20N' };
  assert.deepEqual(boardRows([{ plane, miles: 3 }, { plane, miles: 5 }], 1), [{ plane, miles: 3, name: 'VT-ABC', type: 'Airbus A320neo' }]);
});

test('messages tell about each plane once, the most urgent first', () => {
  const plane = (id, callsign) => ({ id, callsign, registration: null });
  const seen = new Set();
  const emergency = { plane: plane('a', 'DAL1'), text: 'Emergency code (7700)', urgent: true };
  const emirates = (...planes) => [{ text: 'emirates', name: 'Emirates', planes }];
  const told = (...found) => messagesFor(...found, seen).map(({ tag, title, body, plane: { id } }) => [tag, title, body, id]);
  assert.deepEqual(told([], emirates(plane('b', 'UAE1'))), [['watch emirates', 'Emirates', 'EK1, in the air', 'b']]);
  assert.deepEqual(told([emergency], emirates(plane('b', 'UAE1'), plane('c', 'UAE2'), plane('d', 'UAE3'))), [
    ['a', 'DL1', 'Emergency code (7700)', 'a'], ['watch emirates', 'Emirates', 'EK2 and 1 more in the air', 'c'],
  ]);
  assert.deepEqual(told([emergency], emirates(plane('c', 'UAE2'))), []);
  const many = Array.from({ length: 9 }, (_, i) => ({ ...emergency, plane: plane(`e${i}`, `X${i}`) }));
  assert.equal(told(many, []).length, 4);
  const kept = new Map();
  const box = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  const wishes = [wantsMessages(box), (keepWish(box, true), wantsMessages(box)), (keepWish(box, false), wantsMessages(box)), wantsMessages(null)];
  assert.deepEqual(wishes, [false, true, false, false]);
});

test('a click on a message opens the flight in the page, or in a new one', async () => {
  const on = {};
  const done = [];
  let pages = [{ postMessage: (message) => done.push(message), focus: async () => done.push('focus') }];
  runInNewContext(await readFile(new URL('../public/sw.js', import.meta.url), 'utf8'), {
    self: { addEventListener: (type, run) => (on[type] = run), clients: { matchAll: async () => pages, openWindow: async (url) => done.push(url) } },
  });
  const click = async () => {
    let wait;
    on.notificationclick({ notification: { close: () => done.push('close'), data: { id: 'a', link: '#flight=DAL1' } }, waitUntil: (p) => (wait = p) });
    await wait;
  };
  await click();
  pages = [];
  await click();
  assert.deepEqual(done.map((item) => (item.id ? { ...item } : item)), ['close', { id: 'a', link: '#flight=DAL1' }, 'focus', 'close', '/#flight=DAL1']);
});

test('without a connection the app opens from its kept files, and live data is never kept', async () => {
  const on = {};
  const kept = new Map();
  let online = true;
  const files = { put: async (path, response) => void kept.set(path, response), match: async (path) => kept.get(path) };
  runInNewContext(await readFile(new URL('../public/sw.js', import.meta.url), 'utf8'), {
    URL, caches: { open: async () => files },
    self: { location: { origin: 'https://radar.test' }, addEventListener: (type, run) => (on[type] = run) },
    fetch: async ({ url }) => {
      if (!online) throw new Error('No connection');
      return new Response(`new ${url}`, { status: url.endsWith('gone.js') ? 404 : 200 });
    },
  });
  const ask = async (path, method = 'GET') => {
    let answer = null;
    const later = [];
    on.fetch({ request: { url: `https://radar.test${path}`, method }, respondWith: (a) => (answer = a), waitUntil: (p) => later.push(p) });
    const text = await answer?.then((r) => r.text());
    await Promise.all(later);
    return text;
  };
  kept.set('/main.js', new Response('old'));
  assert.equal(await ask('/main.js'), 'new https://radar.test/main.js'); // fresh, although an old one is kept
  await ask('/?w=1#flight=SWR1');
  await ask('/gone.js');
  assert.deepEqual([...kept.keys()], ['/main.js', '/']);
  assert.equal(await ask('/api/aircraft?south=1'), undefined); // left to the browser
  assert.equal(await ask('/main.js', 'POST'), undefined);
  online = false;
  assert.equal(await ask('/'), 'new https://radar.test/?w=1#flight=SWR1');
  await assert.rejects(ask('/new.js'));
});

// ---- adsb.lol and combining providers ----

const world = { south: -90, west: -180, north: 90, east: 180 };
const plane = {
  hex: '4d2414', flight: 'EWG3592 ', r: '9H-EWB', t: 'A320', alt_baro: 39000, gs: 487.6, track: 187.9,
  baro_rate: 64, squawk: '1000', category: 'A3', lat: 47.2, lon: 6.3, seen_pos: 2, seen: 1,
};

test('adsb.lol aircraft are converted to the shared shape', () => {
  const a = toAircraft(plane, 1000);
  assert.equal(a.callsign, 'EWG3592');
  assert.equal(altitudeText(a), '39,000 ft');
  assert.equal(speedText(a), '488 kt');
  assert.equal(categoryText(a), 'Large aircraft');
  assert.deepEqual([a.positionTime, a.lastContact, a.registration, a.type], [998, 999, '9H-EWB', 'A320']);
  assert.equal(toAircraft({ ...plane, flight: '@@@@@@@@' }, 0).callsign, '');
  const parked = toAircraft({ ...plane, alt_baro: 'ground', track: undefined, true_heading: 90, category: 'C0' }, 1000);
  assert.deepEqual([parked.onGround, parked.altitude, parked.track, parked.category], [true, null, 90, 0]);
  assert.equal(categoryText(toAircraft({ ...plane, category: 'A7' }, 0)), 'Helicopter');
  assert.equal(categoryText(toAircraft({ ...plane, category: 'B1' }, 0)), 'Glider');
  assert.equal(categoryText(toAircraft({ ...plane, category: 'C2' }, 0)), 'Service vehicle');
});

test('instrument readings are passed on where a plane sends them', () => {
  const sent = { ...plane, nav_altitude_mcp: 38_016, mach: 0.784, ias: 262, ws: 45, wd: 270, oat: -52 };
  const a = toAircraft(sent, 0);
  assert.deepEqual(a.instruments, { set: 11_587, mach: 0.78, airspeed: 134.8, wind: [23.1, 270], outside: -52 });
  assert.equal(instrumentsText(a), 'Pilots have set 38,000 ft, airspeed 262 kt, Mach 0.78');
  assert.equal(instrumentsText({ instruments: { mach: 0.2, airspeed: 80 } }), 'Airspeed 156 kt');
  assert.equal(instrumentsText(toAircraft(plane, 0)), '');
  assert.equal('instruments' in toAircraft({ ...plane, lat: 1 }, 0), false);
  assert.equal(toAircraft({ ...sent, alt_baro: 'ground' }, 0).instruments, undefined);
});

test('planes that are unsure of their position mark GPS trouble', () => {
  const sent = { hex: 'abc123', type: 'adsb_icao', lat: 41, lon: 29, alt_baro: 9000 };
  const gps = (more) => toAircraft({ ...sent, ...more }, 0).gps;
  assert.deepEqual([gps({ nac_p: 10 }), gps({ nac_p: 0 }), gps({}), gps({ nac_p: 0, type: 'mlat' })], ['good', 'bad', undefined, undefined]);
  assert.equal(gps({ type: 'mlat', gpsOkBefore: 5 }), 'bad');
  assert.deepEqual([gpsLevel(1, 3), gpsLevel(2, 30), gpsLevel(4, 12)], ['fine', 'some', 'many']);

  const map = createGpsMap();
  const plane = (id, more) => ({ id, lat: 41, lon: 29, positionTime: 1000, gps: 'good', ...more });
  map.add([plane('a'), plane('b', { gps: 'bad' }), plane('c', { onGround: true, gps: 'bad' }), plane('d', { gps: undefined })]);
  assert.deepEqual(map.cells(1000), []); // two planes are too few to tell
  map.add([plane('b', { gps: 'bad' }), plane('e', { gps: 'bad' }), plane('f', { lon: 60 })]);
  const [cell, ...others] = map.cells(1000);
  assert.deepEqual([others.length, cell.bad, cell.total, cell.level], [0, 2, 3, 'many']);
  assert.equal(gpsText(cell), '2 of the 3 planes seen here had poor GPS');
  assert.deepEqual(map.cells(5000), []); // an hour later that is old news
});

test('hexagons cover the map without gaps', () => {
  for (const place of [{ lat: 41, lon: 29 }, { lat: -33.9, lon: 151.2 }, { lat: 78, lon: -15.6 }, { lat: 0, lon: 0 }]) {
    const ring = outlineOf(hexagonAt(place));
    assert.deepEqual(ring[0], ring[6]);
    const [lons, lats] = [0, 1].map((i) => ring.map((p) => p[i]));
    assert.ok(Math.min(...lons) <= place.lon && Math.max(...lons) >= place.lon && Math.min(...lats) <= place.lat && Math.max(...lats) >= place.lat);
    for (const [lon, lat] of ring) {
      const middle = { lon: lon * 0.98 + place.lon * 0.02, lat: lat * 0.98 + place.lat * 0.02 };
      assert.equal(hexagonAt(middle).join(), hexagonAt(place).join()); // almost at a corner, and still the same one
    }
  }
});

test('planes in the sky come with where to look', () => {
  const home = { lat: 47, lon: 8, height: 400 };
  const above = lookAt(home, { lat: 47, lon: 8, altitude: 10_400 });
  assert.deepEqual([Math.round(above.up), Math.round(above.miles * 1852)], [90, 10_000]);
  const north = lookAt(home, { lat: 47 + 10 / 60, lon: 8, altitude: 400 + 18_520 }); // 10 miles off and 10 miles up
  assert.ok(Math.abs(north.up - 45) < 0.2 && (north.direction < 0.1 || north.direction > 359.9));
  assert.ok(lookAt(home, { lat: 47, lon: 11, altitude: 400 }).up < 0); // behind the curve of the earth
  assert.equal(whereText({ direction: 268, up: 34.4 }), 'W, 34° up');
  assert.equal(whereText({ direction: 268, up: 86 }), 'Straight up');
  assert.deepEqual(onDome({ direction: 90, up: 0 }).map(Math.round), [100, -0]);
  assert.deepEqual(onDome({ direction: 180, up: 45 }).map(Math.round), [0, 50]);

  const plane = (id, more) => ({ id, lat: 47, lon: 8, altitude: 10_000, ...more });
  const list = [plane('far', { lat: 47.9 }), plane('low', { lat: 47.3, altitude: 900 }), plane('parked', { onGround: true }), plane('east', { lon: 8.2 }), plane('top')];
  assert.deepEqual(planesInSky(home, list, (p) => [p.lon, p.lat]).map(({ plane: { id } }) => id), ['top', 'east']);
});

test('worldwide lists are shared, and hold only planes in the air, nearest first', async () => {
  const asked = [];
  const near = createAdsbLol({
    now: () => 1_000_000,
    fetch: async (url) => {
      asked.push(url.split('/v2')[1]);
      const squawk = url.slice(-4);
      return reply({ now: 1_000_000, ac: [{ ...plane, squawk, hex: `aaaa${squawk.slice(0, 2)}` }, { hex: 'bbbbbb' }] });
    },
  });
  const source = createSource({ near });
  const [{ aircraft }] = await Promise.all([source.getWorld('emergency'), source.getWorld('emergency')]);
  assert.deepEqual(asked, ['/sqk/7700', '/sqk/7600']);
  assert.deepEqual(aircraft.map((a) => a.squawk), ['7700', '7600']);
  const world = (list) => handleApi(source, new URL(`http://x/api/world?list=${list}`));
  assert.deepEqual([(await world('emergency')).status, (await world('A320')).status, (await world('constructor')).status], [200, 400, 400]);

  const airports = JSON.parse(await readFile(new URL('../public/airports.json', import.meta.url))).map(toAirport);
  const geneva = { ...aircraft[0], lat: 46.3, lon: 6.2 };
  const rows = worldRows('emergency', [aircraft[1], { ...geneva, onGround: true }, geneva], airports, { south: 46, north: 46.4, west: 6, east: 6.4 });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].text, 'Emergency, near Geneva');
  assert.match(rows[1].text, /^Radio failure, near /);
  assert.match(worldRows('A388', [geneva], airports, swiss)[0].text, /^39,000 ft, near /);
  assert.equal(cityNear(airports, { lat: 24.9, lon: 55.16 }), 'Dubai'); // not "Dubai(Jebel Ali)"
  assert.equal(cityNear(airports, { lat: -45, lon: -120 }), null); // the South Pacific
});

test('a circle always covers the view it was chosen for, unless it says otherwise', () => {
  for (let lat = -80; lat <= 80; lat += 7) {
    for (const size of [0.2, 0.9, 2, 4, 6]) {
      const v = { south: lat - size / 2, north: lat + size / 2, west: 8.13 - size, east: 8.13 + size };
      const circle = circleFor(v);
      assert.equal(reachNm(circle, v) <= circle.radius, !circle.partial);
      if (!circle.partial) assert.ok(covers(circle, v));
    }
  }
  assert.equal(circleFor(world).partial, true);
  assert.equal(circleFor(swiss).radius <= 250, true);
});

test('short scrolls need no loading, and long ones load before the edge shows', () => {
  const around = (lat, lon, size = 0.8) => ({ south: lat - size / 2, north: lat + size / 2, west: lon - size, east: lon + size });
  const start = around(47, 8);
  const area = circleFor(start);
  assert.equal(needsLoad(null, start, null), true);
  assert.equal(needsLoad(area, around(47, 9), start), false);
  assert.equal(needsLoad(area, around(47, 12), start), true);
  let lon = 8;
  while (!needsLoad(area, around(47, lon), start)) lon += 0.05;
  assert.equal(covers(area, around(47, lon)), true);
  // A new load always settles the matter, so the page cannot ask again and again.
  for (let lat = -75; lat <= 75; lat += 5) {
    for (let size = 0.1; size < 7; size *= 1.2) {
      const v = around(lat + 0.13, 8.37, size);
      assert.equal(needsLoad(circleFor(v), v, v), false, `${lat} ${size}`);
    }
  }
});

test('zooming in from the world switches to close-up data once', () => {
  const box = snapBbox({ south: 20, west: -40, north: 60, east: 40 });
  assert.deepEqual(box, world);
  assert.equal(needsLoad(box, { south: 0, west: 0, north: 60, east: 80 }, world), false);
  assert.equal(needsLoad(box, swiss, world), true);
  assert.equal(needsLoad(snapBbox(swiss), swiss, swiss), false); // OpenSky standing in for adsb.lol
});

test('viewers of the same place share one adsb.lol call, and polling slows as the allowance runs low', async () => {
  let calls = 0;
  let clock = 0;
  let left = 400;
  const source = createAdsbLol({
    now: () => clock,
    fetch: async () => (calls++, reply({ now: 1_000_000, ac: [plane, { hex: 'abc' }] }, { headers: { 'x-ratelimit-remaining': String(left) } })),
  });
  const shifted = { ...swiss, west: swiss.west + 0.02, east: swiss.east + 0.02 };
  const [a] = await Promise.all([source.getAircraft(swiss), source.getAircraft(shifted)]);
  assert.deepEqual([calls, a.aircraft.length, a.time, a.nextPoll], [1, 1, 1000, 20]);
  left = 30;
  clock = 20_000;
  assert.equal((await source.getAircraft(swiss)).nextPoll, 80);
  clock = 60_000;
  await source.getAircraft(swiss);
  assert.equal(calls, 2);
});

test('OpenSky takes over when adsb.lol runs out, and adsb.lol is left alone until it resets', async () => {
  let calls = 0;
  const near = createAdsbLol({ now: () => 0, fetch: async () => (calls++, reply({}, { status: 429, headers: { 'Retry-After': '900' } })) });
  const wide = { getAircraft: async () => ({ source: 'OpenSky' }) };
  const source = createSource({ near, wide });
  assert.equal((await source.getAircraft(swiss)).source, 'OpenSky');
  assert.equal((await source.getAircraft(swiss)).source, 'OpenSky');
  assert.equal(calls, 1);
  await assert.rejects(createSource({ near }).getAircraft(swiss), { status: 429, retryAfter: 900 });
});

test('asking too much at once is not taken for a used-up day', async () => {
  let clock = 0;
  const answers = [reply({ now: 0, ac: [] }, { headers: { 'x-ratelimit-remaining': '340' } }), reply({}, { status: 429, headers: { 'Retry-After': '20' } }), reply({ now: 0, ac: [plane] })];
  const near = createAdsbLol({ now: () => clock, fetch: async () => answers.shift() });
  await near.getAircraft(swiss);
  await assert.rejects(near.getWorld('A388'), { status: 429, retryAfter: 20, message: /at once/ });
  clock = 21_000;
  assert.equal((await near.getWorld('A388')).aircraft.length, 1);
});

test('on shared addresses a long wait is shortened, but a key of our own is respected', async () => {
  const limited = async () => reply({}, { status: 429, headers: { 'Retry-After': '40000' } });
  const wait = (options) => createAdsbLol({ now: () => 0, fetch: limited, ...options }).getAircraft(swiss);
  await assert.rejects(wait({}), { retryAfter: 40000 });
  await assert.rejects(wait({ sharedAddress: true }), { retryAfter: 300 });
  await assert.rejects(wait({ sharedAddress: true, apiKey: 'mine' }), { retryAfter: 40000 });
});

for (const status of [401, 403]) test(`a key refused with ${status} is dropped and the keyless allowance is used instead`, async (t) => {
  t.mock.method(console, 'warn', () => {});
  const sent = [];
  const source = createAdsbLol({
    apiKey: 'expired',
    now: () => 0,
    fetch: async (url, { headers }) => {
      sent.push(headers['x-api-key'] ?? null);
      return headers['x-api-key'] ? new Response('invalid api key', { status }) : reply({ now: 1_000_000, ac: [plane] });
    },
  });
  const london = { south: 51, west: -1, north: 52, east: 0.5 };
  const [a, b] = await Promise.all([source.getAircraft(swiss), source.getAircraft(london)]);
  assert.deepEqual([a.aircraft.length, b.aircraft.length], [1, 1]);
  assert.deepEqual(sent, ['expired', 'expired', null, null]);
  await source.findCallsigns(['EWG3592']);
  assert.equal(sent.at(-1), null);
});

test('wide views use OpenSky first, or the middle of the view without it', async () => {
  const near = { getAircraft: async () => ({ source: 'adsb.lol' }) };
  const wide = { getAircraft: async () => ({ source: 'OpenSky' }) };
  assert.equal((await createSource({ near, wide }).getAircraft(world)).source, 'OpenSky');
  assert.equal((await createSource({ near, wide }).getAircraft(swiss)).source, 'adsb.lol');
  assert.equal((await createSource({ near }).getAircraft(world)).source, 'adsb.lol');
});

test('when both providers fail, the soonest retry is reported', async () => {
  const failing = (seconds) => ({ getAircraft: async () => { throw new SourceError(429, 'used up', seconds); } });
  await assert.rejects(createSource({ near: failing(900), wide: failing(60) }).getAircraft(swiss), { retryAfter: 60 });
});

test('worldwide search tries the exact flight number or callsign, then partial matches', async () => {
  const found = { callsign: 'QFA10', id: '7c0000' };
  const near = { findCallsigns: async (list) => (list.includes('QFA10') ? [found] : []) };
  const wide = { getAircraft: async () => ({ aircraft: [found, { callsign: 'DLH1', id: '3c0000' }] }) };
  for (const query of ['QFA10', 'QF10']) assert.deepEqual(await createSource({ near }).search(query), { aircraft: [found] });
  assert.deepEqual(await createSource({ near, wide }).search('QFA'), { aircraft: [found] });
  assert.deepEqual(await createSource({ near }).search('QFA'), { aircraft: [], exactOnly: true });
});

test('a whole route fits the map, even across the date line', () => {
  assert.deepEqual(boundsOf([[8.5, 47.5], [20, 50], [19.8, 40]]), [[8.5, 40], [20, 50]]);
  assert.deepEqual(boundsOf([[170, 35], [179, 45], [-179, 46], [-122, 37]]), [[170, 35], [238, 46]]);
  assert.deepEqual(boundsOf([[-122, 37], [-179, 45], [179, 46], [114, 22]]), [[-246, 22], [-122, 46]]);
});

test('distances, great circles and route checks', () => {
  const zrh = { lat: 47.458, lon: 8.548 };
  const krk = { lat: 50.078, lon: 19.785 };
  const direct = distanceNm(zrh, krk);
  assert.ok(direct > 460 && direct < 480, String(direct));
  const path = greatCircle(zrh, krk);
  assert.ok(distanceNm({ lon: path.at(-1)[0], lat: path.at(-1)[1] }, krk) < 0.01);
  const half = routeProgress({ origin: zrh, destination: krk }, { lon: path[24][0], lat: path[24][1] });
  assert.ok(Math.abs(half.fraction - 0.5) < 0.01);
  assert.equal(routeProgress({ origin: zrh, destination: krk }, { lat: -33.9, lon: 151.2 }), null);
});

test('turbulence is looked for on the way ahead, up to the descent', () => {
  const plane = { lat: 50, lon: 0, speed: 240 };
  const near = placesAhead(plane, { lat: 50, lon: 10 }, 1000);
  assert.ok(near.length >= 4 && near.length <= 5, String(near.length));
  assert.equal(near[0].time, 1000);
  assert.ok(near.at(-1).lon < 8);
  assert.equal(placesAhead(plane, { lat: 40, lon: -74 }, 0).length, 20);
  assert.deepEqual(placesAhead(plane, { lat: 50, lon: 3 }, 0), []);
  assert.deepEqual(placesAhead({ ...plane, speed: null }, { lat: 40, lon: -74 }, 0), []);
});

test('the turbulence index grows with changes of wind by height and by place', () => {
  const calm = [[20, 0], [20, 0]];
  const sheared = [[20, 0], [40, 0]];
  const thick = 1200;
  assert.equal(indexOf([calm, calm, calm], { share: 0.5, thick }), 0);
  assert.equal(indexOf([sheared, sheared, sheared], { share: 0.5, thick }), 0); // the same everywhere
  const index = indexOf([sheared, [[30, 0], [50, 0]], sheared], { share: 0, thick });
  assert.ok(Math.abs(index - (20 / 1200) * (10 / 111_195) * 1e7) < 1e-6);
  for (const metres of [3000, 9000, 12_000]) assert.ok(Math.abs(heightAt(pressureAt(metres)) - metres) < 2);
});

test('turbulence comes from the hour a plane gets there, and is told in stretches', async () => {
  const places = [0, 1, 2, 3].map((i) => ({ lat: 50, lon: i, time: i * 3600 }));
  const speeds = { 300: [20, 20, 20, 20], 250: [20, 60, 60, 20] };
  const answer = (i) => ({ hourly: Object.fromEntries([['time', [0, 3600, 7200, 10_800]], ...[300, 250].flatMap((level) => [
    [`wind_speed_${level}hPa`, speeds[level].map((v) => v + (i % 3 === 1 ? 10 : 0))], [`wind_direction_${level}hPa`, [270, 270, 270, 270]],
  ])]) });
  let asked;
  const found = await findBumps(places, 9800, async (url) => {
    asked = url;
    return { ok: true, json: async () => Array.from({ length: 12 }, (_, i) => answer(i)) };
  });
  assert.match(asked, /wind_speed_300hPa,wind_direction_300hPa,wind_speed_250hPa/);
  assert.deepEqual(found.map(({ level }) => level), [0, 2, 2, 0]);
  const ahead = stretches(found);
  assert.deepEqual(ahead.map(({ level, from, until }) => [level, from, until]), [[0, 0, 3600], [2, 3600, 10_800]]);
  const words = (minutes) => `${minutes} min`;
  assert.equal(bumpsText(ahead, 1200, words), 'Likely bumpy in 40 min for about 120 min');
  assert.equal(bumpsText(ahead, 7200, words), 'Likely bumpy now for about 60 min');
  assert.equal(bumpsText(ahead.slice(0, 1), 0, words), 'Looks smooth for the next 60 min');
  assert.equal(bumpsText(ahead, 20_000, words), '');
  const mixed = [[1, 600, 1200], [2, 1200, 2400], [0, 2400, 4800], [1, 4800, 5400]].map(([level, from, until]) => ({ level, from, until }));
  assert.equal(bumpsText(mixed, 0, words), 'Likely bumpy in 10 min for about 30 min, maybe in 80 min for about 10 min');
});

test('a plane on the ground is told by its runway, gate or taxiway', () => {
  const line = (kind, ref, coordinates) => ({ properties: { class: kind, ref }, geometry: { type: 'LineString', coordinates } });
  const features = [
    line('runway', '09L/27R', [[-0.49, 51.4775], [-0.43, 51.4777]]),
    line('taxiway', 'A', [[-0.49, 51.4760], [-0.43, 51.4760]]),
    line('taxiway', undefined, [[-0.49, 51.4750], [-0.43, 51.4750]]),
    { properties: { class: 'gate', ref: 'A23' }, geometry: { type: 'Point', coordinates: [-0.46, 51.4735] } },
    { properties: { class: 'gate', ref: 'Bay 29' }, geometry: { type: 'Point', coordinates: [-0.45, 51.4735] } },
  ];
  assert.equal(spotText({ lat: 51.4776, lon: -0.46, speed: 60 }, features), 'On runway 09L/27R');
  assert.equal(spotText({ lat: 51.4761, lon: -0.46, speed: 8 }, features), 'On taxiway A');
  assert.equal(spotText({ lat: 51.4738, lon: -0.46, speed: 0 }, features), 'By gate A23');
  assert.equal(spotText({ lat: 51.4738, lon: -0.45, speed: 0 }, features), 'By bay 29');
  assert.equal(spotText({ lat: 51.4738, lon: -0.46, speed: 9 }, features), ''); // rolling past
  assert.equal(spotText({ lat: 51.4750, lon: -0.44, speed: 9 }, features), ''); // a taxiway without a name
  assert.ok(Math.abs(metresToLine({ lat: 0, lon: 0 }, [[-1, 0.001], [1, 0.001]]) - 111.2) < 0.1);
  assert.equal(new Set(signLayers.map(({ id }) => id)).size, 3);
});

test('charts of the US say when they cannot be seen', () => {
  const denver = { lat: 39.8, lon: -104.7 };
  assert.equal(chartHint(CHARTS.visual, { ...denver, zoom: 5 }), 'Zoom in to see it.');
  assert.equal(chartHint(CHARTS.visual, { ...denver, zoom: 9 }), 'Not for navigation.');
  assert.match(chartHint(CHARTS.high, { lat: 13, lon: 80, zoom: 9 }), /US/);
  for (const chart of Object.values(CHARTS)) assert.match(chartSource(chart).tiles[0], /^charts:\/\/tiles\.arcgis\.com\/.+\/\{z\}\/\{y\}\/\{x\}$/);
});

test('own flights are kept newest first, counted, and moved in a file', () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const airports = [
    { icao: 'VOMM', iata: 'MAA', country: 'IN', lat: 12.99, lon: 80.17 }, { icao: 'OMDB', iata: 'DXB', country: 'AE', lat: 25.25, lon: 55.36 },
    { icao: 'EGLL', iata: 'LHR', country: 'GB', lat: 51.47, lon: -0.46 },
  ];
  const first = { day: '2024-05-01', from: 'VOMM', to: 'OMDB', flight: 'EK543' };
  const second = { day: '2025-01-31', from: 'OMDB', to: 'EGLL' };
  addFlown(storage, first);
  assert.deepEqual(addFlown(storage, second, first), [second, first]); // the same flight counts once
  for (const wrong of [{ ...first, day: '2025-02-30' }, { ...first, to: 'VOMM' }, { ...first, from: '<b>' }, null]) assert.equal(addFlown(storage, wrong).length, 2);
  const legs = flownLegs(readFlown(storage), airports);
  const sum = totals(legs);
  assert.ok(sum.miles > 4300 && sum.miles < 4700, String(sum.miles));
  assert.deepEqual([sum.airports, sum.countries], [3, 3]);
  assert.match(totalsText(legs, (miles) => `${Math.round(miles)} nm`), /^2 flights, \d+ nm, about 1[01] hours in the air\. 3 airports in 3 countries\. That is 0\.2 times around the Earth\.$/);
  assert.equal(flownWays([...legs, { from: legs[0].to, to: legs[0].from }]).length, 2); // there and back is one way
  const { lines, facts } = flownTexts(legs, (miles) => `${Math.round(miles / 100) * 100} nm`);
  assert.deepEqual(lines, ['2024 to 2025', '0.2 times around the Earth']);
  assert.deepEqual(facts.filter(([name]) => name !== 'In the air'), [['Flights', '2'], ['Distance', '4600 nm'], ['Airports', '3'], ['Countries', '3'], ['Longest', 'DXB to LHR']]);
  assert.deepEqual(flownTexts(legs.slice(0, 1), String).lines[0], '2025');
  const file = flownFile(readFlown(storage));
  assert.deepEqual(flownFrom(file, airports), { flights: [{ ...second, flight: '' }, first], skipped: 0 });
  assert.deepEqual(flownFrom('\uFEFFDate;From;To\n2024-05-01;"maa";dxb\nyesterday;MAA;DXB\n', airports), { flights: [{ ...first, flight: '' }], skipped: 1 });
  assert.equal(removeFlown(storage, first).length, 1);
  assert.equal(flightCode('ek 543'), 'EK543');
  assert.match(whichText(' Dubai', [{ iata: 'DWC' }, { iata: 'DXB', large: true }]), /^Dubai has several airports\..* DXB, DWC\.$/);
  assert.equal(whichText('Xyz', []), 'No airport found for "Xyz".');
});

test('shortcuts leave typing and the browser alone, and press things that exist', async () => {
  const typing = { closest: () => ({}) };
  const map = { closest: () => null };
  assert.equal(shortcutOf({ key: 'f', target: map }).does, 'Follow the open flight');
  assert.equal(shortcutOf({ key: 'Escape', target: map }).key, 'Esc');
  assert.equal(shortcutOf({ key: '?', shiftKey: true, target: map }).key, '?');
  for (const press of [{ key: 'f', target: typing }, { key: 'f', ctrlKey: true, target: map }, { key: 'p', metaKey: true, target: map }, { key: 'f', repeat: true, target: map }, { key: 'x', target: map }]) {
    assert.equal(shortcutOf(press), null);
  }
  assert.equal(new Set(KEYS.map(({ key }) => key)).size, KEYS.length);
  const page = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const id of KEYS.flatMap(({ press = [] }) => press)) assert.ok(page.includes(`id="${id}"`), id);
});

test('a time on the clocks of another place is the right moment, also where clocks change', () => {
  assert.equal(new Date(momentAt('Asia/Kolkata', '2026-03-12', '14:05')).toISOString(), '2026-03-12T08:35:00.000Z');
  assert.equal(new Date(momentAt('America/New_York', '2026-03-08', '01:30')).toISOString(), '2026-03-08T06:30:00.000Z'); // an hour before the change
  assert.equal(new Date(momentAt('America/New_York', '2026-03-08', '03:30')).toISOString(), '2026-03-08T07:30:00.000Z');
  const now = Date.parse('2026-03-12T20:00:00Z'); // half past one at night in India
  assert.match(whenThere('Asia/Kolkata', now + 3_600_000, now), /^0?2:30(\sAM)?$/);
  assert.match(whenThere('Asia/Kolkata', now - 2 * 3_600_000, now), / yesterday$/);
  assert.match(whenThere('Asia/Kolkata', now + 24 * 3_600_000, now), / tomorrow$/);
  assert.match(whenThere('Asia/Kolkata', now + 72 * 3_600_000, now), / on \w+day$/);
  assert.match(whenThere('Asia/Kolkata', now + 10 * 24 * 3_600_000, now), / on .*\d/); // the day of the week could be either
});

// Chennai is served from Dubai only, Dubai from everywhere, and Bengaluru from two places.
const NET = flightsIn({
  'OMDB-VOMM': '542,544,546', 'VOMM-OMDB': '543,545,547', 'OMDB-EGLL': '1,3', 'EGLL-OMDB': '2,4,4KM', 'OMDB-KJFK': '201,2LK', 'KJFK-OMDB': '202',
  'OMDB-WSSS-YMML': '404', 'YMML-WSSS-OMDB': '405', 'OMDB-LFPG': '71', 'LFPG-OMDB': '72', 'OMDB-VOBL': '564', 'VOBL-OMDB': '565', 'OMDB-FAOR': '761', 'FAOR-OMDB': '762',
  'OMDB-EDDF': '43', 'EDDF-OMDB': '44', 'OMDB-LEMD': '141', 'LEMD-OMDB': '142',
});
const PORTS = [
  ['MAA', 'VOMM', 'Chennai', 12.99, 80.1693, 'Asia/Kolkata'], ['DXB', 'OMDB', 'Dubai', 25.2528, 55.3644, 'Asia/Dubai'], ['LHR', 'EGLL', 'London', 51.4706, -0.4619, 'Europe/London'],
  ['JFK', 'KJFK', 'New York', 40.6398, -73.7789, 'America/New_York'], ['SIN', 'WSSS', 'Singapore', 1.3502, 103.994, 'Asia/Singapore'],
  ['MEL', 'YMML', 'Melbourne', -37.6733, 144.843, 'Australia/Melbourne'],
].map(([iata, icao, city, lat, lon, zone]) => ({ iata, icao, city, name: city, country: 'XX', lat, lon, elevation: 50, large: true, zone }));
const BY = new Map(PORTS.map((port) => [port.icao, port]));
const [MAA, DXB, LHR] = PORTS;
const NOW = Date.parse('2026-12-25T06:00:00Z');
const HOUR = 3_600_000;
const homeward = { name: 'EK543', airline: 'UAE', number: '543', from: MAA, to: DXB, leaves: NOW + 3 * HOUR };
/** A flight that was flown, its times in hours from now. */
const at = ({ lat, lon }, hours, onGround = true) => ({ lat, lon, time: NOW / 1000 + hours * 3600, onGround, altitude: onGround ? null : 9000 });
const trip = (callsign, from, to, start, end) => ({ callsign, path: [at(from, start), at(from, start + 0.1, false), at(to, end - 0.1, false), at(to, end)] });
/** A plane some way along from one airport to another. */
const between = (callsign, from, to, share, extra = {}) => ({
  id: 'abc123', callsign, registration: 'A6-EPA', lat: from.lat + (to.lat - from.lat) * share, lon: from.lon + (to.lon - from.lon) * share, altitude: 11_000, speed: 240, onGround: false, ...extra,
});

test('flights are read as tickets and callsigns write them', () => {
  assert.deepEqual(readFlight('ek 0544'), { airlines: ['UAE'], number: '544' });
  assert.deepEqual(readFlight('UAE544'), { airlines: ['UAE'], number: '544' });
  assert.deepEqual(readFlight('BAW4MJ'), { airlines: ['BAW'], number: '4MJ' });
  assert.deepEqual(readFlight('6E 6417'), { airlines: ['IGO'], number: '6417' });
  assert.deepEqual(readFlight('BA1432'), { airlines: ['BAW', 'SHT', 'CFE'], number: '1432' });
  assert.deepEqual(['BA143', 'AC725', 'UA5678', 'DL5678'].map((text) => readFlight(text).airlines), [['BAW', 'SHT'], ['ACA', 'ROU'], ['UAL', 'ASH', 'GJS', 'UCA', 'SKW'], ['DAL', 'EDV', 'RPA']]);
  for (const text of ['', 'EK', '544', 'XX12', 'Emirates']) assert.equal(readFlight(text), null, text);
  assert.deepEqual(['ek 0544', 'UAE544', 'XX12'].map(flightNumber), ['EK544', null, null]);
});

test('planes are called by their flight number where the callsign tells it', () => {
  const names = { UAE544: 'EK544', BAW012: 'BA12', GEC8400: 'LH8400', SHT8A: 'SHT8A', N123AB: 'N123AB', XXX12: 'XXX12', '': '' };
  for (const [callsign, name] of Object.entries(names)) assert.equal(flightName(callsign), name);
  assert.equal(flightName(undefined), undefined);
  // Small airlines fly with the flight numbers of a big one. SkyWest and Republic do so for several, which the number tells.
  assert.deepEqual(['ENY3456', 'JZA8012', 'SKW5678', 'SKW3600', 'RPA4400'].map(flightName), ['AA3456', 'AC8012', 'UA5678', 'DL3600', 'AA4400']);
  // Digits that are no flight number are not taken for one.
  for (const callsign of ['SKW1002', 'JZA725', 'CFE309', 'WZZ9999']) assert.equal(flightName(callsign), callsign);
  assert.deepEqual(['AA', 'LH', 'XX'].map(airlinesOf), [['AAL', 'ENY', 'JIA', 'PDT'], ['DLH', 'GEC'], []]);
  assert.ok(sameFlight('LH573', 'DLH573') && sameFlight('DLH573', 'DLH0573') && !sameFlight('LH573', 'LH57') && !sameFlight('', undefined));
  assert.deepEqual(callsignsOf('EK5'), ['EK5', 'UAE5', 'UAE005', 'UAE0005']);
  assert.deepEqual([callsignsOf('BAW4MJ'), callsignsOf('N123AB')], [['BAW4MJ'], ['N123AB']]);
});

test('callsigns that do not tell their flight number show it where it is known, until airlines hand out new ones', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(SEASON_END) - 1 });
  assert.equal(flightName('ETD7MF'), 'EY21');
  assert.ok(sameFlight('EY21', 'ETD7MF') && !sameFlight('EY141', 'ETD7MF'));
  for (const text of ['EY21', 'ey 021', 'ETD7MF']) assert.deepEqual(readFlight(text), { airlines: ['ETD'], number: '21' });
  assert.deepEqual(callsignsOf('EY21'), ['EY21', 'ETD7MF', 'ETD21', 'ETD021', 'ETD0021']);
  assert.ok(callsignsOf('ETD7MF').includes('ETD7MF'));
  assert.deepEqual([callsignsWith('ETD', '21'), callsignsWith('UAE', '544')], [['ETD7MF', 'ETD21'], ['UAE544']]);
  assert.deepEqual(['ETD7MF', 'UAE0544', 'BAW4MJ'].map(numberIn), ['21', '544', '4MJ']);
  // Wizz Air puts other digits in its callsigns, so these never stand for the flight number.
  const [wizz, name] = Object.entries(NUMBERS).find(([callsign]) => /^WZZ\d+$/.test(callsign));
  assert.deepEqual(readFlight(name), { airlines: ['WZZ'], number: wizz.slice(3) });
  assert.ok(callsignsOf(name).includes(wizz) && !callsignsOf(name).includes(`WZZ${name.slice(2)}`));
  // The list of flights is older, and still has EY21 on its way to Manchester.
  const flights = numbered(new Map([['21', ['OMAA', 'EGCC']], ['7MF', ['OMAA', 'CYYZ']], ['5', ['OMAA', 'LIRF']]]), 'ETD');
  assert.deepEqual([...flights], [['21', ['OMAA', 'CYYZ']], ['5', ['OMAA', 'LIRF']]]);

  t.mock.timers.setTime(Date.parse(SEASON_END));
  assert.deepEqual([flightName('ETD7MF'), knownOf('ETD'), callsignsWith('ETD', '21')], ['ETD7MF', [], ['ETD21']]);
});

test('the list of known flight numbers has each flight once, with the letters of its airline', () => {
  const all = Object.entries(NUMBERS);
  assert.ok(all.length > 400);
  assert.equal(new Set(Object.values(NUMBERS)).size, all.length);
  for (const [callsign, name] of all) {
    assert.match(callsign, /^[A-Z]{3}\d[A-Z0-9]{0,4}$/);
    assert.ok(flightNumber(name) === name && airlinesOf(name.slice(0, 2)).includes(callsign.slice(0, 3)), name);
  }
  for (const [callsign, way] of Object.entries(WAYS)) assert.ok(NUMBERS[callsign] && /^[A-Z]{4}(-[A-Z]{4})+$/.test(way), callsign);
});

test('an airline flies back from its far ends, which tells the plane, but not from its home', () => {
  assert.equal(habitAt(NET, 'VOMM'), 'always');
  assert.equal(habitAt(NET, 'OMDB'), null);
  assert.equal(habitAt(NET, 'ZZZZ'), null);
  const asked = callsignsFor(NET, homeward);
  assert.equal(asked[0], 'UAE543');
  assert.deepEqual(new Set(asked), new Set(['UAE543', 'UAE542', 'UAE544', 'UAE546']));
  assert.ok(callsignsFor(NET, { airline: 'UAE', number: '201', from: DXB, to: { icao: 'KJFK' } }).includes('UAE2LK')); // the same way with letters
});

test('the plane on its way to the airport is found, with how sure that is', () => {
  const coming = between('UAE542', DXB, MAA, 0.5);
  const found = findPlane([coming, between('UAE1', DXB, LHR, 0.5, { id: 'fff' })], NET, homeward, BY, NOW);
  assert.equal(found.plane, coming);
  assert.deepEqual([found.how, found.sure, found.leg.from, found.leg.to], ['inbound', 'very', DXB, MAA]);
  // Of two that come the same way, the number next to the flight's own decides, and after that the time.
  const later = between('UAE546', DXB, MAA, 0.1, { id: 'def456' });
  assert.equal(findPlane([later, coming], NET, homeward, BY, NOW).plane, coming);
  assert.equal(findPlane([later, coming], NET, { ...homeward, number: '547', leaves: NOW + 5 * HOUR }, BY, NOW).plane, later);
  // Without a time it is less sure, and one that lands long before may do other flights.
  assert.equal(findPlane([coming], NET, { ...homeward, leaves: null }, BY, NOW).sure, 'likely');
  assert.equal(findPlane([coming], NET, { ...homeward, leaves: NOW + 12 * HOUR }, BY, NOW).sure, 'likely');
  assert.equal(findPlane([coming], NET, { ...homeward, leaves: NOW + 40 * HOUR }, BY, NOW).plane, null);
  // At home, any plane could be the one.
  const home = findPlane([between('UAE202', PORTS[3], DXB, 0.9)], NET, { ...homeward, number: '1', from: DXB, to: LHR }, BY, NOW);
  assert.equal(home.plane, null);
  assert.equal(home.others.length, 1);
});

test('numbers that belong together keep the plane of the next flight from being taken for this one', () => {
  assert.equal(returnOf(NET, '544', 'OMDB', 'VOMM'), '545');
  assert.equal(returnOf(NET, '545', 'VOMM', 'OMDB'), '544');
  assert.equal(returnOf(flightsIn({ 'EGLL-VABB': '139,199', 'VABB-EGLL': '138,198' }), '139', 'EGLL', 'VABB'), '138');
  assert.equal(returnOf(flightsIn({ 'EGLL-VABB': '1,3', 'VABB-EGLL': '2' }), '2', 'VABB', 'EGLL'), null); // could be either
  assert.equal(returnOf(flightsIn({ 'EGLL-VABB': '1', 'VABB-EGLL': '20' }), '1', 'EGLL', 'VABB'), null);
  assert.equal(returnOf(NET, '4KM', 'EGLL', 'OMDB'), null);
  // One airline, two habits: each row of numbers has its own.
  const both = flightsIn({ 'WSSS-VHHH': '866,870,874,890,892,894,896,898', 'VHHH-WSSS': '865,871,873,891,893,895,897,899' });
  assert.deepEqual(['894', '866'].map((number) => returnOf(both, number, 'WSSS', 'VHHH')), ['895', '865']);
  assert.equal(returnOf(both, '895', 'VHHH', 'WSSS'), '894');
  // The plane for EK545 is parked and silent. The next one lands after it leaves, and goes back as EK547.
  const next = between('UAE546', DXB, MAA, 0.6);
  const flight = { ...homeward, number: '545', leaves: NOW + HOUR };
  assert.equal(findPlane([next], NET, flight, BY, NOW).plane, null);
  assert.equal(usualBringer(NET, flight).number, '544');
  // An earlier one is for an earlier flight, although it is there long before.
  assert.equal(findPlane([between('UAE544', DXB, MAA, 0.8)], NET, { ...homeward, number: '547', leaves: NOW + 5 * HOUR }, BY, NOW).plane, null);
  // The right one still counts when it is late, as the flight has to wait for it.
  assert.equal(findPlane([between('UAE544', DXB, MAA, 0.6)], NET, flight, BY, NOW).sure, 'very');
  // A callsign with letters may hide the right number, so it is less sure, and only if it comes in time.
  const lettered = flightsIn({ 'OMDB-VOMM': '542,544,7QK', 'VOMM-OMDB': '543,545', 'OMDB-EGLL': '1', 'OMDB-KJFK': '201', 'OMDB-LFPG': '71', 'OMDB-VOBL': '564', 'OMDB-FAOR': '761' });
  assert.equal(findPlane([between('UAE7QK', DXB, MAA, 0.8)], lettered, { ...homeward, number: '545' }, BY, NOW).sure, 'likely');
  assert.equal(findPlane([between('UAE7QK', DXB, MAA, 0.2)], lettered, flight, BY, NOW).plane, null);
});

test('a plane that sends the flight\'s own number is the one, unless it is the flight of another day', () => {
  const own = between('UAE543', MAA, DXB, 0.02, { onGround: true, speed: 0 });
  const soon = { ...homeward, leaves: NOW + 0.5 * HOUR };
  assert.deepEqual([findPlane([own, between('UAE544', DXB, MAA, 0.9, { id: 'x' })], NET, soon, BY, NOW)].map(({ plane, how, sure }) => [plane, how, sure]), [[own, 'own', 'certain']]);
  const air = between('UAE543', MAA, DXB, 0.6);
  assert.equal(findPlane([air], NET, { ...homeward, leaves: null }, BY, NOW).how, 'own');
  const tomorrow = findPlane([air], NET, { ...homeward, leaves: NOW + 22 * HOUR }, BY, NOW);
  assert.deepEqual([tomorrow.plane, tomorrow.another], [null, true]);
  // The flight may use a callsign with letters.
  const fromHome = { airline: 'UAE', number: '201', from: DXB, to: PORTS[3], leaves: NOW - 2 * HOUR };
  assert.equal(findPlane([between('UAE2LK', DXB, PORTS[3], 0.15)], NET, fromHome, BY, NOW).how, 'renamed');
});

test('a plane seen on its way before is still the one once it is parked and silent', () => {
  const kept = { id: 'abc123', registration: 'A6-EPA', callsign: 'UAE542', from: 'OMDB', lands: NOW - 0.5 * HOUR };
  const found = findPlane([], NET, { ...homeward, leaves: NOW + HOUR }, BY, NOW, kept);
  assert.deepEqual([found.plane.id, found.how, found.sure], ['abc123', 'inbound', 'very']);
  const gone = between('UAE1', DXB, LHR, 0.5); // the same plane, now somewhere else
  assert.equal(findPlane([gone], NET, { ...homeward, leaves: NOW + HOUR }, BY, NOW, kept).plane, null);
});

test('the flights still to do lead to the airport the reader leaves from', () => {
  assert.deepEqual(flightsTo(NET, 'VOMM', 'VOMM'), []);
  assert.deepEqual(flightsTo(NET, 'OMDB', 'VOMM', { before: '543', home: 'OMDB' }).map(({ number }) => number), ['542']);
  assert.deepEqual(flightsTo(NET, 'KJFK', 'VOMM', { after: '201', before: '543', home: 'OMDB' }), [{ from: 'KJFK', to: 'OMDB', number: '202' }, { from: 'OMDB', to: 'VOMM', number: '542' }]);
  assert.deepEqual(flightsTo(NET, 'EGLL', 'VOMM').map(({ number }) => number), [null, null]); // several could be it
  assert.equal(flightsTo(NET, 'ZZZZ', 'VOMM'), null);
  assert.deepEqual(usualBringer(NET, homeward), { from: 'OMDB', number: '542' });
  assert.equal(usualBringer(NET, { number: '1', from: DXB, to: LHR }), null);
  const plane = between('UAE404', PORTS[4], PORTS[5], 0.5);
  assert.equal(legOf(plane, NET.get('404'), BY, NOW).to.icao, 'YMML'); // the second part of a flight with a stop
});

test('a plane\'s day is told from its paths: done, now, still to do, and ready when', () => {
  const track = { earlier: [trip('UAE2', LHR, DXB, -12, -5)], callsign: 'UAE542', path: trip('', DXB, MAA, -2, 0).path.slice(0, 2) };
  const live = between('UAE542', DXB, MAA, 0.5);
  const found = findPlane([live], NET, homeward, BY, NOW);
  const plan = planFor({ flight: homeward, flights: NET, live, leg: found.leg, how: 'inbound', track, airports: PORTS, now: NOW });
  assert.deepEqual(plan.done.map(({ callsign, from, to }) => [callsign, from.iata, to.iata]), [['UAE2', 'LHR', 'DXB']]);
  assert.deepEqual([plan.flying, plan.next, plan.current.to], [true, [], MAA]);
  assert.equal(plan.ready, plan.current.lands + 40 * 60_000);
  assert.match(whereIsText('A6-EPA', plan, 'EK542', NOW), /^A6-EPA is flying from Dubai to Chennai as EK542\. It lands about .+ there\.$/);
  assert.match(readyText(plan, homeward, NOW), /^At the earliest it is ready for your flight about .+ min before you leave\.$/);
  assert.match(readyText(plan, { ...homeward, leaves: NOW + HOUR }, NOW), / after you should leave\. Your flight may be late\.$/);
  assert.match(sureText(found, homeward, 'Emirates', 'always'), /^Very likely your plane\. Planes of Emirates nearly always fly back from Chennai/);

  // Parked at the airport, and silent.
  const parked = { earlier: track.earlier, ...trip('UAE542', DXB, MAA, -5, -1) };
  const there = planFor({ flight: homeward, flights: NET, live: null, leg: null, how: 'typed', track: parked, airports: PORTS, now: NOW });
  assert.equal(there.here, MAA);
  assert.match(whereIsText('A6-EPA', there, '', NOW), /^A6-EPA is on the ground at Chennai\. It landed there at /);
  assert.equal(readyText(there, homeward, NOW), 'It is there in time for your flight.');
  assert.equal(countText(there, homeward), 'No flights left before yours');
  assert.equal(countText(there, { ...homeward, leaves: NOW + 20 * HOUR }), 'At Chennai already, with time for other flights before yours');

  // Far away, with two flights to go.
  const away = between('UAE201', DXB, PORTS[3], 0.9);
  // A plane that flies away from where it should land has no landing time there.
  const back = between('UAE543', MAA, DXB, 0.3, { track: bearing(DXB, MAA) });
  const wayBack = { path: [0, 0.3, 0.6, 0.45].map((share) => between('UAE543', MAA, DXB, share)) };
  const lost = planFor({ flight: homeward, flights: NET, live: back, leg: legOf(back, NET.get('543'), BY, NOW), how: 'own', track: wayBack, airports: PORTS, now: NOW });
  assert.deepEqual([lost.current, lost.astray], [null, DXB]);
  assert.equal(whereIsText('A6-EPA', lost, 'EK543', NOW), 'A6-EPA is in the air as EK543, flying away from Dubai. It may have turned back.');
  assert.equal(countText(lost, homeward), 'No flights left before yours');
  assert.equal(readyText(lost, homeward, NOW), '');

  const far = planFor({ flight: homeward, flights: NET, live: away, leg: legOf(away, NET.get('201'), BY, NOW), how: 'typed', track: null, airports: PORTS, now: NOW });
  assert.deepEqual(far.next.map(({ number }) => number), ['202', '542']);
  assert.equal(countText(far, homeward), '3 flights to finish before yours');
  assert.equal(countText(far, { ...homeward, leaves: NOW + 72 * HOUR }), 'At least 3 flights to finish before yours');
  assert.equal(countText({ ...far, current: null }, homeward), 'Which flights come before yours is not known');
  assert.ok(far.ready > far.current.lands + (flightMinutes(PORTS[3], DXB) + flightMinutes(DXB, MAA)) * 60_000);
  assert.equal(whereIsText('A6-EPA', planFor({ flight: homeward, flights: NET, live: null, leg: null, how: 'typed', track: null, airports: PORTS, now: NOW }), '', NOW), 'A6-EPA was not seen in the past day.');
  assert.equal(flownOf(null, PORTS, false).length, 0);
});

test('an airport out of sight on an earlier flight comes from the list of flights, where the two agree', () => {
  const sea = { lat: 5, lon: 60 };
  const flown = (from, to, callsign, airline = 'UAE') => {
    const track = { callsign: 'UAE999', path: [], earlier: [trip(callsign, from, to, -9, -5)] };
    const [done] = planFor({ flight: { ...homeward, airline }, flights: NET, live: null, leg: null, how: 'typed', track, airports: PORTS, now: NOW }).done;
    return [done.from?.icao ?? null, done.to?.icao ?? null, done.unseen];
  };
  assert.deepEqual(flown(DXB, MAA, 'UAE542'), ['OMDB', 'VOMM', false]);
  assert.deepEqual(flown(sea, MAA, 'UAE542'), ['OMDB', 'VOMM', false]);
  assert.deepEqual(flown(DXB, sea, 'UAE542'), ['OMDB', 'VOMM', true]);
  assert.deepEqual(flown(sea, sea, 'UAE542'), ['OMDB', 'VOMM', true]);
  assert.deepEqual(flown(sea, LHR, 'UAE542'), [null, 'EGLL', false]); // it landed elsewhere than listed
  // Heard only for the last minutes before landing, or the first after take-off: that is one airport, not both.
  const close = (callsign, path) => flownOf({ earlier: [{ callsign, path }] }, PORTS, true, (call) => NET.get(call.slice(3))).map(({ from, to, unseen }) => [from?.icao, to?.icao, unseen])[0];
  assert.deepEqual(close('UAE542', [at(MAA, -2, false), at(MAA, -1.9)]), ['OMDB', 'VOMM', false]);
  assert.deepEqual(close('UAE543', [at(MAA, -2), at(MAA, -1.9, false)]), ['VOMM', 'OMDB', true]);
  assert.deepEqual(close('UAE543', [at(MAA, -2), at(MAA, -1.9, false), at(MAA, -1)]), ['VOMM', 'VOMM', false]); // it came back
  assert.deepEqual(flown(sea, MAA, 'UAE77777'), [null, 'VOMM', false]);
  assert.deepEqual(flown(sea, MAA, 'SIA542'), [null, 'VOMM', false]); // the same number at another airline
  assert.deepEqual(flown(sea, MAA, ''), [null, 'VOMM', false]);
});

test('a registration may be typed without its hyphen', () => {
  const first = (typed) => spellings(typed)[0];
  assert.deepEqual(['VTJRB', 'GTTNV', 'A6EPA', '9VMBR', 'BLRK', 'B18901', 'CFGDT', 'CSTUB', 'DAIMA', 'EIDEE', 'FGZNA'].map(first),
    ['VT-JRB', 'G-TTNV', 'A6-EPA', '9V-MBR', 'B-LRK', 'B-18901', 'C-FGDT', 'CS-TUB', 'D-AIMA', 'EI-DEE', 'F-GZNA']);
  assert.deepEqual([spellings('N123AB'), spellings('HL8348'), spellings('JA801A'), spellings('VT-JRB')], [['N123AB'], ['HL8348'], ['JA801A'], ['VT-JRB']]);
});

test('big planes need longer between two flights than small ones', () => {
  assert.deepEqual(['B77W', 'A359', 'A310', 'A319', 'A21N', 'B738', 'AT76', 'DH8D', null, undefined].map(turnOf), [75, 75, 75, 40, 40, 40, 20, 20, 40, 40]);
  const coming = (type) => ({ ...between('UAE542', DXB, MAA, 0.8), type });
  const ready = (type) => planFor({ flight: homeward, flights: NET, live: coming(type), leg: legOf(coming(type), NET.get('542'), BY, NOW), how: 'typed', track: null, airports: PORTS, now: NOW }).ready;
  assert.equal(ready('B77W') - ready('AT76'), 55 * 60_000);
});

test('a flight that is over is not taken for one to come', () => {
  const past = { ...homeward, leaves: NOW - 14 * HOUR };
  const track = { earlier: [trip('UAE542', DXB, MAA, -20, -16), trip('UAE543', MAA, DXB, -14, -10)], callsign: 'UAE3', path: [at(DXB, -3), at(DXB, -2.9, false)] };
  const live = between('UAE3', DXB, LHR, 0.4);
  const plan = planFor({ flight: past, flights: NET, live, leg: legOf(live, NET.get('3'), BY, NOW), how: 'typed', track, airports: PORTS, now: NOW });
  assert.deepEqual([plan.over, plan.missed, plan.done.length, plan.done.at(-1).to, plan.next, plan.ready], [true, false, 2, DXB, [], null]);
  assert.equal(countText(plan, past), 'Your flight has landed');
  assert.equal(readyText(plan, past, NOW), '');
  assert.equal(sureText({ how: 'typed', sure: 'certain', over: plan.over }, past, 'Emirates', 'always'), 'This plane flew EK543.');
  assert.match(whereIsText('A6-EPA', plan, 'EK3', NOW), /^A6-EPA is flying from Dubai to London as EK3\./); // where it is by now

  // Remembered as parked before that flight, and silent since: later signals count for more.
  const kept = { from: DXB, to: MAA, state: 'landed', start: null, lands: NOW - 16 * HOUR };
  const later = (path, flight = past) => planFor({ flight, flights: NET, live: null, leg: kept, how: 'inbound', track: { ...track, path }, airports: PORTS, now: NOW });
  const stands = later([at(DXB, -3), at(DXB, -2.9)]);
  assert.deepEqual([stands.here, stands.over, stands.moved], [DXB, true, true]);
  const air = [at(DXB, -3), { ...at(DXB, -2, false), lon: 50 }];
  assert.deepEqual([later(air).here, later(air).moved, later(air).over], [null, true, true]);
  const waiting = planFor({ flight: homeward, flights: NET, live: null, leg: { ...kept, lands: NOW - HOUR }, how: 'inbound', track: { callsign: 'UAE542', path: [at(DXB, -5), { ...at(MAA, -1.2, false), lat: 14 }] }, airports: PORTS, now: NOW });
  assert.deepEqual([waiting.here, waiting.moved], [MAA, false]); // the last minutes before landing were out of sight

  // Yesterday's flight of the same number is not the one of today.
  const today = planFor({ flight: homeward, flights: NET, live, leg: legOf(live, NET.get('3'), BY, NOW), how: 'typed', track, airports: PORTS, now: NOW });
  assert.deepEqual([today.over, today.missed, today.done.length], [false, false, 2]);

  // Another plane flew it, or nobody saw who.
  const other = planFor({ flight: past, flights: NET, live, leg: legOf(live, NET.get('3'), BY, NOW), how: 'typed', track: null, airports: PORTS, now: NOW });
  assert.deepEqual([other.over, other.missed, other.next, countText(other, past), readyText(other, past, NOW)], [false, true, [], 'EK543 should have left already', '']);
  assert.match(noneText(past, 'Emirates', usualBringer(NET, past), BY, NOW), /^EK543 should have left at .+ No plane is seen flying it now\./);
});

test('the plane of a flight may come under the number on the other side, where the times fit', () => {
  const net = flightsIn({ 'OMDB-VOMM': '542,544', 'VOMM-OMDB': '541,543', 'OMDB-EGLL': '1', 'OMDB-KJFK': '201', 'OMDB-WSSS': '404' }); // these seem to pair up as 542 and 541
  const flight = { ...homeward, leaves: NOW + 3 * HOUR };
  const plane = between('UAE542', DXB, MAA, 0.75);
  const found = findPlane([plane], net, flight, BY, NOW);
  assert.deepEqual([found.plane?.id, found.sure], ['abc123', 'likely']);
  assert.equal(findPlane([plane], net, { ...flight, leaves: NOW + 7 * HOUR }, BY, NOW).plane, null); // too long a wait for that
  assert.equal(findPlane([plane], net, { ...flight, leaves: null }, BY, NOW).plane, null);
  const usual = { ...between('UAE544', DXB, MAA, 0.7), id: 'def456' };
  assert.equal(findPlane([plane, usual], net, flight, BY, NOW).plane.id, 'def456');
});

test('when no plane can be told, the reader hears why and what to do', () => {
  const bringer = usualBringer(NET, homeward);
  const say = (flight, by) => noneText(flight, 'Emirates', by, BY, NOW);
  assert.match(say({ ...homeward, leaves: NOW + 9 * HOUR }, bringer), /most likely comes as EK542 from Dubai.+has to leave Dubai by about/);
  assert.match(say({ ...homeward, leaves: NOW + HOUR }, bringer), /out of reach of the receivers, or have landed at Chennai already/);
  assert.match(say({ ...homeward, leaves: null }, bringer), /Enter when you leave/);
  assert.match(say({ ...homeward, name: 'EK1', from: DXB, to: LHR }, null), /not known yet which plane EK1 gets.+enter it above/);
});

test('the flight asked about is kept on this device until its day is over', () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) };
  const wish = { text: 'EK543', day: '2026-12-25', time: '14:30' };
  keepMine(storage, wish);
  assert.deepEqual(readMine(storage, NOW), wish);
  assert.equal(readMine(storage, NOW + 72 * HOUR), null);
  keepMine(storage, null);
  assert.equal(readMine(storage, NOW), null);
  assert.equal(readMine(null, NOW), null);
});

test('the lists of flights by airline agree with the codes on tickets', async () => {
  const read = async (name) => JSON.parse(await readFile(new URL(`../public/flights/${name}.json`, import.meta.url), 'utf8'));
  assert.deepEqual(['EK', 'AI', '6E', 'LH', 'QF'].map((code) => airlinesOf(code)[0]), ['UAE', 'AIC', 'IGO', 'DLH', 'QFA']);
  const emirates = flightsIn(await read('UAE'));
  assert.deepEqual(emirates.get('1'), ['OMDB', 'EGLL']);
  assert.equal(habitAt(emirates, 'OMDB'), null);
  assert.equal(habitAt(emirates, 'VOMM'), 'always');
});

test('a plane on air is found by its registration, and only by a whole one', async () => {
  const asked = [];
  const near = createAdsbLol({ now: () => 1_000_000, fetch: async (url) => (asked.push(url.split('/v2')[1]), reply({ now: 1_000_000, ac: [{ ...plane, r: 'G-TTNV' }] })) });
  const ask = (registration) => handleApi(createSource({ near }), new URL(`http://x/api/planes?registration=${registration}`));
  assert.equal((await ask('G-TTNV')).body.aircraft[0].registration, 'G-TTNV');
  assert.deepEqual([(await ask('')).status, (await ask('G/../x')).status, (await ask('G-TTNV,G-TTNB')).status], [400, 400, 400]);
  assert.deepEqual(asked, ['/reg/G-TTNV']);
});

test('no two parts of the page share a name, or one would answer for the other', async () => {
  const names = [...(await readFile(new URL('../public/index.html', import.meta.url), 'utf8')).matchAll(/\sid="([^"]*)"/g)].map((found) => found[1]);
  assert.ok(names.length > 100);
  assert.deepEqual(names.filter((name, i) => names.indexOf(name) !== i), []);
});

const FORECAST = { // like "TAF KXYZ 2506/2612 29011KT 4SM RA BKN007 FM250900 28016G23KT P6SM SCT050 TEMPO 2512/2514 1SM FG VV002 PROB30 TEMPO 2515/2516 P6SM BKN040"
  issueTime: '2026-12-25T05:31:00.000Z',
  fcsts: [
    { timeFrom: 0, timeTo: 10_800, wdir: 290, wspd: 11, visib: 4, wxString: 'RA', clouds: [{ cover: 'BKN', base: 700 }] },
    { timeFrom: 10_800, timeTo: 90_000, fcstChange: 'FM', wdir: 280, wspd: 16, wgst: 23, visib: '6+', clouds: [{ cover: 'SCT', base: 5000 }] },
    { timeFrom: 21_600, timeTo: 28_800, fcstChange: 'TEMPO', visib: 1, wxString: 'FG', vertVis: 200, clouds: [{ cover: 'OVX', base: null }] },
    { timeFrom: 32_400, timeTo: 36_000, fcstChange: 'TEMPO', probability: 30, visib: '6+', clouds: [{ cover: 'BKN', base: 4000 }] },
  ],
};

test('the forecast of an airport is told in stretches, with passing weather that matters', () => {
  const forecast = toForecast(FORECAST);
  assert.equal(forecast.issued, Date.parse(FORECAST.issueTime) / 1000);
  const parts = comingWeather(forecast, 3600);
  assert.deepEqual(parts.map(({ from, level }) => [from, level]), [[0, 'IFR'], [10_800, 'VFR'], [21_600, 'LIFR']]); // a few higher clouds do not matter
  const rows = parts.map((part) => forecastRow(part, 3600, 'UTC'));
  assert.deepEqual([rows[0].when, rows[0].what, rows[0].more], ['Now', 'Rain', '11 kt from W']);
  assert.match(rows[1].when, /^From 0?3:00/);
  assert.equal(rows[1].what, 'Scattered clouds'); // the rain has ended
  assert.match(rows[2].when, /^0?6:00.* to 0?8:00/);
  assert.deepEqual([rows[2].what, rows[2].more], ['Fog', 'At times']);
  assert.deepEqual(comingWeather(forecast, 95_000), []);
  const alone = (change) => comingWeather(toForecast({ ...FORECAST, fcsts: [FORECAST.fcsts[1], { timeFrom: 14_400, timeTo: 18_000, fcstChange: 'TEMPO', clouds: [], ...change }] }), 11_000)
    .slice(1).map((part) => forecastRow(part, 11_000, 'UTC').what);
  assert.deepEqual([{ visib: 1.24 }, { clouds: [{ cover: 'OVC', base: 400 }] }, { wxString: 'NSW' }].map(alone), [['Visibility 2 km'], ['Clouds at 400 ft'], []]);
  assert.deepEqual([[6, null], [5, null], [10, 3000], [2.9, null], [10, 900], [0.5, null], [10, 400]].map(([visibility, ceiling]) => landingLevel({ visibility: String(visibility), ceiling })),
    ['VFR', 'MVFR', 'MVFR', 'IFR', 'IFR', 'LIFR', 'LIFR']);
});

test('forecasts come from the weather service', async () => {
  const asked = [];
  const { getForecast } = createForecasts({
    now: () => 3_600_000,
    fetch: async (url) => {
      asked.push(url);
      return reply(url.includes('ZZZZ') ? [] : [{ ...FORECAST, issueTime: '1970-01-01T00:30:00Z' }]);
    },
  });
  assert.equal((await getForecast('KXYZ')).forecast.parts.length, 4);
  await getForecast('KXYZ');
  assert.equal(asked.length, 1);
  assert.deepEqual(await getForecast('ZZZZ'), { forecast: null });
  assert.equal((await handleApi({ getForecast }, new URL('http://x/api/forecast?airport=../a'))).status, 400);
});

test('areas of ice and turbulence over the US come from the weather service', async () => {
  const area = { hazard: 'ICE', geom: 'AREA', base: 'FZL', top: '260', validTime: '2026-12-25T06:00:00.000Z', issueTime: 1000, coords: [{ lat: '40.5', lon: '-100' }, { lat: '41', lon: '-99' }, { lat: '40', lon: '-98' }] };
  assert.deepEqual(toUsArea(area), { kind: 'ice', time: Date.parse(area.validTime) / 1000, low: 'ice', high: 26_000, ring: [[-100, 40.5], [-99, 41], [-98, 40]] });
  const { getUsAreas } = createForecasts({
    now: () => 3_600_000,
    fetch: async () => reply([area, { ...area, hazard: 'TURB-HI', base: '180', top: '420' }, { ...area, hazard: 'IFR' }]),
  });
  const { areas } = await getUsAreas();
  assert.deepEqual(areas.map(({ kind, low }) => [kind, low]), [['ice', 'ice'], ['turbulence', 18_000]]);
  assert.deepEqual(areas.map(usAreaHeights), ['From the freezing level up to 26,000 ft', '18,000 ft to 42,000 ft']);
  assert.equal(usAreaShapes(areas)[1].properties.title, 'Turbulence');
});

/** Flies legs of [seconds, degrees turned a second] from Heathrow and reports every so often. */
function fly(legs, every, { track = 90, speed = 120, tracked = true } = {}) {
  let [lat, lon, time] = [51.5, -0.5, 0];
  const points = [];
  for (const [seconds, rate] of legs) {
    for (let i = 0; i < seconds; i++, time++) {
      if (time % every === 0) points.push({ time, lat, lon, track: tracked ? track : null, onGround: false });
      track = (track + rate + 360) % 360;
      lat += (speed * Math.cos((track * Math.PI) / 180)) / 111_320;
      lon += (speed * Math.sin((track * Math.PI) / 180)) / 69_300;
    }
  }
  return points;
}

test('planes that fly round and round are told from those that only turn', () => {
  const hold = Array.from({ length: 3 }, () => [[60, 0], [60, 3], [60, 0], [60, 3]]).flat();
  for (const every of [5, 20, 45, 80]) {
    for (const tracked of [true, false].slice(0, every > 45 ? 1 : 2)) {
      const path = fly([[120, 0], ...hold], every, { tracked });
      const found = circlesOf(path, path.at(-1).time);
      assert.ok(found?.rounds >= 2 && found.rounds <= 3, `${every} ${tracked} ${found?.rounds}`);
    }
  }
  const left = fly(hold.map(([seconds, rate]) => [seconds, -rate]), 20);
  const end = left.at(-1).time;
  assert.equal(circlesOf(left, end).rounds, 2);
  assert.equal(circlesOf(left, end + 300), null); // not heard for a while
  assert.equal(circlesOf([...left, { ...left.at(-1), time: end + 5, onGround: true }], end + 5), null);
  const straight = (path) => circlesOf(path, path.at(-1).time);
  assert.equal(straight(fly([[600, 0], [30, 3], [600, 0]], 20)), null);
  assert.equal(straight(fly([[200, 0], [60, 3], [200, 0], [60, 3], [100, 0]], 20)), null); // once round, like on the way to a runway
  assert.equal(straight(fly(Array.from({ length: 6 }, (_, i) => [[150, 0], [60, i % 2 ? 3 : -3]]).flat(), 20)), null); // to and fro, like for a survey
  assert.equal(straight(fly([...hold, [170, 0], [170, 0]], 20)), null); // done with it
  // GPS that is misled: a jump, and then circles too slow for a plane at that height.
  const high = (path) => path.map((p) => ({ ...p, altitude: 12_000 }));
  const slow = high(fly(Array.from({ length: 6 }, () => [60, 6]), 3, { speed: 22, tracked: false }));
  assert.equal(straight(slow).misled, true);
  assert.equal(straight(high(fly(hold, 20))).misled, false);
  assert.equal(straight(slow.map((p) => ({ ...p, altitude: 300 }))).misled, false); // a helicopter
  assert.equal(straight([...high(fly(hold, 20)).map((p) => ({ ...p, lon: p.lon + 3 })), { time: 740, lat: 51.5, lon: -0.5, altitude: 12_000, track: 90, onGround: false }]), null);
  assert.deepEqual([{ rounds: 1, seconds: 250 }, { rounds: 3, seconds: 840 }].map(roundsText), ['1 round in 4 min', '3 rounds in 14 min']);
  assert.equal(circlesOf([], 0), null);
});

test('sunrise and sunset are told for airports, and for people on board', () => {
  const day = Date.UTC(2026, 11, 25) / 1000;
  const near = (time, hours, minutes) => Math.abs(time - (day + hours * 3600 + minutes * 60)) < 90;
  const heathrow = { lat: 51.47, lon: -0.45 };
  const [rise, set] = sunTimes(heathrow, day);
  assert.ok(rise.up && near(rise.time, 8, 6) && !set.up && near(set.time, 15, 57)); // as Open-Meteo has them
  const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 16);
  assert.match(sunTimesText(heathrow, day + 12 * 3600, clock), /^Sunset 15:5\d, sunrise 08:0\d$/);
  assert.equal(sunTimesText({ lat: 69.68, lon: 18.92 }, day, clock), 'The sun stays down all day'); // Tromso
  assert.equal(sunTimesText({ lat: -77.85, lon: 166.67 }, day, clock), 'The sun stays up all day');
  assert.ok(Math.abs(sunFrom(heathrow, day + 12 * 3600).towards - 180) < 3);

  const kennedy = { lat: 40.64, lon: -73.78 };
  const plane = { ...heathrow, speed: 240, altitude: 11_000 };
  const [evening, ...rest] = sunAhead(plane, kennedy, day + 16 * 3600);
  assert.ok(!evening.up && evening.side === 'left' && evening.time > set.time + 3600 && !rest.length); // it follows the sun
  const [morning] = sunAhead({ ...plane, ...kennedy }, heathrow, day + 2 * 3600);
  assert.ok(morning.up && near(morning.time, 8, 4));
  assert.deepEqual(sunAhead(plane, kennedy, day + 9 * 3600), []); // daylight all the way
  assert.deepEqual(sunAhead({ ...plane, speed: 0 }, kennedy, day), []);
  const events = [{ time: day + 4800, up: false, side: 'left' }, { time: day + 21_600, up: true, side: 'ahead' }];
  assert.equal(sunAheadText(events, day, (minutes) => `${minutes} min`), 'Sunset on board in 80 min, on the left. Sunrise in 360 min, straight ahead');
  assert.equal(sunAheadText([], day, String), '');
});

test('distance rings are as far away as they say, and fit the map', () => {
  assert.deepEqual([2, 30, 130, 700, 5000].map(ringStep), [1, 10, 50, 200, 2000]);
  for (const place of [{ lat: 51, lon: 0 }, { lat: 10, lon: 179 }, { lat: -80, lon: -20 }]) {
    const rings = ringShapes(place, 200);
    assert.deepEqual(rings.map(({ properties }) => properties.title), ['200 nm', '400 nm', '600 nm', '800 nm', '1,000 nm', '1,200 nm']);
    rings.forEach(({ geometry: { coordinates } }, i) => {
      for (const [lon, lat] of coordinates) assert.ok(Math.abs(distanceNm(place, { lon, lat }) - (i + 1) * 200) < 0.01);
      for (const [k, [lon]] of coordinates.slice(1).entries()) assert.ok(Math.abs(lon - coordinates[k][0]) <= 180); // no line across the whole map
    });
  }
  assert.ok(ringShapes({ lat: 0, lon: 0 }, 2000).length === 4); // not on the far side of the Earth
  useUnits('metric');
  assert.equal(ringShapes({ lat: 0, lon: 0 }, ringStep(130))[0].properties.title, '50 km');
  useUnits('aviation');
  const there = placeFrom({ lat: 0, lon: 179.5 }, 90, 60);
  assert.ok(Math.abs(there.lat) < 1e-9 && Math.abs(there.lon + 179.5) < 0.01);
});

test('every icon of a button is drawn, and at the place where the style looks for it', async () => {
  const [page, style, drawn] = await Promise.all(['index.html', 'style.css', 'ui.svg'].map((name) => readFile(new URL(`../public/${name}`, import.meta.url), 'utf8')));
  const tiles = [...drawn.matchAll(/<path id="([^"]+)" transform="translate\((\d+)\)"/g)].map(([, name, x]) => [name, Number(x) / 24]);
  const places = new Map([...style.matchAll(/\[data-icon='([^']+)'\] \{ --tile: (\d+); \}/g)].map(([, name, tile]) => [name, Number(tile)]));
  assert.deepEqual(tiles.map(([, tile]) => tile), [...tiles.keys()]);
  assert.match(drawn, new RegExp(`viewBox="0 0 ${tiles.length * 24} 24"`));
  assert.equal(style.split(`/ calc(${tiles.length} * var(--size)) var(--size)`).length, 3, 'the style knows how wide all of them are');
  assert.ok(!/mask-size|mask-position/.test(style), 'icons of other sizes only change --size');
  for (const name of new Set([...page.matchAll(/data-icon="([^"]+)"/g)].map((found) => found[1]))) {
    assert.equal(places.get(name), new Map(tiles).get(name), name);
    assert.ok(places.has(name), name);
  }
});

test('a landing that was broken off is told from landings, take-offs and errors', async () => {
  const runways = JSON.parse(await readFile(new URL('../public/runways.json', import.meta.url), 'utf8'));
  const airport = { icao: 'LSZH', iata: 'ZRH', city: 'Zurich', name: 'Zürich Airport', lat: 47.4647, lon: 8.5492, elevation: 1416 };
  const [, , , , lat1, lon1, lat2, lon2] = runways.LSZH.find(([name]) => name === '14');
  const track = bearing({ lat: lat1, lon: lon1 }, { lat: lat2, lon: lon2 });
  // Every ten seconds: [feet above the airport, on the ground], along the runway's line, with step 0 where it starts.
  const pathOf = (heights, first, speed = 72, side = 0) => heights.map(([height, onGround = false], i) => {
    const along = (first + i) * 10 * speed;
    const north = along * Math.cos(track * Math.PI / 180) - side * Math.sin(track * Math.PI / 180);
    const east = along * Math.sin(track * Math.PI / 180) + side * Math.cos(track * Math.PI / 180);
    return { time: 1000 + i * 10, lat: lat1 + north / 111_320, lon: lon1 + east / (111_320 * Math.cos(lat1 * Math.PI / 180)), altitude: onGround ? null : (1416 + height) * 0.3048, onGround, speed };
  });
  const find = (path) => brokenLandings(path, [airport], (icao) => runways[icao] ?? []);
  const down = [[1650], [1525], [1400], [1275], [1150], [1025], [900], [775], [650], [525], [400]];
  const up = [[450], [800], [1150], [1500], [1850]];
  const broken = pathOf([...down, ...up], -13);
  const [found, ...more] = find(broken);
  assert.deepEqual([found.time, found.airport.iata, found.runway, more.length], [1100, 'ZRH', '14', 0]);
  assert.equal(brokenText([found], (time) => `t${time}`), 'Broke off its landing on runway 14 in Zurich at t1100');
  assert.equal(brokenText([found, found], () => '9:30'), 'Broke off 2 landings, the last on runway 14 in Zurich at 9:30');

  assert.equal(find(pathOf([...down, [0, true], [0, true], ...up], -13)).length, 0); // touched the runway
  assert.equal(find(pathOf([[0, true], [0, true], ...up], 0)).length, 0); // took off
  assert.equal(find(pathOf([...down, ...up], -13, 35)).length, 0); // a small plane that practises
  assert.equal(find(pathOf([...down, ...up], -13, 72, 5000)).length, 0); // flew past beside the runway
  assert.equal(find(pathOf([...down, [400], [9400], [9500]], -13)).length, 0); // no plane climbs like that
  assert.equal(find(pathOf([...down, [450], [500], [450]], -13)).length, 0); // still flying low
  assert.equal(find(broken.map((p) => (p.time > 1100 ? { ...p, time: p.time + 300 } : p))).length, 0); // it may have landed unseen
});

test('the moves of planes that someone wants to hear about are kept', () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  assert.equal(readMoves(storage).size, 0);
  keepMoves(storage, new Set(['circles', 'broken']));
  assert.deepEqual([...readMoves(storage)], ['circles', 'broken']);
  for (const wrong of ['["loops","toString"]', '{"circles":1}', 'x']) {
    kept.set('moves', wrong);
    assert.equal(readMoves(storage).size, 0);
  }
  keepMoves({ setItem() { throw new Error('private window'); } }, new Set());
});

test('clouds are told with their height, and only where they cover most of the sky', () => {
  assert.equal(ceilingOf([{ cover: 'FEW', base: 800 }, { cover: 'OVC', base: 4000 }, { cover: 'BKN', base: 1200 }]), 1200);
  assert.equal(ceilingOf([{ cover: 'SCT', base: 800 }]), null);
  assert.equal(ceilingOf([], 200), 200); // fog, where only the view upwards is known
  assert.equal(ceilingOf(undefined), null);
  assert.equal(skyText({ conditions: null, cloud: 'OVC', ceiling: 400 }), 'Overcast at 400 ft');
  assert.match(skyText({ conditions: '-RA', cloud: 'BKN', ceiling: 1200 }), /^Light rain, clouds at 1,200 ft$/);
  assert.equal(sightText({ visibility: '1.86', ceiling: 400 }), 'Visibility 3 km, clouds at 400 ft');
  assert.equal(sightText({ ceiling: 400 }), 'Clouds at 400 ft');
  assert.equal(sightText({ visibility: '6+', ceiling: null }), 'Visibility 10 km or more');
  assert.equal(sightText({ visibility: null, ceiling: null }), '');
});

test('gates and taxiways are read out of the tiles of the map', async () => {
  // Writes a tile like the map's: numbers in as few bytes as they need, and parts that start with their length.
  const number = (value) => (value < 128 ? [value] : [(value % 128) + 128, ...number(Math.floor(value / 128))]);
  const part = (field, bytes) => [...number(field * 8 + 2), ...number(bytes.length), ...bytes];
  const text = (field, value) => part(field, [...new TextEncoder().encode(value)]);
  const zigzag = (n) => (n < 0 ? -n * 2 - 1 : n * 2);
  const shape = (type, tags, commands) => part(2, [...part(2, tags.flatMap(number)), ...number(3 * 8), ...number(type), ...part(4, commands.flatMap(number))]);
  const layer = (name, shapes) => part(3, [...text(1, name), ...shapes.flat(), ...text(3, 'class'), ...text(3, 'ref'), ...['gate', 'A72', 'taxiway', 'É'].flatMap((value) => part(4, text(1, value))), ...number(5 * 8), ...number(4096)]);
  const gate = shape(1, [0, 0, 1, 1], [9, zigzag(2048), zigzag(1024)]);
  const taxiway = shape(2, [0, 2, 1, 3], [9, zigzag(0), zigzag(4096), 10, zigzag(4096), zigzag(-4096)]);
  const nameless = shape(1, [0, 0], [9, zigzag(5), zigzag(5)]);
  const area = shape(3, [0, 2, 1, 3], [9, zigzag(0), zigzag(0), 10, zigzag(9), zigzag(9), 15]);
  const bytes = new Uint8Array([...layer('water', [gate]), ...layer('aeroway', [gate, taxiway, nameless, area])]);

  const place = { lat: 47.45388, lon: 8.5583 };
  const [tile] = tilesAround(place, 0);
  const [column, row] = tile.split('/').map(Number);
  const features = apronOf(bytes, tile);
  assert.deepEqual(features.map(({ properties, geometry }) => [properties.class, properties.ref, geometry.type]), [['gate', 'A72', 'MultiPoint'], ['taxiway', 'É', 'MultiLineString']]);
  const [lon, lat] = features[0].geometry.coordinates[0];
  assert.ok(Math.abs(lon - ((column + 0.5) / 2 ** 14 * 360 - 180)) < 1e-9);
  assert.deepEqual(tilesAround({ lat, lon }, 0), [tile]);
  assert.equal(features[1].geometry.coordinates[0].length, 2);
  assert.deepEqual(apronOf(new Uint8Array(), tile), []);
  assert.equal(spotText({ onGround: true, lat, lon, speed: 0 }, features), 'By gate A72');

  // Close to the edge of a tile, the gate may be on the next one.
  const edge = { lat, lon: column / 2 ** 14 * 360 - 180 + 1e-6 };
  assert.deepEqual(tilesAround(edge).sort(), [`${column - 1}/${row}`, `${column}/${row}`]);

  let clock = 0;
  const asked = [];
  let works = false;
  const fetch = async (url) => (asked.push(url), works ? new Response(bytes) : new Response('', { status: 503 }));
  let address;
  const aprons = createAprons(() => address, { fetch, now: () => clock });
  const settled = () => new Promise((done) => setTimeout(done, 5));
  assert.equal(aprons.around({ lat, lon }), null); // the map is not ready
  address = 'http://tiles/{z}/{x}/{y}.pbf';
  aprons.around({ lat, lon });
  aprons.around({ lat, lon });
  await settled();
  assert.deepEqual(asked, [`http://tiles/14/${column}/${row}.pbf`]); // once, although asked twice
  works = true;
  assert.equal(aprons.around({ lat, lon }), null);
  clock = 61_000; // a minute after it failed
  aprons.around({ lat, lon });
  await settled();
  assert.equal(aprons.around({ lat, lon }).length, 2);
  assert.equal(asked.length, 2);
});

test('a globe turns to where the most places can be seen, when they are all around it', () => {
  const at = (lon, lat = 0) => [lon, lat];
  const asia = [at(75, 20), at(80, 13), at(100, 5), at(104, 1), at(114, 22)];
  const { center } = globeFit([...asia, at(-75, 40), at(-60, -30)], { width: 800, height: 600 }, 3.4);
  assert.ok(center[0] > 60 && center[0] < 125, String(center));
  // Flights far apart, where one angle shows every airport: New York used to be just past the edge.
  const [madras, dubai, london, newYork, singapore] = [[80.17, 12.99], [55.36, 25.25], [-0.45, 51.47], [-73.78, 40.64], [103.99, 1.36]].map(([lon, lat]) => ({ lon, lat }));
  const ways = [[madras, dubai], [dubai, london], [london, newYork], [madras, singapore]].flatMap(([a, b]) => greatCircle(a, b, 12));
  for (const [room, height] of [[{ width: 840, height: 639 }, 739], [{ width: 290, height: 273 }, 680]]) {
    const fit = globeFit(ways, { ...room, view: height }, 3.4);
    const reader = { center: { lon: fit.center[0], lat: fit.center[1] }, zoom: fit.zoom, height };
    assert.ok([madras, dubai, london, newYork, singapore].every((place) => facesReader(place, reader)), `${height} ${JSON.stringify(fit)}`);
  }
  // Over the North Pole, where the map cannot have its middle.
  const [atlanta, ...asian] = [[-84.43, 33.64], [49.37, 14.66], [135.24, 34.43], [69.21, 34.57], [123.98, 10.31]].map(([lon, lat]) => ({ lon, lat }));
  const over = globeFit(asian.flatMap((to) => greatCircle(atlanta, to, 12)), { width: 290, height: 273, view: 680 }, 3.4);
  const above = { center: { lon: over.center[0], lat: over.center[1] }, zoom: over.zoom, height: 680 };
  assert.ok(over.center[1] <= 80.001 && [atlanta, ...asian].every((place) => facesReader(place, above)), JSON.stringify(over));
  const radius = globeRadius(2, 0);
  const crop = cropFor({ width: 3000, height: 1400 }, FLOWN, { x: 1500, y: 700 }, { down: 0.5, most: 2.2 * radius });
  assert.ok(Math.abs(crop.height - 2.2 * radius) < 1);
  assert.ok(Math.abs(crop.x + crop.width / 2 - 1500) < 1 && Math.abs(crop.y + crop.height / 2 - 700) < 1); // in the middle
});

test('common aircraft types have outlines of their own', () => {
  assert.deepEqual(Object.keys(TYPES).filter((type) => !PLANES[type]), []);
  const paths = (...types) => new Set(types.map((type) => PLANES[type].path)).size;
  assert.equal(paths('A319', 'A320', 'A321', 'A20N', 'B737', 'B738', 'B38M', 'E75L', 'E190', 'CRJ9', 'C172', 'P28A'), 12);
  assert.equal(paths('AT72', 'AT76'), 1); // these look the same from above
  assert.ok(PLANES.A388.reach > PLANES.B77W.reach && PLANES.B77W.reach > PLANES.A320.reach && PLANES.A320.reach > PLANES.C172.reach);
  for (const [type, { path, reach }] of Object.entries({ ...PLANES, ...PLAIN })) {
    assert.ok(!/NaN|undefined|Infinity/.test(path), type);
    if (type in PLAIN) continue;
    const places = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
    const [xs, ys] = [0, 1].map((i) => places.map((place) => place[i]));
    assert.ok(Math.max(...xs.map(Math.abs), ...ys.map(Math.abs)) < reach + 2, `${type} fits its icon`);
    assert.equal(Math.min(...xs), -Math.max(...xs), `${type} is the same on both sides`);
    for (const part of path.split('Z').filter(Boolean)) { // one that goes round the other way would leave a hole
      const line = part.slice(1).split('L').map((place) => place.split(' ').map(Number));
      const area = line.reduce((sum, [x, y], i) => sum + x * line[(i + 1) % line.length][1] - line[(i + 1) % line.length][0] * y, 0);
      assert.ok(area > -0.2, `${type} has no holes`);
    }
  }
});

test('planes look like their type, or like their kind when it is not a common one', () => {
  assert.deepEqual(lookOf({ type: 'B738', category: 4 }), { name: 'B738', ...PLANES.B738 });
  const names = [{ type: 'C172', category: null }, { type: 'EC35', category: 8 }, { type: 'ZZZZ', category: 2 }, { type: null, category: 4 }, { category: 0 }, { type: 'constructor', category: 4 }].map((plane) => lookOf(plane).name);
  assert.deepEqual(names, ['C172', 'rotor', 'light', 'jet', 'jet', 'jet']);
});

test('on a phone held sideways, the script and the styles agree that the panel stands beside the map', async () => {
  const [script, style] = await Promise.all(['main.js', 'style.css'].map((name) => readFile(new URL(`../public/${name}`, import.meta.url), 'utf8')));
  const [, low] = script.match(/const lowScreen = matchMedia\('(.+?)'\)/);
  const rules = style.split(`@media ${low} {`)[1]?.split('\n}')[0];
  assert.match(rules ?? '', /\.strip \{[^}]*width: var\(--column\)/);
});
