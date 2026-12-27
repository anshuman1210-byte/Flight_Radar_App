// Which plane will fly a scheduled flight, where it is, and what it still has to fly before. Airlines do not publish
// which plane they planned for a flight. So this goes by the flights an airline usually makes, from public/flights/,
// by the callsigns planes send, and by what the plane did in the past day. It always says how sure that is.
import { airportAt } from './airports.js';
import { minutesLeft } from './flight.js';
import { distanceNm, routeProgress } from './geo.js';
import { flightCode } from './logbook.js';
import { AT_ONCE, placeName } from './routes.js';
import { lengthText, whenThere } from './clock.js';

const WIDE = /^(A30|A310|A33|A34|A35|A38|B74|B76|B77|B78|IL96|MD11)/;
const PROPS = /^(AT[47]|DH8|SF34|SB20|D328|E120|JS[34]|L410|B190|SW4)/;
/**
 * Minutes a plane stands between landing and its next flight, at the least. Big ones take longer to empty, clean and fill.
 * Of 177 recorded stops, counted from landing to take-off, only 1 was shorter than this.
 */
export const turnOf = (type) => (WIDE.test(type) ? 75 : PROPS.test(type) ? 20 : 40);
const CRUISE = 470; // knots, for a guess at how long a flight takes: this fitted 58 recorded flights about best
const EXTRA = 20; // minutes for take-off, climb and landing
const SOON = 14 * 60; // minutes before departure from which a plane that lands may be the one
const SHORT = 150; // minutes that planes stand at most where they go straight back
const LATE = 3 * 60; // minutes after departure until which it may still be: then the flight is late
const MINUTE = 60_000;

const files = new Map();

function load(name) {
  if (!files.has(name)) {
    files.set(name, fetch(`/flights/${name}.json`).then((res) => {
      if (res.status === 404) return {}; // no flights known for this airline
      if (!res.ok) throw new Error('The list of flights could not be loaded.');
      return res.json();
    }));
    files.get(name).catch(() => files.delete(name)); // worth another try
  }
  return files.get(name);
}
export const loadCodes = () => load('codes');

const KEY = 'mine';
const OVER = 24 * 60 * MINUTE;

/** The flight the reader asked about last, as { text, registration, day, time, from, to, part, seen }. Null once its day is over. */
export function readMine(storage, now) {
  try {
    const wish = JSON.parse(storage.getItem(KEY));
    if (!wish || typeof wish.text !== 'string' || !wish.text) return null;
    return wish.day && now - Date.parse(wish.day) > 2 * OVER ? null : wish;
  } catch {
    return null;
  }
}

export function keepMine(storage, wish) {
  try {
    if (wish) storage.setItem(KEY, JSON.stringify(wish));
    else storage.removeItem(KEY);
  } catch {} // private windows may not allow saving
  return wish;
}

/** An airline's flights by number, each with the airports it calls at, from a file like { "OMDB-EGLL": "1,3" }. */
export function flightsIn(file) {
  const flights = new Map();
  for (const [way, numbers] of Object.entries(file)) {
    const stops = way.split('-');
    for (const number of numbers.split(',')) flights.set(number, stops);
  }
  return flights;
}

const networks = new Map();
export async function loadFlights(airline) {
  if (!networks.has(airline)) networks.set(airline, flightsIn(await load(airline)));
  return networks.get(airline);
}

/** The ways a registration may be written, the likeliest first: "VTJRB" is VT-JRB, "GTTNV" G-TTNV, and N123AB has no hyphen. */
export function spellings(typed) {
  if (typed.includes('-') || /^(N\d|HL\d|JA\d|UK\d)/.test(typed) || typed.length < 4) return [typed];
  const country = /^([BDFGIM][A-Z]{3,4}|B\d{4,5}|C[FGI][A-Z]{3})$/.test(typed) ? 1 : 2;
  return [`${typed.slice(0, country)}-${typed.slice(country)}`, typed];
}

/** Reads "EK 544", "ek0544" or "UAE544" as { airlines: ['UAE'], number: '544' }. Null for anything else. */
export function readFlight(text, codes) {
  const code = flightCode(text);
  const [, letters, call] = /^([A-Z]{3})(\d[A-Z0-9]{0,4})$/.exec(code) ?? [];
  if (letters) return { airlines: [letters], number: call.replace(/^0+(?=\d+$)/, '') };
  const [, two, number] = /^([A-Z0-9]{2})0*([1-9]\d{0,3}[A-Z]?)$/.exec(code) ?? [];
  return codes[two] ? { airlines: codes[two].split(' '), number } : null;
}

