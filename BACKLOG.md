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
- Which map? The default map without its label layers (`lightstyle.ts`), Google with all labels hidden via the session `styles`, or swisstopo relief only.

## Calmer Google map
Hide the mountain markers (Säntis, Pilatus …), street names and the small place names in capitals (hamlets, fields) via the session `styles` in `basemap.ts`. Town names, lakes and borders stay. Only works for Google: OSM and swisstopo are pre-rendered image tiles.

## Region pick per round
The player starting a round picks its region from 3 random cantons or regions, so you can play your home turf.
