// Flight numbers, as on tickets and airport screens, and the callsigns that planes send: LH573 flies as DLH573.
import { CODES } from './codes.js';
import { NUMBERS, SEASON_END, WAYS } from './numbers.js';

/** Airlines that fly for a big one, with its flight numbers: ENY3456 is AA3456 on tickets. */
export const FLIES_FOR = {
  ANE: 'IB', ASH: 'UA', CFE: 'BA', EDV: 'DL', ENY: 'AA', GJS: 'UA', HOP: 'AF', IBS: 'IB', JIA: 'AA', JZA: 'AC', KLC: 'KL', PDT: 'AA', QXE: 'AS', ROU: 'AC', UCA: 'UA',
};
/**
 * SkyWest and Republic fly for several airlines, each with flight numbers of its own, from one to another. These are from
 * all flights that the US Bureau of Transportation Statistics lists for September and October 2026.
 */
const SHARED = {
  SKW: [[3001, 3499, 'AS'], [3500, 4473, 'DL'], [4628, 4809, 'UA'], [4810, 5014, 'AA'], [5015, 6079, 'UA'], [6185, 6519, 'AA']],
  RPA: [[3286, 3719, 'UA'], [4335, 4809, 'AA'], [5590, 5865, 'DL']],
};
/** The digits in the callsigns of Wizz Air and Sunclass are not their flight numbers: WZZ668 flies W62034. */
const OTHER_DIGITS = new Set(['VKG', 'WMT', 'WUK', 'WZZ']);
/** Jazz and BA CityFlyer shorten some of theirs: JZA725 is not AC725, which Air Canada flies itself. */
const SHORTENED = new Set(['CFE', 'JZA']);

const ticketCodes = new Map([...Object.entries(CODES).flatMap(([two, airlines]) => airlines.split(' ').map((airline) => [airline, two])), ...Object.entries(FLIES_FOR)]);

const names = new Map(Object.entries(NUMBERS));
const callsigns = new Map([...names].map(([callsign, name]) => [name, callsign]));
/** Looks in the list of known numbers, for as long as it counts. */
const listed = (list, key) => (Date.now() < Date.parse(SEASON_END) ? list.get(key) : undefined);

export const flightCode = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

/** The airlines that fly with these two letters on the tickets, the busiest first: ['DLH', 'GEC'] for LH. */
export const airlinesOf = (two) => (Object.hasOwn(CODES, two) ? [...CODES[two].split(' '), ...Object.keys(FLIES_FOR).filter((airline) => FLIES_FOR[airline] === two)] : []);

/** A flight number the way this app writes it: "EK544" for "ek 0544". Null for anything else. */
export function flightNumber(text) {
  const [, two, number] = /^([A-Z0-9]{2})0*([1-9]\d{0,3}[A-Z]?)$/.exec(flightCode(text)) ?? [];
  return airlinesOf(two).length ? two + number : null;
}

/** The flight number that the digits of a callsign tell: "EK544" for UAE544. Undefined where they do not. */
function toldNumber(callsign) {
  const [, airline, number] = /^([A-Z]{3})0*([1-9]\d{0,3})$/.exec(callsign ?? '') ?? [];
  if (!airline || OTHER_DIGITS.has(airline) || (SHORTENED.has(airline) && number.length < 4)) return undefined;
  const two = SHARED[airline] ? SHARED[airline].find(([from, to]) => number >= from && number <= to)?.[2] : ticketCodes.get(airline);
  return two && two + number;
}
export const tellsNumber = (callsign) => Boolean(toldNumber(callsign));

/** The flight number for a callsign, or the callsign itself where nobody knows it, like BAW4MJ. */
export const flightName = (callsign) => listed(names, callsign) ?? toldNumber(callsign) ?? callsign;

/**
 * What tells a flight from the others of its airline: "544" for UAE0544, "21" for ETD7MF as that is EY21, and "4MJ" for BAW4MJ.
 * For WZZ668 it stays "668", as 2034 could be the callsign of another flight there.
 */
export function numberIn(callsign) {
  const name = OTHER_DIGITS.has(callsign.slice(0, 3)) ? undefined : listed(names, callsign);
  return name?.slice(2) ?? callsign.slice(3).replace(/^0+(?=\d+$)/, '');
}

/** The callsigns that an airline may use for a number, the likeliest first: ['ETD7MF', 'ETD21'] for 21 of Etihad. */
export function callsignsWith(airline, number) {
  const known = OTHER_DIGITS.has(airline) ? undefined : listed(callsigns, ticketCodes.get(airline) + number);
  return [...(known?.startsWith(airline) ? [known] : []), airline + number];
}

/** An airline's callsigns with a known number, as { code, number, stops }, with the airports where the list of flights has them wrong. */
export const knownOf = (airline) => [...names].filter(([callsign]) => callsign.startsWith(airline) && listed(names, callsign))
  .map(([callsign]) => ({ code: callsign.slice(3), number: numberIn(callsign), stops: WAYS[callsign]?.split('-') }));

/** Reads "EK 544", "ek0544" or "UAE544" as { airlines: ['UAE'], number: '544' }. Null for anything else. */
export function readFlight(text) {
  const name = flightNumber(text);
  const callsign = listed(callsigns, name) ?? flightCode(text);
  if (/^[A-Z]{3}\d[A-Z0-9]{0,4}$/.test(callsign)) return { airlines: [callsign.slice(0, 3)], number: numberIn(callsign) };
  if (!name) return null;
  const [two, number] = [name.slice(0, 2), name.slice(2)];
  const airlines = [...airlinesOf(two), ...Object.keys(SHARED)].filter((airline) => toldNumber(airline + parseInt(number, 10)) === two + parseInt(number, 10));
  return airlines.length ? { airlines, number } : null;
}

/** Whether two names, each a flight number or a callsign, are those of the same flight. */
export const sameFlight = (a, b) => Boolean(a && b) && flightName(a) === flightName(b);

/** The callsigns that a flight number or callsign may stand for. Some airlines fill short numbers up with zeros. */
export function callsignsOf(text) {
  const { airlines = [], number = '' } = readFlight(text) ?? {};
  const ways = /\D/.test(number) ? [number] : [number, number.padStart(3, '0'), number.padStart(4, '0')];
  return [...new Set([flightCode(text), ...airlines.flatMap((airline) => [...callsignsWith(airline, number), ...ways.map((way) => airline + way)])])];
}