/** What a ticket would call a flight: "EK544" for UAE544. Callsigns with letters at the end stay as they are. */
export function flightName(callsign, codes) {
  const [, airline, number] = /^([A-Z]{3})(\d{1,4})$/.exec(callsign ?? '') ?? [];
  const two = airline && Object.keys(codes).find((code) => codes[code].split(' ').includes(airline));
  return two ? two + number : callsign;
}

/** The parts of a flight that calls at several airports. */
export const legsIn = (stops) => stops.slice(1).map((to, i) => ({ from: stops[i], to }));

/** The flights of an airline that land at an airport, as { number, from }. */
export const flightsInto = (flights, icao) => [...flights].flatMap(([number, stops]) => legsIn(stops)
  .filter(({ to }) => to === icao).map(({ from }) => ({ number, from })));

const numbersOn = (flights, from, to) => flightsInto(flights, to).filter((flight) => flight.from === from).map(({ number }) => number);

/**
 * The number under which a plane goes back after a flight, or came in before it: one more or one less. Where an airline
 * has flights with both numbers, the ones next to them in a row tell which: of 890 to 899, all pair up as 890 and 891 and
 * so on, and none is left over. Else all flights on that way do. Null where it could be either.
 */
export function returnOf(flights, number, from, to) {
  const [out, back] = [[from, to], [to, from]].map(([a, b]) => new Set(numbersOn(flights, a, b).filter((other) => /^\d+$/.test(other)).map(Number)));
  const own = Number(number);
  const near = [1, -1].filter((step) => back.has(own + step));
  if (near.length < 2) return near.length ? String(own + near[0]) : null;
  let [first, last] = [own, own];
  while (out.has(first - 1) || back.has(first - 1)) first--;
  while (out.has(last + 1) || back.has(last + 1)) last++;
  const lead = (numbers) => Math.sign(numbers.reduce((sum, other) => sum + back.has(other + 1) - back.has(other - 1), 0));
  const step = lead([...out].filter((other) => other >= first && other <= last)) || lead([...out]);
  return step ? String(own + step) : null;
}

/**
 * How well an airline's habits tell where a plane at an airport came from. In a sample of 131 stops, planes flew back the
 * way they came in 35 of 36 where the airline flies there from up to three places, in 11 of 15 where it does from under
 * a tenth of its places, and in 10 of 80 elsewhere, such as at its home airport.
 */
export function habitAt(flights, icao) {
  const from = new Set(flightsInto(flights, icao).map((flight) => flight.from)).size;
  const all = new Set([...flights.values()].flat()).size;
  if (from && from <= 3 && from * 4 <= all) return 'always';
  return from && from * 10 < all ? 'mostly' : null;
}

/** The callsigns worth asking for: the flight's own, others on the same way, and those that may bring the plane. */
export function callsignsFor(flights, { airline, number, from, to }) {
  const same = [...flights].filter(([, stops]) => legsIn(stops).some((leg) => leg.from === from.icao && leg.to === to.icao)).map(([other]) => other);
  const rank = (flight) => (flight.from === to.icao ? 0 : 1e6) + (Math.abs(Number(flight.number) - Number(number)) || 5e5);
  const into = flightsInto(flights, from.icao).sort((a, b) => rank(a) - rank(b)).map((flight) => flight.number);
  const lettered = same.filter((other) => /\D/.test(other)); // numbers are other flights, but any flight may have letters
  return [...new Set([number, ...into.slice(0, AT_ONCE - 100), ...lettered, ...into])].slice(0, AT_ONCE).map((other) => airline + other);
}

/** Whether a flight should have left so long ago that no plane is on its way to it any more. */
const isPast = ({ leaves }, now) => leaves !== null && now > leaves + LATE * MINUTE;

export const flightMinutes = (from, to) => (distanceNm(from, to) / CRUISE) * 60 + EXTRA;
const landsAt = (plane, left, now) => now + (minutesLeft(left, plane.speed) ?? (left / CRUISE) * 60 + EXTRA / 2) * MINUTE;

