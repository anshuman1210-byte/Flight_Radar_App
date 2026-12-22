import { DurableObject } from 'cloudflare:workers';
import { handleApi } from '../server/api.js';
import { sourceFromEnv } from '../server/source.js';

/**
 * One shared copy of the live data for every visitor, so many viewers use up no more of the free
 * allowance than one. The Cache API would not work here: it does nothing on workers.dev addresses,
 * and elsewhere each data centre keeps its own copy.
 */
export class FlightData extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // OpenSky limits its live data to research and non-commercial use, so a public site
    // only uses it when the owner has added their own OpenSky credentials.
    this.source = sourceFromEnv(env, { anonymousOpenSky: false });
  }

  async fetch(request) {
    const { status, body } = await handleApi(this.source, new URL(request.url));
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}

export default {
  // Static files are served before this runs, so only API calls and missing pages arrive here.
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    if (request.method !== 'GET') return Response.json({ error: 'Only GET is supported' }, { status: 405 });
    return env.FLIGHTS.get(env.FLIGHTS.idFromName('shared')).fetch(request);
  },
};
