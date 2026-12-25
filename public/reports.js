// What pilots reported about bumps and ice on their way.
import { TYPES } from './types.js';
import { feetText } from './units.js';

const HOW = ['Light', 'Moderate', 'Severe', 'Extreme'];

/** Like "Moderate turbulence and light icing". */
export function reportTitle({ turbulence, ice }) {
  const parts = [turbulence && `${HOW[turbulence - 1]} turbulence`, ice && `${HOW[ice - 1]} icing`].filter(Boolean);
  return parts.map((part, i) => (i ? part.toLowerCase() : part)).join(' and ');
}

/** Like "At 36,000 ft, reported at 9:41 from an Airbus A320." `clock` writes a time, given in seconds. */
export function reportText({ height, low, high, time, flight, type }, clock) {
  const where = low && high && low !== high ? `Between ${feetText(low)} and ${feetText(high)}` : height ? `At ${feetText(height)}` : 'Height not given';
  const plane = TYPES[type] ?? type;
  const from = flight ? ` by flight ${flight}` : plane ? ` from ${/^[AE]/.test(plane) ? 'an' : 'a'} ${plane}` : '';
  return `${where}, reported at ${clock(time)}${from}.`;
}

/** Reports as map shapes, each with the stronger of its two parts as the icon. `index` leads back to the report. */
export const reportShapes = (reports) => reports.map((report, index) => {
  const level = Math.max(report.turbulence, report.ice);
  return {
    type: 'Feature',
    properties: { index, level, icon: `${report.ice > report.turbulence ? 'ice' : 'bumps'}-${Math.min(level, 3)}` },
    geometry: { type: 'Point', coordinates: report.at },
  };
});
