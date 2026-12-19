<p align="center">
  <a href="https://hinterpfupfige.ch"><img src="public/og.png" alt="Hinterpfupfige: Wo isch das Kaff?" width="720"></a>
</p>

# Hinterpfupfige

**Wo isch das Kaff?** A Swiss Gemeinde map quiz: a town name comes up, you click where it is on the map. The closer, the more points.

**Play:** [hinterpfupfige.ch](https://hinterpfupfige.ch) · [Schwiizerdütsch](https://hinterpfupfige.ch/ch) · [Deutsch](https://hinterpfupfige.ch/de) · [English](https://hinterpfupfige.ch/en)

## Ways to play
- **Duel:** challenge a friend, or a whole group, with one link: everyone who accepts gets their own duel. Both get the same Gemeinden (and, if you like, the same map), rounds alternate Quizduell-style, and an optional push tells you when it's your turn.
- **Practice:** 10 random Gemeinden, your best score kept for each town selection.
- **Tour de Suisse:** every Gemeinde of your choice once, until you've had them all.
- **Daily:** the same 10 Gemeinden for everyone, one try a day, in Normal or Hard (30 s per Gemeinde, no hints, no names on the map). See where you rank among the day's players.

Pick the towns by minimum population and canton, set a time per Gemeinde. Canton mode (all of Switzerland only): click the canton first, +250 points if it's right.
Hints (nearby towns) cost points.
No sign-up: you play as a guest, and signing in (Google or an e-mail link) keeps your duels and progress on every device.

## Development
Vite + React + TypeScript, Leaflet with MapLibre, Firebase (Firestore, Auth, Hosting, Cloud Functions for push).
The emulators need Java and run in their own terminal; plain `npm run dev` talks to the live project.

```sh
npm install && npm --prefix functions install
npm run emulators               # Auth, Firestore and functions emulators
VITE_EMULATORS=1 npm run dev    # the app against the emulators
npm run build                   # type check, build, prerender the start and canton pages
npm run deploy                  # hosting, rules and functions (after firebase login)
```

The town list (`src/data/towns.json`) is rebuilt with `python3 tools/build-data.py`, the canton outlines (`src/data/cantons.json`)
with `python3 tools/build-cantons.py`.
Decisions are in [PLAN.md](PLAN.md), ideas in [GitHub issues](https://github.com/Nasicus/hinterpfupfige/issues).

## Data
- **Gemeinden:** the municipality list and the Gemeinde and canton boundaries via [swiss-maps](https://github.com/interactivethings/swiss-maps) (Bundesamt für Statistik (BFS), GEOSTAT); names, population and cantons from [Wikidata](https://www.wikidata.org) (CC0); positions from [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) and © swisstopo ([swissNAMES3D](https://www.swisstopo.admin.ch/en/landscape-model-swissnames3d)).
- **Maps:** our own style (`src/lightstyle.ts`) on [OpenFreeMap](https://openfreemap.org) vector tiles (© [OpenMapTiles](https://www.openmaptiles.org), [OpenStreetMap](https://www.openstreetmap.org/copyright)) with swisstopo relief, plus [OpenStreetMap](https://www.openstreetmap.org/copyright), Google Maps (Map Tiles API) and [swisstopo](https://www.swisstopo.admin.ch), loaded at runtime; none of their tiles are in this repo.

## License
The code is [MIT](LICENSE). Not covered: `src/data/towns.json` and `src/data/labels.json`, which as they hold
OpenStreetMap data are under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (sources: see Data);
`src/data/cantons.json`, BFS GEOSTAT geodata under its source's terms; and
`public/google-maps-logo.svg`, Google's trademark, shown unmodified as the Map Tiles API requires.