/** Where a plane is on its way between two airports, or null where it is not. */
function onLeg(plane, from, to, now) {
  const progress = from && to && routeProgress({ origin: from, destination: to }, plane);
  if (!progress) return null;
  const start = plane.onGround ? now : now - (progress.fraction * flightMinutes(from, to)) * MINUTE;
  if (!plane.onGround) return { from, to, state: 'flying', start, lands: landsAt(plane, progress.left, now) };
  return progress.fraction > 0.5
    ? { from, to, state: 'landed', start: now - flightMinutes(from, to) * MINUTE, lands: now }
    : { from, to, state: 'leaving', start, lands: now + (flightMinutes(from, to) + 15) * MINUTE };
}

/**
 * Finds the plane for a flight among the ones on air. The flight is { airline, number, from, to, leaves }, with airports
 * for its ends and a moment in milliseconds or null for when it leaves. `kept` is what an earlier look found: a plane
 * that has parked since then is silent, but still the one.
 * Gives { plane, how, sure, leg }, where `how` is 'own' for a plane that sends the flight's number, 'renamed' for one that
 * seems to fly it under another callsign, and 'inbound' for one that is likely to fly it next. `others` lists more that could be.
 */
export function findPlane(planes, flights, flight, byCode, now, kept = null) {
  const { airline, number, from, to, leaves } = flight;
  const into = flightsInto(flights, from.icao);
  const own = [];
  const renamed = [];
  const inbound = [];
  let another = false; // the same flight of another day
  for (const plane of planes) {
    if (!plane.callsign?.startsWith(airline)) continue;
    const call = plane.callsign.slice(3);
    const out = onLeg(plane, from, to, now);
    const isOut = out && out.state !== 'landed';
    if (call === number && out) {
      const apart = leaves === null ? 0 : Math.abs(out.start - leaves) / MINUTE;
      if (apart <= (out.state === 'leaving' ? 5 : 7) * 60) own.push({ plane, how: 'own', sure: 'certain', leg: out });
      else another = true;
    } else if (isOut && leaves !== null && /\D/.test(call) && flights.get(call)?.join('-').includes(`${from.icao}-${to.icao}`)) {
      const apart = Math.abs(out.start - leaves) / MINUTE;
      if (apart <= 60 && now > leaves - 30 * MINUTE) renamed.push({ plane, how: 'renamed', sure: 'likely', leg: out, apart });
    }
    for (const way of into) {
      if (way.number !== call) continue;
      const leg = onLeg(plane, byCode.get(way.from), from, now);
      if (leg) inbound.push({ plane, how: 'inbound', leg, number: call });
    }
  }
  if (own.length) return { ...own[0], others: [], another };
  if (renamed.length === 1) return { ...renamed[0], others: [], another };

  if (kept && !inbound.some(({ plane }) => plane.id === kept.id) && byCode.get(kept.from)) {
    const live = planes.find((plane) => plane.id === kept.id);
    const leg = { from: byCode.get(kept.from), to: from, state: 'landed', start: null, lands: kept.lands };
    if (!live || (live.onGround && distanceNm(live, from) < 8)) inbound.push({ plane: live ?? kept, how: 'inbound', leg, number: kept.callsign.slice(3) });
  }
  const habit = habitAt(flights, from.icao);
  const places = new Set(into.map((way) => way.from)).size;
  const bringer = returnOf(flights, number, from.icao, to.icao);
  const rated = inbound.flatMap((found) => {
    const back = found.leg.from.icao === to.icao;
    const pair = back && found.number === bringer;
    const near = back && Math.abs(found.number - number) === 1;
    const gap = leaves === null ? null : (leaves - found.leg.lands) / MINUTE;
    if (gap !== null && (gap < -LATE || gap > SOON)) return [];
    const turn = turnOf(found.plane.type);
    const wait = gap === null ? (found.leg.lands - now) / MINUTE / 4 : gap < turn ? (turn - gap) * 2 : Math.max(0, gap - 240) / 2;
    return [{ ...found, back, pair, near, gap, soon: gap !== null && gap < turn * 0.75, score: (back ? 0 : 300) + (pair ? 0 : near ? 60 : 120) + wait }];
  }).sort((a, b) => a.score - b.score);
  // A plane that goes back under another number is for another flight. The one for this flight may be parked and silent, or
  // not on its way yet. The same goes for planes that come too late, unless the number says that the flight waits for them.
  // The number on the other side of the flight's own is the next best, where the times fit well.
  const fits = ({ back, pair, near, number: call, gap, soon }) => pair || (near && gap !== null && !soon && gap <= SHORT)
    || ((back || places === 1) && !(bringer && /^\d+$/.test(call)) && !soon);
  const [best, second] = rated.filter(fits);
  if (!habit || !best) return { plane: null, others: rated, another };
  const clear = habit === 'always' && best.gap !== null && best.gap <= 5 * 60 && (best.pair || (!bringer && !second));
  return { ...best, sure: clear ? 'very' : 'likely', others: rated.filter((other) => other !== best), another };
}

