// Flights and airports kept for later, on this device only, and links that open one directly.
const KEY = 'saved';
const KINDS = { flight: /^[A-Z0-9]{2,8}$/, airport: /^[A-Z][A-Z0-9]{3}$/ };

export const isItem = (item) => Boolean(item && Object.hasOwn(KINDS, item.kind) && KINDS[item.kind].test(item.code));

/** Items look like { kind: 'flight', code: 'SWR123' } or { kind: 'airport', code: 'LSZH' }. */
export function readSaved(storage) {
  try {
    const list = JSON.parse(storage.getItem(KEY));
    return Array.isArray(list) ? list.filter(isItem) : [];
  } catch {
    return [];
  }
}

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

export const linkTo = (item) => `#${item.kind}=${item.code}`;

/** The item a link points to, from the part of the address after the #. */
export function itemFrom(hash) {
  const [, kind, code] = /^#(\w+)=(\w+)$/.exec(hash) ?? [];
  const item = { kind, code: code?.toUpperCase() };
  return isItem(item) ? item : null;
}
