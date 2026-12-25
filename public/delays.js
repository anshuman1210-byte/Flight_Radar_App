// Delays at airports in the United States, as the FAA announces them.

const LETTERS = { WX: 'weather', VOL: 'many flights', RWY: 'its runways', EQ: 'broken equipment' };

/** Reasons come as words, like "low ceilings", or as codes, like "TM Initiatives:MIT:WX". Unknown codes give nothing. */
export function reasonText(reason) {
  const last = (reason ?? '').split(/[:/]/).at(-1).trim();
  return LETTERS[last] ?? (/[a-z]/.test(last) || last.includes(' ') ? last.toLowerCase() : '');
}

const lengthText = (m) => (m < 60 ? `${m} min` : [`${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(' '));

const TRENDS = { increasing: ' It is getting worse.', decreasing: ' It is getting better.' };
const LATE = { arrivals: 'Flights land', departures: 'Flights leave' };

/** One announcement in a sentence or two. `clock` writes a time, given in seconds. */
export function delayText({ kind, reason, until, average, least, most, trend }, clock) {
  const why = reasonText(reason) && ` because of ${reasonText(reason)}`;
  const end = until ? ` until ${clock(until)}` : '';
  if (kind === 'closed') return `Closed${end}.`;
  if (kind === 'stopped') return `No flights may leave for here${end}${why}.`;
  if (kind === 'held') {
    const wait = [average && ` ${lengthText(average)} on average`, most && `${average ? ', and' : ''} up to ${lengthText(most)}`].filter(Boolean).join('');
    return `Flights to here wait before take-off${why}:${wait || ' no times given'}${end && `. This goes on${end}`}.`;
  }
  if (kind === 'deicing') return 'Ice is being removed from planes before they leave.';
  const range = least && most ? `${least < 60 && most < 60 ? least : lengthText(least)} to ${lengthText(most)} late` : most ? `up to ${lengthText(most)} late` : 'late';
  return `${LATE[kind]} ${range}${why}.${TRENDS[trend] ?? ''}`;
}

const ORDER = ['closed', 'stopped', 'held', 'arrivals', 'departures'];

/** The most serious one in a few words, for the map and the list, or nothing if flights are on time. */
export function delayLabel(list) {
  const worst = [...list].filter(({ kind }) => ORDER.includes(kind)).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))[0];
  if (!worst) return '';
  if (worst.kind === 'closed') return 'Closed';
  if (worst.kind === 'stopped') return 'Flights stopped';
  if (worst.average) return `About ${lengthText(worst.average)}`;
  return worst.most ? `Up to ${lengthText(worst.most)}` : 'Delays';
}