/** The flight that usually brings the plane, for when none is on its way yet: { from, number } with a number where it is clear which. */
export function usualBringer(flights, { number, from, to }) {
  if (!habitAt(flights, from.icao)) return null;
  const into = flightsInto(flights, from.icao);
  const back = into.filter((flight) => flight.from === to.icao);
  const ways = back.length ? back : into;
  if (new Set(ways.map((flight) => flight.from)).size !== 1) return null;
  return { from: ways[0].from, number: returnOf(flights, number, from.icao, to.icao) ?? (ways.length === 1 ? ways[0].number : null) };
}

/**
 * The flights that take a plane from one airport to another, as { from, to, number }, with a number where it is clear
 * which: `after` is the flight that takes it to the first one, and `before` the reader's own, which goes to `home`.
 * An empty list when it is there already, and null when the airline does not get there with two flights.
 */
export function flightsTo(flights, at, goal, { after = null, before = null, home = null } = {}) {
  if (at === goal) return [];
  const direct = (from, to) => numbersOn(flights, from, to);
  const named = (from, to, numbers) => {
    const wanted = [from === at && after && returnOf(flights, after, to, from), to === goal && from === home && returnOf(flights, before, goal, home)]; // back to where it came from
    return { from, to, number: wanted.find((number) => numbers.includes(number)) ?? (numbers.length === 1 ? numbers[0] : null) };
  };
  const straight = direct(at, goal);
  if (straight.length) return [named(at, goal, straight)];
  const onward = new Map(); // places between the two, with how many flights the airline has there
  for (const stops of flights.values()) for (const { from, to } of legsIn(stops)) if (from === at) onward.set(to, 0);
  for (const stops of flights.values()) for (const { to } of legsIn(stops)) if (onward.has(to)) onward.set(to, onward.get(to) + 1);
  const [middle] = [...onward].sort((a, b) => b[1] - a[1]).find(([place]) => direct(place, goal).length) ?? [];
  return middle ? [named(at, middle, direct(at, middle)), named(middle, goal, direct(middle, goal))] : null;
}

/** The leg of a flight that a plane is on: flights with stops have several. */
export function legOf(plane, stops, byCode, now) {
  const legs = legsIn(stops ?? []).map(({ from, to }) => onLeg(plane, byCode.get(from), byCode.get(to), now)).filter(Boolean);
  const detour = ({ from, to }) => distanceNm(from, plane) + distanceNm(plane, to) - distanceNm(from, to);
  return legs.sort((a, b) => detour(a) - detour(b))[0] ?? null;
}

/** Both ends of a flight: an airport out of sight is taken from the flight's listed stops, where the other end agrees with them. */
function endsOf(from, to, stops, airports) {
  const at = from ? stops.indexOf(from.icao) : to ? stops.lastIndexOf(to.icao) - 1 : stops.length === 2 ? 0 : -1;
  if ((from && to) || at < 0 || at + 1 >= stops.length) return { from, to };
  const place = (code) => airports.find(({ icao }) => icao === code) ?? null;
  return { from: from ?? place(stops[at]), to: to ?? place(stops[at + 1]) };
}

/**
 * The flights a plane finished in the past day, oldest first, each as { callsign, from, to, left, landed, unseen }.
 * `stopsOf` gives the listed airports of a callsign, for the ends out of sight. An airport nobody knows is null.
 * `unseen` is true where the landing was out of sight: `landed` is then the time the plane was last seen on that flight.
 */
