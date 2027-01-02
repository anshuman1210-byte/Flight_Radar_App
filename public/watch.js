// Alerts for airlines, aircraft types and registrations, kept on this device only.
import { AIRLINES, airlineCodes } from './airlines.js';
import { filterFrom, isVehicle } from './flight.js';
import { airlinesOf } from './flightnumbers.js';
import { TYPES, typeCodes } from './types.js';

const KEY = 'watched';
const MOST = 20;

const tidy = (text) => text.replace(/[\s,]+/g, ' ').trim();
const same = (a) => (b) => a.toUpperCase() === b.toUpperCase();
const isWatch = (text) => typeof text === 'string' && text === tidy(text) && text.length >= 2 && text.length <= 40;

export function readWatched(storage) {
  try {
    const list = JSON.parse(storage.getItem(KEY));
    return Array.isArray(list) ? list.filter(isWatch) : [];
  } catch {
    return [];
  }
}

function keep(storage, list) {
  try {
    storage.setItem(KEY, JSON.stringify(list.slice(0, MOST)));
  } catch {} // private windows may not allow saving
  return readWatched(storage);
}

/** Takes one or more, separated by commas. Returns the whole list as it is now. */
export function watch(storage, text) {
  const list = readWatched(storage);
  const added = text.split(',').map(tidy).filter((item, i, all) => isWatch(item) && ![...list, ...all.slice(0, i)].some(same(item)));
  return keep(storage, [...added, ...list]);
}

export const unwatch = (storage, text) => keep(storage, readWatched(storage).filter((item) => !same(text)(item)));

/** What people call it: "Emirates" for UAE or EK, "Airbus A380" for a380, or "Boeing 777" for boeing 777. */
export function watchName(text) {
  const code = text.toUpperCase();
  for (const [names, codes] of [[AIRLINES, airlineCodes(text)], [TYPES, typeCodes(text)]]) {
    if (Object.hasOwn(names, code)) return names[code];
    const [airline] = names === AIRLINES ? airlinesOf(code) : [];
    if (Object.hasOwn(names, airline ?? '')) return names[airline];
    const exact = codes.find((c) => names[c].toUpperCase() === code) ?? (codes.length === 1 && codes[0]);
    if (exact) return names[exact];
    const start = codes.length ? ` ${names[codes[0]]}`.toUpperCase().indexOf(` ${code}`) : -1;
    if (start >= 0) return names[codes[0]].slice(start, start + code.length); // several fit, so only borrow the capitals
  }
  return text;
}

/** What planes do that can be pointed out too. */
export const MOVES = { circles: 'circling planes', broken: 'broken-off landings' };
const MOVES_KEY = 'moves';

export function readMoves(storage) {
  try {
    const list = JSON.parse(storage.getItem(MOVES_KEY));
    return new Set(Array.isArray(list) ? list.filter((move) => Object.hasOwn(MOVES, move)) : []);
  } catch {
    return new Set();
  }
}

export function keepMoves(storage, moves) {
  try {
    storage.setItem(MOVES_KEY, JSON.stringify([...moves]));
  } catch {} // private windows may not allow saving
}

/** For each thing someone waits for, the planes in the air that fit, nearest first. */
export function watchedPlanes(watched, planes, milesTo) {
  const flying = [...planes].filter((plane) => !plane.onGround && !isVehicle(plane));
  return watched.map((text) => ({
    text,
    name: watchName(text),
    planes: flying.filter(filterFrom({ text })).map((plane) => ({ plane, miles: milesTo(plane) })).sort((a, b) => a.miles - b.miles).map(({ plane }) => plane),
  }));
}
