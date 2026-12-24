// Turns metres, metres a second and nautical miles into words, in the units the reader picked.
export const UNITS = {
  aviation: { height: 'ft', perMetre: 3.28084, speed: 'kt', perMs: 1.94384, distance: 'nm', perMile: 1, scale: 'nautical' },
  metric: { height: 'm', perMetre: 1, speed: 'km/h', perMs: 3.6, distance: 'km', perMile: 1.852, scale: 'metric' },
};
const METRES_PER_FOOT = 0.3048;
const MS_PER_KNOT = 0.514444;

let units = UNITS.aviation;
export const useUnits = (name) => (units = UNITS[name] ?? UNITS.aviation);
export const unitsNow = () => units;

const rounded = (n, step = 1) => (Math.round(n / step) * step).toLocaleString('en-US');

/** `step` rounds to tens or hundreds of the reader's unit. */
export const heightText = (metres, step) => `${rounded(metres * units.perMetre, step)} ${units.height}`;
export const pace = (ms) => `${rounded(ms * units.perMs)} ${units.speed}`;
export const distanceText = (miles) => `${rounded(miles * units.perMile)} ${units.distance}`;

/** For heights that are given in round feet, like cloud tops: metres then need rounding too. */
export const feetText = (feet) => (units === UNITS.aviation ? `${rounded(feet)} ft` : heightText(feet * METRES_PER_FOOT, 100));
export const knotsText = (knots) => pace(knots * MS_PER_KNOT);

/** Up or down, or null when it is about level. */
export function rateText(ms) {
  const feetPerMinute = (ms * 60) / METRES_PER_FOOT;
  if (Math.abs(feetPerMinute) < 175) return null;
  const size = units === UNITS.aviation ? `${rounded(Math.abs(feetPerMinute), 50)} ft/min` : `${Math.abs(ms).toFixed(1)} m/s`;
  return `${ms > 0 ? 'Up' : 'Down'} ${size}`;
}

/** What someone typed in their own units, as feet or knots. */
export const typedFeet = (height) => (height === null ? null : height / units.perMetre / METRES_PER_FOOT);
export const typedKnots = (speed) => (speed === null ? null : speed / units.perMs / MS_PER_KNOT);
