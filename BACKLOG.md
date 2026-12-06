# Backlog

Ideas for Hinterpfupfige, not yet built. Decisions already made are in [PLAN.md](PLAN.md).

## Canton mode
Each town has two steps:
1. **Canton:** click the canton the town is in. A correct canton earns extra points. No hints in this step.
2. **Town:** then search the town as usual.

Needs canton polygons to tell which canton was clicked. `tools/build-data.py` already downloads them (swiss-maps topojson).

Open:
- Time limit for the canton click: about 5 s, or none?
- How many extra points for the right canton?
- After a wrong canton: does the map show the right one, or do you search from the wrong one?
- Hints allowed again in the town step?
- A duel setting, a practice option, or both?

## Hard mode
A duel setting that locks both players to a map without any names. A personal "no names" map style was dropped: it only handicapped whoever picked it.

Open:
- Which map? Google with all labels hidden via the session `styles` (small change in `basemap.ts`), or swisstopo relief only (terrain and lakes).

## Calmer Google map
Hide the mountain markers (Säntis, Pilatus …), street names and the small place names in capitals (hamlets, fields) via the session `styles` in `basemap.ts`. Town names, lakes and borders stay. Only works for Google: OSM and swisstopo are pre-rendered image tiles.

## Vector map
Replace the OSM image tiles with vector tiles (e.g. OpenFreeMap: OSM data, free, no API key), so that map can be styled ourselves, labels included. Would make hard mode a style switch. Needs MapLibre, which can run as a layer inside Leaflet (maplibre-gl-leaflet). Google and swisstopo stay image tiles.

## Canton landing pages
Prerendered pages per canton ("Gemeinden Kanton Zürich Quiz"), each linking into practice with that canton set. The biggest SEO lever: today the whole indexable site is one short start page in three languages, findable mostly by its own name.

## Region pick per round
The player starting a round picks its region from 3 random cantons or regions, so you can play your home turf.

## E-mail login
For people without a Google account (mainly iPhone users), asked for by players too: sync devices without Google, via a magic link or a one-time code by e-mail. Guests can be linked the same way as with Google.

Open:
- **Magic link:** built into Firebase Auth (email link sign-in), free. But on iPhone the mail opens the link in Safari, not in the home-screen app, so the app itself wouldn't be signed in.
- **Code by e-mail:** works in the home-screen app (type the code). Not built into Firebase: needs a Cloud Function, a mail service and a custom token.

## More map on phones
Player feedback: on phones the map gets only about the top third, and the panel below takes the rest. Wanted: the map at full screen, with the town name, time and points as a small overlay at the top and "guess" and "hint" as floating buttons. The settings below the game (which towns, map style) don't matter during play and could move behind a button.

## Place the pin first on desktop
With a mouse, a click is the guess right away; only touch screens drop a pin first and confirm with a button (`Game.tsx`, `touch`). Wanted: a setting to work the touch way with a mouse too (click, move the pin, then confirm with the button or Enter), remembered across games like the map style.
