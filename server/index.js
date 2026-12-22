import { createApp } from './app.js';
import { sourceFromEnv } from './source.js';

const port = Number(process.env.PORT) || 5178;
createApp(sourceFromEnv(process.env, { anonymousOpenSky: true })).listen(port, '127.0.0.1', () => {
  console.log(`Flight radar is at http://localhost:${port}`);
});
