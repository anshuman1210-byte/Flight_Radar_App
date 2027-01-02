# Planes Aloft

A live flight map that costs nothing to run. It needs no accounts, API keys or paid services.

- Live aircraft worldwide, moving smoothly between updates
- Planes drawn like their type: about 100 shapes for the commonest aircraft, from an Airbus A380 to a Cessna 172
- The Earth as a globe or a flat map
- Altitude, speed, heading, squawk, registration and aircraft model
- Usual route with progress, the landing time on the clocks there, the whole path flown so far coloured by height, and a photo
- A card that says what a plane or an airport is when the mouse points at it
- Lists that show where things are: point at a flight, an airline, an aircraft type or an airport in one, and it gets a ring on the map
- One button that fits a flight's whole route on the map
- A picture of a flight to send to others, with the map, route, height, speed and time
- On phones, panels that fold to one bar with a tap or a swipe, so that the map shows
- A way back to the open flight or airport once it is off the map, with an arrow that shows where it is
- Up to four flights compared, on the map and in shared graphs
- Earlier flights that day by the same plane, each drawn on the map when picked
- A rough estimate of the turbulence on the next three hours of a flight's route
- Planes that fly in circles, like when they wait to land, with how often they went round
- Landings that were broken off, in the panels of the flight and the airport
- Sunrise and sunset for the people on board, and the side to look out of
- What a plane's instruments say: the height the pilots have set, airspeed and Mach number
- Wind and temperature around a flight, measured by the plane where it sends them, and how much the wind helps or slows it
- Flight numbers as on tickets, like LH573, on the map and in every list. The callsign DLH573 is in the flight's panel, and can be searched for or shown on the map too
- Search by flight number, callsign or airport, with the airline and aircraft of each find and arrow keys to pick one, and a follow mode
- Flights in the air between two airports or cities
- Distances between places, airports and planes, with the direction and how long an airliner takes
- Distance rings around an airport, a flight or the middle of the map
- Airports with their local time, sunrise and sunset, weather, the forecast for the next day with visibility and cloud height, the runways in use, radio frequencies, and the planes landing, leaving and on the ground
- Gates, taxiways and runway names when zoomed in on an airport, and the gate or taxiway of planes on the ground at any zoom
- Airports coloured by how good their weather is for landing
- 3D view from a plane, over real mountains and satellite photos
- Graphs of a flight's height and speed, with the ground below it
- Download of a flight's path for Google Earth or a spreadsheet
- Replay of the last hour this page has seen
- Satellite photos, clouds, rain radar, weather warnings for pilots, and shading where it is night
- What pilots report about turbulence and ice in the last two hours, mostly over North America
- Areas where ice and turbulence are forecast over the United States
- Winds at six heights where airliners climb and cruise, and tropical storms with their forecast path
- Save flights and airports, and copy a link that opens one
- The flights and airports opened lately, in the search box before anything is typed. The list stays in your browser and can be cleared
- Where is my plane? Enter a flight you will take to see which plane is likely to fly it, where that is now, and what it has to fly before
- A logbook of the flights you have taken, with totals, a globe that shows them all, and a picture of it to send to others. It stays in your browser, and a file moves it to another device
- Parts of the map kept as places, with a link to each
- Full-screen boards for a screen on the wall: an airport's flights, touring the airports you saved, or one flight
  after another from the ones you saved or compare
- A small live map to put on another website
- Alerts when a plane nearby sends an emergency code or a saved flight is in the air, and for any airline, type or registration you choose. They can also come as notifications
- Alerts for planes that circle and landings that are broken off nearby, while the page is open
- Summary of the busiest airlines and commonest aircraft in view, with the highest and fastest flights
- Lists from around the world: emergency codes, military aircraft, and rare types like the Airbus A380
- A surprise flight from anywhere in the world
- Planes in the sky near you, with where to look for them
- Map of where planes report trouble with GPS
- The control areas whose controllers guide the planes, radio beacons, and the day's tracks over the North Atlantic
- Delays and closures at airports in the United States
- The FAA's aeronautical charts of the United States: high-altitude routes, low-altitude routes and visual flying
- Choice of labels next to each plane
- Place names on the map in 24 languages. The rest of the page is in English
- Light or dark colours, or the same as the device
- Filters for airline, aircraft type, registration, kind, altitude and speed
- A key of the heights that counts the planes at each, and takes them off the map with a tap
- Feet and knots, or metres and km/h
- Keyboard shortcuts: press ? for the list
- Can be installed as an app on phones and computers

