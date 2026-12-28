// Keeps the free allowance for the people who use the app, and says what browsers may do on its pages.

/**
 * Whether the app's own page asks, or someone who opened the address by hand. Browsers say where a request
 * comes from, and a page cannot change that. Without this, any website could use up the allowance through its visitors.
 */
export const isOwn = (site) => !site || site === 'same-origin' || site === 'none';

const BURST = 60; // downloads one visitor can cause at once, like when they switch on every layer
const REFILL = 6; // seconds until they can cause one more
const KEPT = 5_000; // visitors to remember

/** One home has a whole block of the newer, longer addresses, so its first half stands for all of them. */
export function visitorOf(address) {
  if (!address?.includes(':')) return address || 'unknown';
  const [start, end] = address.split('::');
  const first = start ? start.split(':') : [];
  const last = end ? end.split(':') : [];
  const parts = end === undefined ? first : [...first, ...Array(Math.max(0, 8 - first.length - last.length)).fill('0'), ...last];
  return parts.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '').toLowerCase()).join(':');
}

/**
 * Counts what each visitor makes the app download. Answers that are at hand already cost nothing, so nobody notices
 * this while using the page. Visitors are only in memory, and forgotten once they have their full share back.
 */
export function createLimits({ now = Date.now, burst = BURST, refill = REFILL } = {}) {
  const visitors = new Map(); // visitor -> what they had left, and when that was

  function left(visitor) {
    const known = visitors.get(visitor);
    return known ? Math.min(burst, known.left + (now() - known.time) / 1000 / refill) : burst;
  }

  function set(visitor, amount) {
    visitors.delete(visitor); // the ones heard of last go to the end
    if (amount < burst) visitors.set(visitor, { left: amount, time: now() });
    if (visitors.size > KEPT) visitors.delete(visitors.keys().next().value);
  }

  return {
    /** Takes one download in advance, so that many requests at the same moment cannot slip through. Gives the seconds to wait, or 0. */
    start(visitor) {
      const amount = left(visitor);
      if (amount < 1) return Math.ceil((1 - amount) * refill);
      set(visitor, amount - 1);
      return 0;
    },
    /** Settles what it really took. */
    finish(visitor, downloads) {
      set(visitor, Math.min(burst, left(visitor) + 1 - downloads));
    },
    size: () => visitors.size,
  };
}
