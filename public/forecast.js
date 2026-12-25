// The weather to come at an airport, told in a few stretches.
import { conditionsText, windText } from './airports.js';
import { clockIn } from './clock.js';
import { feetText } from './units.js';

const HOURS = 24;
const LEVELS = ['VFR', 'MVFR', 'IFR', 'LIFR']; // how pilots grade the weather for landing, best first

/** That grade, from how far one can see in statute miles and how high the lowest broken clouds are in feet. */
export function landingLevel({ visibility, ceiling }) {
  const miles = visibility == null ? Infinity : parseFloat(visibility);
  const feet = ceiling ?? Infinity;
  if (miles < 1 || feet < 500) return 'LIFR';
  if (miles < 3 || feet < 1000) return 'IFR';
  return miles <= 5 || feet <= 3000 ? 'MVFR' : 'VFR';
}

/** What to show for the next day: each stretch with all it needs, as changes only name what is new. */
export function comingWeather({ parts }, now) {
  let steady = {};
  const known = parts.map((part) => {
    const whole = { ...steady, ...part };
    if (!part.maybe) steady = part = whole;
    return { ...whole, level: landingLevel(whole), named: part };
  });
  const main = known.filter(({ maybe }) => !maybe);
  return known.filter((part) => part.until > now && part.from < now + HOURS * 3600).filter((part) => {
    if (!part.maybe) return true;
    // Passing changes only matter when they bring weather, or are bad for landing.
    const base = main.findLast(({ from }) => from <= part.from) ?? main[0];
    return Boolean(part.named.conditions) || LEVELS.indexOf(part.level) > Math.max(0, LEVELS.indexOf(base?.level));
  });
}

/** Like { when: '14:30', what: 'Light rain', more: '16 kt from W', level: 'MVFR' }. Times are on the clocks there. */
export function forecastRow(part, now, zone) {
  const clock = (seconds) => clockIn(zone, seconds * 1000);
  const begun = part.from <= now;
  if (part.maybe) {
    const often = part.chance ? `${part.chance}% chance` : 'At times';
    const text = conditionsText({ conditions: part.named.conditions, cloud: part.named.cloud });
    const low = part.named.ceiling != null && !part.named.conditions ? `Clouds at ${feetText(part.named.ceiling)}` : text;
    return { when: `${begun ? 'Until' : `${clock(part.from)} to`} ${clock(part.until)}`, what: low, more: often, level: part.level };
  }
  return { when: begun ? 'Now' : `From ${clock(part.from)}`, what: conditionsText(part), more: part.windSpeed == null ? '' : windText(part), level: part.level };
}