export function flownOf(track, airports, flying, stopsOf = () => []) {
  const { path = [], callsign = '', earlier = [] } = track ?? {};
  return [...earlier, ...(path.length ? [{ callsign, path, last: true }] : [])].flatMap(({ callsign: call, path: points, last }) => {
    const [first, end] = [points[0], points.at(-1)];
    let [start, to] = [first, end].map((point) => airportAt(airports, point));
    // Seen only close to one airport: the ground tells whether it left there or landed.
    if (start && start === to && first.onGround !== end.onGround) [start, to] = end.onGround ? [null, to] : [start, null];
    const air = points.filter((p) => !p.onGround);
    const over = !last || (to && (end.onGround || !flying));
    return air.length && over ? [{ callsign: call, ...endsOf(start, to, stopsOf(call) || [], airports), left: first.time * 1000, landed: air.at(-1).time * 1000, unseen: !to }] : [];
  });
}

/**
 * Everything about the plane at one moment: where it is, and the flights it did and still has to do.
 * `live` is the plane as it is on air now, or null, and `leg` the leg it is on, where known.
 * `over` says that it flew the reader's flight already, `missed` that the time for that is over and it did not, and
 * `moved` that it left the airport where it was remembered to be parked.
 */
export function planFor({ flight, flights, live, leg, how, track, airports, now }) {
  const flying = Boolean(live && !live.onGround);
  const flown = flownOf(track, airports, flying, (callsign) => callsign?.startsWith(flight.airline) && flights.get(callsign.slice(3)));
  const asked = ({ callsign, left }) => callsign === flight.airline + flight.number && Math.abs(left - flight.leaves) < 5 * 60 * MINUTE;
  const over = flight.leaves !== null && flown.some(asked);
  const done = over ? flown.slice(0, flown.findLastIndex(asked) + 1) : flown;
  const last = track?.path?.at(-1) ?? null;
  const spot = live ?? last;
  const here = flying || !spot ? null : airportAt(airports, spot);
  const own = over || how === 'own' || how === 'renamed';
  const missed = !own && isPast(flight, now);
  const current = flying || leg?.state === 'leaving' ? leg : null;
  // A plane remembered from an earlier look may have flown on since.
  const moved = !live && leg?.state === 'landed' && Boolean(last) && !last.onGround && last.time * 1000 > leg.lands + 30 * MINUTE;
  const parked = here ?? (leg?.state === 'landed' && !moved ? leg.to : null);
  const at = current?.to ?? parked;
  const names = { after: live?.callsign?.slice(3), before: flight.number, home: flight.to.icao };
  const next = own || missed ? [] : at ? flightsTo(flights, at.icao, flight.from.icao, names) : null;
  const turn = turnOf(live?.type ?? track?.type);
  let ready = current ? current.lands + turn * MINUTE : parked ? Math.max(now, (done.at(-1)?.landed ?? now) + turn * MINUTE) : null;
  const byCode = new Map(airports.map((airport) => [airport.icao, airport]));
  if (!next || own || missed) ready = null;
  else for (const { from, to } of next) ready += (flightMinutes(byCode.get(from), byCode.get(to)) + turn) * MINUTE;
  return { done, current, flying, here: parked, onGround: Boolean(live?.onGround), seen: live ? now : last && last.time * 1000, next, ready, own, over, missed, moved: moved || Boolean(!live && leg?.state === 'landed' && here && here !== leg.to) };
}

const cityOf = (airport) => placeName([airport]);
const roundly = (minutes) => Math.max(5, Math.round(minutes / 5) * 5);

/** Where the plane is, in a sentence. */
export function whereIsText(name, { current, flying, here, onGround, done, seen }, callsign, now) {
  if (current?.state === 'leaving') return `${name} is on the ground at ${cityOf(current.from)}, about to leave for ${cityOf(current.to)}.`;
  if (current) return `${name} is flying from ${cityOf(current.from)} to ${cityOf(current.to)} as ${callsign}. It lands about ${whenThere(current.to.zone, Math.round(current.lands / 5 / MINUTE) * 5 * MINUTE, now)} there.`;
  if (flying) return `${name} is in the air${callsign ? ` as ${callsign}` : ''}. Where it is going is not known.`;
  if (here) {
    const landed = done.at(-1);
    return `${name} is on the ground at ${cityOf(here)}${landed?.to === here ? `. It landed there at ${whenThere(here.zone, landed.landed, now)}` : ''}.`;
  }
  if (onGround) return `${name} is on the ground, away from any airport in the list.`;
  return seen ? `${name} was last seen ${lengthText(roundly((now - seen) / MINUTE))} ago, in the air. It has landed since, or is out of reach of the receivers.` : `${name} was not seen in the past day.`;
}

