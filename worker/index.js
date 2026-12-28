import { AsyncLocalStorage } from 'node:async_hooks';
import { DurableObject } from 'cloudflare:workers';
import { handleApi } from '../server/api.js';
import { createLimits, isOwn, visitorOf } from '../server/guard.js';
import { sourceFromEnv } from '../server/source.js';

const visit = new AsyncLocalStorage();

const reply = ({ status, body }) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' },
});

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
    this.limits = createLimits();
    // OpenSky does not answer requests from Cloudflare, so trying it would only add a long wait.
    this.source = sourceFromEnv(env, {
      openSky: false,
      sharedAddress: true,
      fetch: (url, { headers, redirect }) => visit.getStore()(url, headers, redirect),
    });
  }

  async answer(url, download, visitor) {
    const wait = this.limits.start(visitor);
    if (wait) return reply({ status: 429, body: { error: 'Too many requests from your connection.', retryAfter: wait } });
    let downloads = 0;
    const counted = (...request) => {
      downloads++;
      return download(...request);
    };
    try {
      return reply(await visit.run(counted, () => handleApi(this.source, new URL(url))));
    } finally {
      this.limits.finish(visitor, downloads);
    }
  }
}

const download = (url, headers, redirect = 'follow') => fetch(url, { headers, redirect, signal: AbortSignal.timeout(12_000) });

export default {
  // Static files are served before this runs, so only API calls and missing pages arrive here.
  async fetch(request, env, ctx) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    if (request.method !== 'GET') return reply({ status: 405, body: { error: 'Only GET is supported' } });
    if (!isOwn(request.headers.get('Sec-Fetch-Site'))) return reply({ status: 403, body: { error: 'Other websites cannot use this data.' } });
    const visitor = visitorOf(request.headers.get('CF-Connecting-IP'));
    const answer = env.FLIGHTS.get(env.FLIGHTS.idFromName('shared')).answer(request.url, download, visitor);
    // Others may be waiting for this download, so finish it even if this visitor leaves.
    ctx.waitUntil(answer.then(() => {}, () => {}));
    return answer;
  },
};