## Where things are

- The box at the top left has the search and the tools. A tool opens in place of the list, and its name leads back. On
  phones, the tools are one row to swipe through, and "All tools" shows them together.
- "Map layers" at the bottom right switches airports, weather, airspace and more on or off. "Settings" has the labels,
  place names, units and colours, and leads to "About, privacy and problems". That page says what the app is not for, what
  it knows about its visitors, which services their browsers ask, and how to report a problem.
- The shape of a plane on the map shows its type. `public/planes.js` works it out from the length, wingspan, engines and tail
  of the real plane. Small planes are drawn larger than they are. Planes of an unknown or rare type get a plain airliner,
  light aircraft or helicopter.
- The panel of a flight or an airport shows the main facts. "More details" adds the wind, graphs and earlier flights, or
  the runways, forecast and radio frequencies. The app remembers which you prefer.

## Run it on your computer

Needs Node 22.19 or newer.

```bash
npm install
npm start
```

Then open http://localhost:5178. Run `npm test` for the tests.

## Install it as an app

In Chrome and Edge, use "Install as an app" in the settings. On an iPhone or iPad, open the online version in
Safari, then use Share and "Add to Home Screen". The app opens without a connection too, but planes need one.

Installing needs `localhost` or an `https` address, so for a phone, put the map online first.

## Put it online for free

The Cloudflare Worker version runs on Cloudflare's free plan, which stops serving at its daily limits
instead of charging. Try it locally first with `npm run dev:cloud`. To publish it:

```bash
npx wrangler login
npm run deploy
```

The address is made of the `name` in `wrangler.jsonc` and the name of your Cloudflare account, like
`flight-radar.planesaloft.workers.dev`. To change the second part, open "Workers & Pages" in Cloudflare and use
"Change" next to "Your subdomain". Another `name` makes a new Worker, which needs the key again. A shared link shows a
title and a picture, and chats need the whole address for those, so change it in `public/index.html` too.

The online version works without a key, but adsb.lol then counts requests by address. Cloudflare's outgoing
addresses are shared with other projects, so the allowance can run out, often later in the day (it resets
at midnight UTC). A key of your own avoids that: ask for one at https://www.adsb.lol/request. It is free and
allows 1,000 requests a day. The instant anonymous keys do not help, because adsb.lol refuses them from
Cloudflare.

Then run this and paste the key when asked. It checks the key before saving it, and works for renewals
too. If adsb.lol refuses a key, the site carries on without it:

```bash
npm run set-key
```

On a Mac, you can copy the key and run `npm run set-key -- --copied` instead of pasting it. adsb.lol shows
the whole key only in the examples under "how to use it" on https://www.adsb.lol/portal. Copying a whole
example is fine either way, because the command finds the key in it.

Everyone who opens the online version shares one allowance. To keep one visitor from using it all up, each can
cause up to 60 new downloads at once and then one more every 6 seconds. Answers that the site already has do not
count, so people looking at the same area share them. Other websites cannot ask for the data at all. Addresses of
visitors are only counted in memory, never saved.

The online version cannot use OpenSky, which does not answer requests from Cloudflare. So online, views
wider than 250 nautical miles only show planes near the middle, and worldwide search needs the full
flight number or callsign.

Selecting a plane takes one or two of the day's requests for its path, and a worldwide list takes one or two
more. Compared flights that are outside the map take up to one request a minute together. Answers are shared between visitors for a few minutes. When fewer than 100 requests are left for the
day, only the live map may use them.

