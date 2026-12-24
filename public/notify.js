// Messages about alerts while the page is out of sight.
import { nameOf } from './flight.js';

const KEY = 'notify';
const MOST = 4; // at once
export const LOOK_EVERY = 5 * 60; // seconds, as everyone shares one allowance of flight data
export const LOOK_FOR = 6 * 3600; // seconds after the page went out of sight

export const wantsMessages = (storage) => {
  try {
    return storage.getItem(KEY) === 'yes';
  } catch {
    return false;
  }
};

export function keepWish(storage, on) {
  try {
    if (on) storage.setItem(KEY, 'yes');
    else storage.removeItem(KEY);
  } catch {} // private windows may not allow saving
}

/** What to tell about the planes that `seen` does not know yet, which it then does. The most urgent come first. */
export function messagesFor(alerts, waited, seen) {
  const isNew = (about, plane) => {
    const key = `${about} ${plane.id}`;
    return !seen.has(key) && Boolean(seen.add(key));
  };
  const single = alerts.filter(({ plane, text }) => isNew(text, plane)).map(({ plane, text }) => ({ tag: plane.id, title: nameOf(plane), body: text, plane }));
  const kinds = waited.map(({ text, name, planes }) => ({ text, name, found: planes.filter((plane) => isNew(text, plane)) })).filter(({ found }) => found.length);
  return [
    ...single,
    ...kinds.map(({ text, name, found: [plane, ...more] }) => ({
      tag: `watch ${text}`, title: name, body: more.length ? `${nameOf(plane)} and ${more.length} more in the air` : `${nameOf(plane)}, in the air`, plane,
    })),
  ].slice(0, MOST);
}
