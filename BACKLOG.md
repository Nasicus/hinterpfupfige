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

## Region pick per round
The player starting a round picks its region from 3 random cantons or regions, so you can play your home turf.

## E-mail login
For people without a Google account (mainly iPhone users). Guests can be linked the same way as with Google. Passwordless e-mail links would be nicer.

## Privacy page
Before sharing beyond friends: Google sign-in stores e-mail addresses, and the Google map (when picked) sends players' IPs to Google. Swiss data protection wants an operator and contact.

## Own domain
`hinterpfupfige.ch` was free on 2026-12-04 (so were `hinterpfupfigen.ch` and both `.com`s).
When moving: add it to Firebase Auth's authorized domains and the OAuth client's redirect URIs, and the Maps key's allowed referrers (`hinterpfupfige-maps`), and change `authDomain` in `src/firebase.ts` and `SITE` in `scripts/prerender.mjs`.
