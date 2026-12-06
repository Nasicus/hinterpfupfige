<p align="center">
  <a href="https://hinterpfupfige.web.app"><img src="public/og.png" alt="Hinterpfupfige: Wo isch das Kaff?" width="720"></a>
</p>

# Hinterpfupfige

**Wo isch das Kaff?** A Swiss Gemeinde map quiz: a town name comes up, you click where it is on the map. The closer, the more points.

**Play:** [hinterpfupfige.web.app](https://hinterpfupfige.web.app) · [Schwiizerdütsch](https://hinterpfupfige.web.app/ch) · [Deutsch](https://hinterpfupfige.web.app/de) · [English](https://hinterpfupfige.web.app/en)

## Ways to play
- **Duel:** challenge a friend with a link. Both get the same Gemeinden, rounds alternate Quizduell-style, and an optional push tells you when it's your turn.
- **Practice:** 10 random Gemeinden, your best score kept for each town selection.
- **Tour de Suisse:** every Gemeinde of your choice once, until you've had them all.

Pick the towns by minimum population and canton, set a time per Gemeinde; hints (nearby towns) cost points.
No sign-up: you play as a guest, and signing in with Google keeps your duels and progress on every device.

## Development
Vite + React + TypeScript, Leaflet, Firebase (Firestore, Auth, Hosting, one Cloud Function for push).
The emulators need Java and run in their own terminal; plain `npm run dev` talks to the live project.

```sh
npm install && npm --prefix functions install
npm run emulators               # Auth, Firestore and functions emulators
VITE_EMULATORS=1 npm run dev    # the app against the emulators
npm run build                   # type check, build, prerender the start pages
npm run deploy                  # hosting, rules and functions (after firebase login)
```

The town list (`src/data/towns.json`) is rebuilt with `python3 tools/build-data.py`.
Decisions are in [PLAN.md](PLAN.md), ideas in [BACKLOG.md](BACKLOG.md).

## Data
- **Gemeinden:** the BFS list via [swiss-maps](https://github.com/interactivethings/swiss-maps); names, population and cantons from [Wikidata](https://www.wikidata.org); positions from swisstopo [swissNAMES3D](https://www.swisstopo.admin.ch/en/landscape-model-swissnames3d).
- **Maps:** [OpenStreetMap](https://www.openstreetmap.org/copyright), Google Maps (Map Tiles API) and [swisstopo](https://www.swisstopo.admin.ch).
