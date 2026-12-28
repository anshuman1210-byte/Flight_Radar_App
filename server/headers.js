// What browsers may do on the app's pages. The local server sends these with every file, and scripts/build.js writes them
// down for Cloudflare. If any text from outside ever got into the page as code, the browser would refuse to run it.

/** Where the page gets its map, pictures and facts from. Anything not on this list is blocked. */
const SERVICES = [
  'https://tiles.openfreemap.org', // the map
  'https://api.adsbdb.com', // routes and aircraft
  'https://api.planespotters.net', // photos
  'https://api.open-meteo.com', // winds
  'https://api.rainviewer.com', 'https://tilecache.rainviewer.com', // rain
  'https://view.eumetsat.int', // clouds
  'https://tiles.maps.eox.at', // satellite photos
  'https://tiles.arcgis.com', // charts
  'https://s3.amazonaws.com/elevation-tiles-prod/', // ground heights
];

const RULES = {
  'default-src': ["'none'"],
  'script-src': ["'self'"],
  'worker-src': ["'self'"],
  'style-src': ["'self'"],
  'font-src': ["'self'"],
  'manifest-src': ["'self'"],
  'connect-src': ["'self'", ...SERVICES],
  'img-src': ["'self'", 'data:', 'blob:', 'https://*.plnspttrs.net'], // the last is where Planespotters keeps its photos
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
};

export const HEADERS = {
  'Content-Security-Policy': Object.entries(RULES).map(([rule, sources]) => [rule, ...sources].join(' ')).join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin', // other websites learn the address of this one, never what is open in it
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000', // browsers ignore this on a local copy, which has no https
};

/** The same as a file in the way Cloudflare reads it. */
export const headersFile = () => `/*\n${Object.entries(HEADERS).map(([name, value]) => `  ${name}: ${value}\n`).join('')}`;
