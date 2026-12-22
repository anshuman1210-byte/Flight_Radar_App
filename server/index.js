import { createApp } from './app.js';
import { createOpenSky } from './opensky.js';

const { OPENSKY_CLIENT_ID, OPENSKY_CLIENT_SECRET, PORT } = process.env;
const port = Number(PORT) || 5178;
const source = createOpenSky({ clientId: OPENSKY_CLIENT_ID, clientSecret: OPENSKY_CLIENT_SECRET });

createApp(source).listen(port, '127.0.0.1', () => {
  const account = OPENSKY_CLIENT_ID && OPENSKY_CLIENT_SECRET ? 'your OpenSky account' : 'anonymous OpenSky access';
  console.log(`Flight radar is at http://localhost:${port} using ${account}`);
});
