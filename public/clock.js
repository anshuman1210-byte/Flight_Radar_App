// The time at other places, from the time zones every browser knows.
const readers = new Map(); // time zone -> how to read a clock there

function clockFor(zone) {
  if (!readers.has(zone)) {
    readers.set(zone, new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    }));
  }
  return readers.get(zone);
}

/** How far clocks in a time zone are ahead of UTC at a moment, in minutes. */
export function minutesAhead(zone, ms) {
  const part = Object.fromEntries(clockFor(zone).formatToParts(ms).map(({ type, value }) => [type, Number(value)]));
  return Math.round((Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - Math.floor(ms / 1000) * 1000) / 60_000);
}

export const homeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The moment when clocks in a time zone show a day and time like '2026-03-12' and '14:05', in milliseconds. */
export function momentAt(zone, day, time) {
  const shown = Date.parse(`${day}T${time}Z`);
  const guess = shown - minutesAhead(zone, shown) * 60_000;
  return shown - minutesAhead(zone, guess) * 60_000; // the clocks there may have changed in between
}

/** The time at a place, with the day where it is another one than now: "14:05", "14:05 tomorrow", "14:05 on Monday" or "14:05 on 5 January". */
export function whenThere(zone, ms, now) {
  const day = (at) => Math.floor((at + minutesAhead(zone, at) * 60_000) / 86_400_000);
  const days = day(ms) - day(now);
  const named = { '-1': ' yesterday', 0: '', 1: ' tomorrow' }[days] ?? ` on ${written(zone, ms, Math.abs(days) < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' })}`;
  return written(zone, ms, { hour: 'numeric', minute: '2-digit' }) + named;
}

const written = (zone, ms, parts) => new Intl.DateTimeFormat([], { timeZone: zone, ...parts }).format(ms);

/** The time on the clocks in a time zone, or on this one where the zone is unknown. */
export function clockIn(zone, ms) {
  const parts = { hour: 'numeric', minute: '2-digit' };
  try {
    return written(zone, ms, parts);
  } catch {
    return new Intl.DateTimeFormat([], parts).format(ms);
  }
}

/** Like "3 h 5 min". */
export const lengthText = (minutes) => {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ');
};

/** Like "Local time 14:05, 3 h 30 min ahead of you", with the day where it is another one. Empty for unknown time zones. */
export function localTimeText(zone, ms, home = homeZone()) {
  try {
    const ahead = minutesAhead(zone, ms) - minutesAhead(home, ms);
    const day = { weekday: 'long' };
    const otherDay = written(zone, ms, day) === written(home, ms, day) ? '' : ` on ${written(zone, ms, day)}`;
    const difference = ahead ? `, ${lengthText(Math.abs(ahead))} ${ahead > 0 ? 'ahead of' : 'behind'} you` : '';
    return `Local time ${written(zone, ms, { hour: 'numeric', minute: '2-digit' })}${otherDay}${difference}`;
  } catch {
    return ''; // an older browser may not know a newer time zone
  }
}

const STEP = 5 * 60_000; // an estimate is no better than this

/** About when a flight lands, on the clocks there. */
export function landingText(zone, ms, home = homeZone()) {
  try {
    const at = Math.round(ms / STEP) * STEP;
    const elsewhere = minutesAhead(zone, at) !== minutesAhead(home, at);
    return `Lands about ${written(zone, at, { hour: 'numeric', minute: '2-digit' })}${elsewhere ? ' there' : ''}`;
  } catch {
    return '';
  }
}

/** Just the time at a place, like "14:05". Empty for unknown time zones. */
export function clockThere(zone, ms) {
  try {
    return written(zone, ms, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}
