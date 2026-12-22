# Flight radar

A live flight map using data from [The OpenSky Network](https://opensky-network.org).

## Run it

Needs Node 22.9 or newer.

```bash
npm install
npm start
```

Then open http://localhost:5178. Run `npm test` for the tests.

## Raise the daily limit

OpenSky gives anonymous users 400 credits a day. Each refresh costs 1 to 4, depending on how much of the
world is in view, so a map left open lasts roughly one to two hours. A free account gives 4,000 credits:

1. Create an API client on your OpenSky account page.
2. Copy `.env.example` to `.env` and fill in the client ID and secret.
3. Restart the app.

`.env` is ignored by Git. The credentials stay on the server and never reach the browser.

## How it fits together

- `server/opensky.js`: the data source, with sign-in, caching and limit handling. Another provider only needs the same `getAircraft` and `getTrack` methods.
- `server/app.js`: the web server and its two endpoints, `/api/aircraft` and `/api/track`.
- `public/flight.js`: position estimates, units and search.
- `public/main.js`: the map and interface.

Between updates, planes move along their last reported heading and speed for up to a minute.
Their positions are estimates. Do not use this app for navigation.

OpenSky's live data has no routes or aircraft models. Check its terms before any commercial use.
