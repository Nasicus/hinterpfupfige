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
A duel setting that locks both players to a map without any names. The "No names" map style already exists, but as a personal choice it only handicaps whoever picks it.

Open:
- Carto without labels (roads and lakes, no names), or swisstopo relief only (terrain and lakes, much harder)?

## Region pick per round
The player starting a round picks its region from 3 random cantons or regions, so you can play your home turf.

## Time limit per town
Optional duel setting.

## Account linking
Link the anonymous account to Google, so duels survive a new phone or cleared browser data.

## Own domain
`hinterpfupfige.ch` was free on 2026-12-04 (so were `hinterpfupfigen.ch` and both `.com`s).
