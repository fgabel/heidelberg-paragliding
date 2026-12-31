# Heidelberg weather

A web app with a 48-hour weather page for Heidelberg, clothing advice for right now, a Cycling tab with ride lengths for the next three days, and a Paragliding tab that says Go, Maybe or No for Ölberg, Königstuhl and a ground handling field. No server and no build step.

- Start it locally: `python3 -m http.server 8080 --bind 127.0.0.1`
- Test the rules: `node --test`

Weather rules and texts are in `weather.js`, the page in `valley.js`. Paragliding rules are in `rules.js`, cycling rules in `ride.js` and the Cycling page in `cycling.js`. It is a planning aid: the forecast cannot see wind inside the Neckar valley, and the decision at launch is always the pilot's.

Limits, checklist and the last forecast stay on the device. The app contacts api.open-meteo.com, air-quality-api.open-meteo.com and services.swpc.noaa.gov, always for fixed places, never for the phone's position.

Forecast and air: Open-Meteo (CC BY 4.0), DWD ICON and CAMS. Usual highs: ERA5 1996 to 2025. Solar data: NOAA SWPC. River: © OpenStreetMap contributors (ODbL). Terrain: Mapzen terrain tiles. Fonts: Barlow and Figtree (OFL). Library: htm and Preact.