Some things are worked out from what planes send while the page is open, so they fill in over the first
minutes: the runways in use, planes that fly in circles, and trouble with GPS. The GPS map needs adsb.lol, so on your computer it stays
empty in views so wide that OpenSky answers. Your location, if you share it for the planes near you, stays
in your browser. The map moves there, so the server is asked for planes in that area.

Alerts for an airline, type or registration look at the planes the page has loaded, so they need the page open
and the map on the right area. Your list stays in your browser.

Notifications need the page open too, in another tab or behind other windows. The page then looks for new planes
every 5 minutes, for up to 6 hours, because every look takes one of the day's requests unless someone else just
asked for the same area. Phones and computers may put a page to sleep sooner. On an iPhone or iPad they only work
in the installed app.

## Put a small map on another website

Move the map to the part you want, then open "Saved places" and use "Copy website code". Paste the code into the
page. It keeps the colours, units and language of place names you picked, and the map has a link to the full one.

The code can also open a flight or an airport: replace the part after `#` with `airport=VOMM` or `flight=SWR1`.
Use the code from the online version, because an address with `localhost` only works on your own computer.

The small map keeps nothing in the visitor's browser. It asks for planes once a minute, and only while it can be seen.
Every request counts towards the same daily allowance as your own map, so it suits a small website. The full-screen
board also asks once a minute. Left on all day it would need 1,440 requests, more than the 1,000 a day that a key
allows, so close it when nobody is watching. A board of flights can take up to four requests a minute, because each
flight has to be found and has a path of its own.

Other websites can only show this small map. If one tries to show the full page inside its own, it gets the small map too.

## Find flights between two airports

The list has the usual flights for a pair of airports, and the app then asks adsb.lol which of them are in the air. That
takes one request for every 400 flights. adsb.lol only knows planes that a volunteer's receiver can hear, so flights over
oceans and thinly covered countries can be missing.

## Find the plane for a flight you will take

Open "Where is my plane?" and enter the flight, like EK544 or UAE544. With the time you leave, the app can also tell
whether the plane can be there in time. It looks for the plane in this order:

1. A plane that already sends your flight's number. That is certain.
2. The plane whose registration you entered. Some airlines show it in their app a few hours before.
3. A plane on its way to your airport that is likely to fly your flight next, going by where the airline flies and which
   flight numbers belong together.

Airlines do not publish which plane they planned for a flight, so the third way is an estimate, and the app says how sure
it is. It works at places that an airline serves from one to three others, since planes mostly fly back from there to
where they came from. In recordings of 175 planes, it named the right plane for 56 of 59 such flights, and none for the other
three.
At an airline's home airport, any of its planes could be the one. There the app says so, and shows the plane once it
sends your flight's number, from about when it leaves the gate. In a sample of 53 stops at such airports, only 3 planes flew back
to where they had come from.

When the plane can be ready goes by its size, since big ones stand longer between two flights. Landing times are estimates too:
in the same recordings, most were within 10 minutes of the real one.

For a flight on another day, enter the time as well. For one that should have left already, the app says whether it is known to
have flown.

The panel lists the flights the plane did in the past day, the one it is on and those still to come. The map draws them and
rings the plane. Where an earlier flight began or ended out of sight of the receivers, the airport comes from the list of the
airline's flights.

Look again now and then while the plane is on its way. The app then remembers it, also once it has parked and switched
off its signal. The flight you entered stays in your browser. Each look takes two or three requests to adsb.lol.

## Planes that fly in circles

The page adds up how far a plane turned in the last 40 minutes. More than once round, and still turning the same way, counts
as circling. It has to see the turns, so "What's in view" lists such planes only after a few minutes. The panel of a flight
knows sooner, because it gets the path flown before.

Senders on the ground can mislead the GPS of planes, which happens in and near war zones. Airliners then seem to fly small
circles that are far too slow for their height. The panel says so, and the list leaves them out.

## Landings that were broken off

A plane that comes down in line with a runway, gets low and close to it, and then climbs away without touching it has broken
off its landing. Pilots do that when the runway is not free or the wind is bad, and it is a normal thing to do. The page
works it out from positions and heights, so it can miss some or be wrong. It leaves out small planes, which practise this
all day. In 640 recorded paths with 150 normal landings it found none that was not there. It was tried on recorded
approaches that were changed to climb away, and found nearly all that came down to 1,200 feet or lower, but not yet on
one that was really broken off.

