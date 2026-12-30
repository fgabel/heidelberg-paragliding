# Heidelberg paragliding

A web app that says Go, Maybe or No for Ölberg, Königstuhl and a ground handling field over the next 7 days. No server and no build step.

- Start it locally: `python3 -m http.server 8080 --bind 127.0.0.1`
- Test the rules: `node --test`

All go/no-go rules are in `rules.js`. It is a planning aid: the forecast cannot see wind inside the Neckar valley, and the decision at launch is always the pilot's.

Forecast: Open-Meteo (CC BY 4.0), DWD ICON. River: © OpenStreetMap contributors (ODbL). Terrain: Mapzen terrain tiles. Fonts: Barlow (OFL). Library: htm and Preact.
