// Extra facts about one plane, looked up only when someone selects it. Both services allow
// calls straight from the browser. Answers are kept in memory for this visit and never stored.
const answers = new Map();

function lookUp(url) {
  if (!answers.has(url)) {
    const answer = fetch(url, { signal: AbortSignal.timeout(10_000) })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => {
        answers.delete(url); // a network failure is worth retrying next time
        return null;
      });
    answers.set(url, answer);
  }
  return answers.get(url);
}

const airport = (a) => ({
  code: a.iata_code || a.icao_code,
  city: a.municipality || a.name,
  lat: a.latitude,
  lon: a.longitude,
});

/** The usual route for a callsign, from adsbdb. */
export async function findRoute(callsign) {
  if (!/^[A-Z]{3}[0-9A-Z]+$/.test(callsign)) return null; // only airlines have scheduled routes
  const found = (await lookUp(`https://api.adsbdb.com/v0/callsign/${callsign}`))?.response?.flightroute;
  if (!found?.origin || !found?.destination) return null;
  return { airline: found.airline?.name ?? null, origin: airport(found.origin), destination: airport(found.destination) };
}

/** The aircraft's full model name and registration, from adsbdb. */
export async function findAircraft(id) {
  if (!/^[0-9a-f]{6}$/.test(id)) return null;
  const found = (await lookUp(`https://api.adsbdb.com/v0/aircraft/${id}`))?.response?.aircraft;
  return found ? { model: `${found.manufacturer} ${found.type}`, registration: found.registration } : null;
}

/** The aircraft with this registration, from adsbdb. */
export async function findRegistered(registration) {
  if (!/^[A-Z0-9-]{2,10}$/.test(registration)) return null;
  const found = (await lookUp(`https://api.adsbdb.com/v0/aircraft/${registration}`))?.response?.aircraft;
  return found?.mode_s ? { id: found.mode_s.toLowerCase(), registration: found.registration, model: `${found.manufacturer} ${found.type}` } : null;
}

// Where Planespotters keeps its pictures and its pages. An answer that leads anywhere else is not used.
const PICTURES = /^https:\/\/([a-z0-9-]+\.)*plnspttrs\.net\//;
const PAGES = /^https:\/\/([a-z0-9-]+\.)*planespotters\.net\//;

/** A photo from Planespotters, always with its photographer and a link to the original. */
export async function findPhoto(id) {
  if (!/^[0-9a-f]{6}$/.test(id)) return null;
  const [found] = (await lookUp(`https://api.planespotters.net/pub/photos/hex/${id}`))?.photos ?? [];
  const src = found?.thumbnail_large?.src;
  const link = found?.link;
  return PICTURES.test(src) && PAGES.test(link) && found.photographer ? { src, link, photographer: found.photographer } : null;
}
