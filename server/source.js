// Combines the free providers. adsb.lol answers views up to 250 nm around the centre; OpenSky,
// when it is switched on, answers wider views and steps in when adsb.lol is unavailable.
import { searchAircraft } from '../public/flight.js';
import { callsignsOf } from '../public/flightnumbers.js';
import { circleFor } from '../public/geo.js';
import { createAdsbLol } from './adsblol.js';
import { createFaa } from './faa.js';
import { createOpenSky } from './opensky.js';
import { createStorms } from './storms.js';
import { createForecasts } from './forecast.js';
import { createWeather } from './weather.js';

const WORLD = { south: -90, west: -180, north: 90, east: 180 };

/** The failure that clears soonest is the one worth telling people about. */
const soonest = (errors) => errors.sort((a, b) => (a.retryAfter ?? 0) - (b.retryAfter ?? 0))[0];

export function createSource({ near, wide }) {
  return {
    async getAircraft(view) {
      const order = wide && circleFor(view).partial ? [wide, near] : [near, wide];
      const errors = [];
      for (const provider of order.filter(Boolean)) {
        try {
          return await provider.getAircraft(view);
        } catch (error) {
          if (!error.status) throw error;
          errors.push(error);
        }
      }
      throw soonest(errors);
    },

    /** adsb.lol knows a plane's whole day. OpenSky, where it can be used, knows only the flight it is on. */
    async getTrack(id) {
      try {
        const track = await near.getTrack(id);
        if (track.path.length || !wide) return track;
      } catch (error) {
        if (!error.status || !wide) throw error;
      }
      return wide.getTrack(id);
    },

    getWorld: (list) => near.getWorld(list),
    getPlanes: (ids) => near.getPlanes(ids),
    getRegistered: (registration) => near.getRegistered(registration),
    getFlights: (callsigns) => near.getFlights(callsigns),

    /** Look for the exact flight number or callsign first, then for partial matches where OpenSky is available. */
    async search(query) {
      const errors = [];
      try {
        const aircraft = await near.findCallsigns(callsignsOf(query));
        if (aircraft.length) return { aircraft };
      } catch (error) {
        if (!error.status) throw error;
        errors.push(error);
      }
      try {
        if (wide) return { aircraft: searchAircraft((await wide.getAircraft(WORLD)).aircraft, query).slice(0, 20) };
      } catch (error) {
        if (!error.status) throw error;
        errors.push(error);
      }
      if (errors.length > (wide ? 1 : 0)) throw soonest(errors);
      return { aircraft: [], exactOnly: true };
    },
  };
}

export function sourceFromEnv(env, { openSky, sharedAddress, fetch }) {
  const { ADSBLOL_API_KEY: apiKey, OPENSKY_CLIENT_ID: clientId, OPENSKY_CLIENT_SECRET: clientSecret } = env;
  return {
    ...createSource({
      near: createAdsbLol({ apiKey, sharedAddress, fetch }),
      wide: openSky ? createOpenSky({ clientId, clientSecret }) : null,
    }),
    ...createWeather({ fetch }),
    ...createForecasts({ fetch }),
    ...createFaa({ fetch }),
    ...createStorms({ fetch }),
  };
}
