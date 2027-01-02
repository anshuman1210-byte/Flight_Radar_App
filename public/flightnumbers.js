// Flight numbers, as on tickets and airport screens, and the callsigns that planes send: LH573 flies as DLH573.
import { CODES } from './codes.js';

/**
 * Airlines that fly for a big one, with its flight numbers: ENY3456 is AA3456 on tickets. Republic (RPA) and SkyWest (SKW)
 * fly for several, and their callsigns do not tell for which.
 */
const FLIES_FOR = { ASH: 'UA', EDV: 'DL', ENY: 'AA', GJS: 'UA', JIA: 'AA', JZA: 'AC', PDT: 'AA', QXE: 'AS', ROU: 'AC', UCA: 'UA', RPA: null, SKW: null };
/** The two letters on the tickets of each airline. */
const ticketCodes = new Map([...Object.entries(CODES).flatMap(([two, airlines]) => airlines.split(' ').map((airline) => [airline, two])), ...Object.entries(FLIES_FOR)]);

export const flightCode = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

/** The airlines that fly with these two letters on the tickets, the busiest first: ['DLH', 'GEC'] for LH. */
export const airlinesOf = (two) => (Object.hasOwn(CODES, two) ? [...CODES[two].split(' '), ...Object.keys(FLIES_FOR).filter((airline) => FLIES_FOR[airline] === two)] : []);

/** A flight number the way this app writes it: "EK544" for "ek 0544". Null for anything else. */
export function flightNumber(text) {
  const [, two, number] = /^([A-Z0-9]{2})0*([1-9]\d{0,3}[A-Z]?)$/.exec(flightCode(text)) ?? [];
  return airlinesOf(two).length ? two + number : null;
}

/** Reads "EK 544", "ek0544" or "UAE544" as { airlines: ['UAE'], number: '544' }. Null for anything else. */
export function readFlight(text) {
  const [, airline, call] = /^([A-Z]{3})(\d[A-Z0-9]{0,4})$/.exec(flightCode(text)) ?? [];
  if (airline) return { airlines: [airline], number: call.replace(/^0+(?=\d+$)/, '') };
  const name = flightNumber(text);
  return name && { airlines: airlinesOf(name.slice(0, 2)), number: name.slice(2) };
}

/** The flight number for a callsign: "EK544" for UAE544. Callsigns that do not tell it, like BAW4MJ, stay as they are. */
export function flightName(callsign) {
  const [, airline, number] = /^([A-Z]{3})0*([1-9]\d{0,3})$/.exec(callsign ?? '') ?? [];
  const two = ticketCodes.get(airline);
  return two ? two + number : callsign;
}

/** Whether two names, each a flight number or a callsign, are those of the same flight. */
export const sameFlight = (a, b) => Boolean(a && b) && flightName(a) === flightName(b);

/** The callsigns that a flight number or callsign may stand for. Some airlines fill short numbers up with zeros. */
export function callsignsOf(text) {
  const { airlines = [], number = '' } = readFlight(text) ?? {};
  const ways = /\D/.test(number) ? [number] : [number, number.padStart(3, '0'), number.padStart(4, '0')];
  return [...new Set([flightCode(text), ...airlines.flatMap((airline) => ways.map((way) => airline + way))])];
}