Alerts for these landings and for circling planes look at what the page has seen itself, so they need the page open and do
not come as notifications.

## Gates of planes on the ground

Gates and taxiways come from the free map, where volunteers draw them, so some airports have none. A plane is said to be by
a gate when it stands close to it. The app gets the part of the map around each plane it lists, up to 250 kB each. Where the
browser is set to save data, it only does so when you zoom in on the airport.

## Sunrise and sunset on board

A flight's height, speed and usual route give the moment when the sun crosses the horizon as seen from the plane, which is
later at sunset and earlier at sunrise than on the ground below. It assumes that the plane keeps its height until about 25
minutes before landing, so it is off by some minutes when the flight takes another way.

## Send a picture

"Picture" in a flight's panel shows the map the way you have it, so move or zoom it first. Phones offer the apps to
send it with, and computers put it with the downloads. The credits at the bottom are required by the sources, so leave
them in. The photo of the plane is left out because it belongs to its photographer.

"Picture" in "Your flights" shows all of them on a globe, with the totals. Turn the globe first to choose the side. When flights
are all around the Earth, no side shows them all.

## Where the data comes from

| Data | Source | Free allowance | Conditions |
| --- | --- | --- | --- |
| Live aircraft, paths, worldwide lists | [adsb.lol](https://www.adsb.lol/docs/open-data/api/) | 500 requests a day, 1,000 with an ad hoc key | ODbL 1.0, credit required |
| Wide views, backup | [OpenSky](https://openskynetwork.github.io/opensky-api/rest.html) | 400 credits a day, 4,000 with a free account | Research and non-commercial use |
| Routes and models | [adsbdb](https://github.com/mrjackwills/adsbdb) | No limit stated | Route data may not be copied into other databases |
| Flights between airports and of each airline | [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data) | Kept in `public/routes/` and `public/flights/`. Refresh them with `node scripts/update-routes.js` | CC0 |
| Flight numbers of callsigns that do not tell them | [Overhead route list](https://github.com/GumDropSoftware/overhead-routes) from adsb.lol data, [Flight data from Avinor](https://www.avinor.no/), [Ben Gurion airport](https://data.gov.il/) | Kept in `public/numbers.js`. Made once. `node scripts/update-numbers.js` makes it again for a new season | ODbL 1.0 for the list, credit required |
| Which airline SkyWest and Republic fly for | [US Bureau of Transportation Statistics](https://www.transtats.bts.gov/) | Number ranges in `public/flightnumbers.js`, from September and October 2026 | Public domain |
| Photos | [Planespotters](https://www.planespotters.net/photo/api) | No limit found | Shown with the photographer's name and a link |
| Airports, runways and radio frequencies | [OurAirports](https://ourairports.com/data/) | Kept in `public/airports.json`, `public/runways.json` and `public/radio.json`. Refresh them with `node scripts/update-airports.js` | Public domain |
| Time zones of airports | [tz-lookup](https://github.com/photostructure/tz-lookup) and the [IANA time zone database](https://www.iana.org/time-zones) | Kept in `public/airports.json` | Public domain |
| Radio beacons | [OurAirports](https://ourairports.com/data/) | Kept in `public/beacons.json`. Refresh them with `node scripts/update-airspace.js` | Public domain |
| Control areas | [VATSIM](https://github.com/vatsimnetwork/vatspy-data-project), a flight simulator network | Kept in `public/areas.json`, with groups and sectors merged. Refresh them with the same command | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), which also covers this file |
| Named points around the North Atlantic | [FAA](https://adds-faa.opendata.arcgis.com) | Kept in `public/ocean-points.json`. Refresh them with the same command | US government data |
| Tracks over the North Atlantic | [FAA](https://nms.aim.faa.gov/nat) | No limit stated | US government service |
| Delays at US airports | [FAA](https://nasstatus.faa.gov) | No limit stated | US government service |
| Airport weather and forecasts, warnings, pilot reports, and ice and turbulence over the US | [Aviation Weather Center](https://aviationweather.gov/data/api/) | 100 requests a minute | US government service |
| Winds on the map and at a flight, and turbulence ahead of it | [Open-Meteo](https://open-meteo.com) | 10,000 requests a day per visitor. Each arrow on the map counts as one, and is kept for the hour. Checking a flight for turbulence takes up to 60 | Non-commercial use, CC BY 4.0 |
| Charts of the US | [FAA](https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/) | No limit stated | US government service, for public use |
| Tropical storms | [GDACS](https://www.gdacs.org), by the United Nations and the European Commission | No limit stated, asked every 30 minutes at most | Credit required, for information only |
| Satellite photos | [EOxCloudless 2016](https://cloudless.eox.at) | Shared fairly between everyone | CC BY 4.0 |
| Ground heights | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | No limit stated | Credit required |
| Clouds | [EUMETView](https://view.eumetsat.int) | No limit stated, a new picture every 3 hours | CC BY 4.0, credit required |
| Rain radar | [RainViewer](https://www.rainviewer.com/api.html) | 100 pictures a minute per visitor | Personal and small community use, credit required |
| Map, with gates and taxiways | [OpenFreeMap](https://openfreemap.org) | Unlimited | Credit required |

An open map asks for new data every 20 seconds, more slowly as the allowance runs low, and stops while
the tab is hidden, unless notifications are on. Copy `.env.example` to `.env` to add free keys. They stay on the server.

## How it fits together

- `server/source.js`: picks a provider for each request and falls back to the other
- `server/adsblol.js` and `server/opensky.js`: the two providers, with caching and limit handling
- `server/faa.js`: tracks over the North Atlantic and delays at US airports
- `server/storms.js`: tropical storms
- `server/trace.js`: sorts a plane's day into flights
- `server/api.js`: the app's API, shared by both ways of running it
- `server/app.js`: the local web server
- `worker/index.js`: the Cloudflare version, which keeps the shared data in one Durable Object
- `server/guard.js`: how much one visitor can make the site download, and who may ask at all
- `server/headers.js`: what browsers may do on the pages. Only the app's own files may run, and only the servers on its
  list can be reached, so a new map layer needs its server added there
- `public/flightnumbers.js`: turns the callsigns that planes send into flight numbers, and back. `public/codes.js` has the
  letters of the airlines, and `public/numbers.js` the numbers of callsigns that do not tell them
- `public/myplane.js`: finds the plane for a flight and what it still has to fly
- `public/legs.js`: finds which leg of its route a plane is on, for flights with stops
- `public/goaround.js` and `public/circles.js`: find landings that were broken off and planes that circle
- `public/tiles.js`: reads gates and taxiways out of the map
- `public/`: the map, with `details.js` for routes, models and photos, and `sw.js` for opening without a connection

Positions between updates are estimates, and routes are the usual ones for a callsign, so either can be
wrong. When a plane flies back or elsewhere, the app says so once it is 100 nautical miles further from its destination than before. Planes send only their callsign, and many callsigns do not tell the flight number. The app knows the numbers of
about 490 of those, mostly flights from and to Norway and Israel, until airlines hand out new callsigns on 28 March 2027.
For others, like BAW4MJ, it shows the callsign. The control areas come from a flight simulator and only roughly follow the real ones. Radio frequencies come
from a list that volunteers keep, so some are out of date or missing, and in some countries it is not allowed to listen
to them. The turbulence estimate is worked out from a wind forecast. In a small comparison with pilot reports it was higher where
they reported bumps, but it misses some and warns of others that do not come. Storm forecasts can be hours old, so follow your local weather service for warnings. Do not use this app for
navigation.

## Licence

The code is public to read, but has no licence, so all rights stay with its author. The data keep the conditions in the
table above: `public/areas.json`, for example, may be used by everyone under CC BY-SA 4.0. The licences of the letters and
of the library that draws the map are in `public/licences.txt`. After an update of either, copy them there again. A test
checks that.
