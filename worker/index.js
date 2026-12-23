import { AsyncLocalStorage } from 'node:async_hooks';
import { DurableObject } from 'cloudflare:workers';
import { handleApi } from '../server/api.js';
import { sourceFromEnv } from '../server/source.js';

const visitor = new AsyncLocalStorage();

/**
 * One shared copy of the live data for every visitor, so many viewers use up no more of the free
 * allowance than one. The Cache API would not work here: it does nothing on workers.dev addresses,
 * and elsewhere each data centre keeps its own copy.
 *
 * It asks the visitor's Worker to do the actual downloading. adsb.lol counts keyless requests by
 * address, and Durable Objects send from addresses where that allowance is usually already gone.
 */
export class FlightData extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // OpenSky does not answer requests from Cloudflare, so trying it would only add a long wait.
    this.source = sourceFromEnv(env, {
      openSky: false,
      sharedAddress: true,
      fetch: (url, { headers }) => visitor.getStore()(url, headers),
    });
  }

  async answer(url, download) {
    const { status, body } = await visitor.run(download, () => handleApi(this.source, new URL(url)));
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}

const download = (url, headers) => fetch(url, { headers, signal: AbortSignal.timeout(12_000) });

export default {
  // Static files are served before this runs, so only API calls and missing pages arrive here.
  async fetch(request, env, ctx) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    if (request.method !== 'GET') return Response.json({ error: 'Only GET is supported' }, { status: 405 });
    const answer = env.FLIGHTS.get(env.FLIGHTS.idFromName('shared')).answer(request.url, download);
    // Others may be waiting for this download, so finish it even if this visitor leaves.
    ctx.waitUntil(answer.then(() => {}, () => {}));
    return answer;
  },
};
