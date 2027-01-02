// Flights and airports kept for later, on this device only, and links that open one directly.
import { flightName } from './flightnumbers.js';

const KEY = 'saved';
const RECENT = 'recent';
const KINDS = { flight: /^[A-Z0-9]{2,8}$/, airport: /^[A-Z][A-Z0-9]{3}$/ };

export const isItem = (item) => Boolean(item && Object.hasOwn(KINDS, item.kind) && KINDS[item.kind].test(item.code));

function read(storage, key) {
  try {
    const list = JSON.parse(storage.getItem(key));
    return Array.isArray(list) ? list.filter(isItem) : [];
  } catch {
    return [];
  }
}

/** Items look like { kind: 'flight', code: 'SWR123' }, with the callsign, or { kind: 'airport', code: 'LSZH' }. */
export const readSaved = (storage) => read(storage, KEY);

const same = (a) => (b) => a.kind === b.kind && a.code === b.code;
export const isSaved = (storage, item) => readSaved(storage).some(same(item));

/** Saves an item, or removes it if it was saved. Returns whether it is saved now. */
export function toggleSaved(storage, item) {
  const list = readSaved(storage);
  const known = list.some(same(item));
  const next = known ? list.filter((other) => !same(item)(other)) : [item, ...list].slice(0, 50);
  try {
    storage.setItem(KEY, JSON.stringify(next));
  } catch {
    return known; // private windows may not allow saving
  }
  return !known;
}

/** What was opened lately and is not saved, newest first. */
export function readRecent(storage) {
  const saved = readSaved(storage);
  return read(storage, RECENT).filter((item) => !saved.some(same(item))).slice(0, 4);
}

export function addRecent(storage, item) {
  const others = read(storage, RECENT).filter((other) => !same(item)(other));
  try {
    storage.setItem(RECENT, JSON.stringify([item, ...others].slice(0, 12))); // some may get saved
  } catch {}
}

export function forgetRecent(storage) {
  try {
    storage.removeItem(RECENT);
  } catch {}
}

/** Links have the flight number, where the callsign tells it: #flight=LX123. */
export const linkTo = ({ kind, code }) => `#${kind}=${kind === 'flight' ? flightName(code) : code}`;

/** The item a link points to, from the part of the address after the #. For a flight it may have the flight number or the callsign. */
export function itemFrom(hash) {
  const [, kind, code] = /^#(\w+)=(\w+)$/.exec(hash) ?? [];
  const item = { kind, code: code?.toUpperCase() };
  return isItem(item) ? item : null;
}