/** How sure it is that this is the plane, and why. */
export function sureText({ how, sure, over }, { name, from }, airline, habit) {
  if (over) return `This plane flew ${name}.`;
  if (how === 'own') return `This is your flight: the plane sends the number of ${name}.`;
  if (how === 'renamed') return `Probably your flight, under another callsign: it left ${cityOf(from)} at the right time on the right way.`;
  if (how === 'typed') return 'This is the plane you entered. Airlines sometimes change planes at the last moment.';
  const why = `Planes of ${airline} ${habit === 'always' ? 'nearly always' : 'mostly'} fly back from ${cityOf(from)} to where they came from.`;
  return `${sure === 'very' ? 'Very likely' : 'Probably'} your plane. ${why}`;
}

const ROOM = 5 * 60 * MINUTE; // enough time for the plane to do another flight or two

/** How many flights the plane has to finish before the reader's. */
export function countText({ current, flying, here, next, ready, own, over, missed }, { name, leaves }) {
  if (missed) return `${name} should have left already`;
  if (own) return current && !over ? 'No flights left before yours' : 'Your flight has landed';
  if (!next || (flying && !current)) return 'Which flights come before yours is not known';
  const left = (current ? 1 : 0) + next.length;
  const more = leaves !== null && leaves - ready > ROOM;
  if (!left) return more ? `At ${cityOf(here)} already, with time for other flights before yours` : 'No flights left before yours';
  return `${more ? 'At least ' : ''}${left} ${left === 1 ? 'flight' : 'flights'} to finish before yours`;
}

/** Whether the plane can be there in time. Empty when that cannot be told. */
export function readyText({ ready, own, here, next }, { from, leaves }, now) {
  if (own || ready === null) return '';
  if (leaves !== null && here?.icao === from.icao && !next.length && ready <= leaves && leaves - ready <= ROOM) return 'It is there in time for your flight.';
  const at = Math.round(ready / 5 / MINUTE) * 5 * MINUTE;
  const start = `At the earliest it is ready for your flight about ${whenThere(from.zone, at, now)}`;
  if (leaves === null) return `${start}.`;
  const spare = Math.round((leaves - at) / MINUTE);
  if (spare >= 0) return `${start}${spare ? `, ${lengthText(spare)} before you leave` : ', just as you leave'}.${leaves - at > ROOM ? ' It may do other flights in between.' : ''}`;
  return `${start}, ${lengthText(-spare)} after you should leave. Your flight may be late.`;
}

/** Why there is no plane to show, and what to do. */
export function noneText({ name, airline: letters, from, leaves }, airline, bringer, byCode, codes, now) {
  if (leaves !== null && now > leaves) {
    return `${name} should have left at ${whenThere(from.zone, leaves, now)}. No plane is seen flying it now. It may be late, out of reach of the receivers, or have landed already.`;
  }
  if (!bringer) {
    return `It is not known yet which plane ${name} gets. Planes of ${airline} come to ${cityOf(from)} from different places, and airlines do not publish their plans. If the airline's app shows the registration, enter it above. Otherwise look again shortly before you leave: planes send their flight number from about when they leave the gate.`;
  }
  const start = byCode.get(bringer.from);
  const flight = bringer.number ? `as ${flightName(letters + bringer.number, codes)} from ${cityOf(start)}` : `from ${cityOf(start)}`;
  const coming = `The plane most likely comes ${flight}, but none is seen on its way now.`;
  if (leaves === null) return `${coming} Enter when you leave to see when it should start.`;
  const by = leaves - (turnOf(null) + flightMinutes(start, from)) * MINUTE; // no plane yet, so no type
  return now < by
    ? `${coming} To be on time it has to leave ${cityOf(start)} by about ${whenThere(start.zone, Math.round(by / 5 / MINUTE) * 5 * MINUTE, now)} there. Look again after that.`
    : `${coming} It may be out of reach of the receivers, or have landed at ${cityOf(from)} already: parked planes switch off their signal.`;
}
