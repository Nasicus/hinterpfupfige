# Hinterpfupfige

Swiss Gemeinde map quiz: challenge friends to async duels, Quizduell-style, or play alone.
Ideas not built yet: [GitHub issues](https://github.com/Nasicus/hinterpfupfige/issues).

## Decisions
- **Stack:** Vite + React + TS. Use Leaflet directly, not react-leaflet.
- **Backend:** Firebase Blaze (pay as you go, free at our scale, CHF 5 budget alert): Firestore, Hosting, Cloud Functions, anonymous auth with a nickname, optional Google or e-mail link sign-in.
  Google is linked to the guest account (same uid), so a guest's duels stay. If the Google account already plays elsewhere,
  the guest's duels move over to it (consent via `merges/{uid}`, see `firestore.rules`). E-mail links always take that move:
  a link works once, and a failed link to the guest uses it up. Home-screen apps take the link pasted, as mail opens it in the browser.
  Auth mails go out as `hallo@hinterpfupfige.ch` (Firebase custom email domain). DMARC is `p=reject`, so the SPF record at
  Infomaniak must keep `include:_spf.firebasemail.com` next to Infomaniak's, and the `firebase1/2._domainkey` CNAMEs must stay.
  Not Supabase, because free projects pause after ~1 week of low DB activity.
- **Search:** the start pages plus a page per canton in German and English (`src/cantons.ts`). No page per Gemeinde: four
  data fields make near-identical pages, which Google treats as scaled content, and Wikipedia owns "wo liegt X".
- **Scoring runs client-side, unverified.** The rules only keep players out of each other's results.
- **Push when it's your turn:** `functions/` (`notifyDuel`, `notifyInvite`, europe-west6 next to Firestore, max 2 instances) sends via FCM to the
  device tokens in `users/{uid}/devices/{token}`; `public/sw.js` shows them. On iPhone push only works in the home-screen app,
  where the Google popup doesn't, hence `display: standalone` and redirect sign-in there (authDomain = the hosting domain,
  or Safari drops the redirect result).
- **Town names stay visible on the map**, unless the creator locks the duel to NoName (pfuMpf without any text). People could google anyway (same as Quizduell and GeoGuessr).
  A locked map never falls back to another: OSM would hand out the names. If it can't show, the player retries or goes back to the duel.
- **Scoring is the same as in practice** (distance × hint multiplier) per Gemeinde. Each round won counts one, however big the margin,
  so a bad round can be made up; equal points in a round: the faster one's. Level on rounds: total points, then time.
- **Double names have several targets** (Rapperswil-Jona: Rapperswil and Jona): the closest one counts, as the name asks for both.
  Rounds started before Dec 2026 have only the pin.
- **Default map: our own style** (`src/lightstyle.ts`, Google's palette, calmer) on OpenFreeMap vector tiles, drawn by MapLibre inside
  Leaflet so gestures and overlays stay Leaflet's. OpenFreeMap has no key and no request limit; Google's Map Tiles API ran into its
  daily quota (3,000 tiles, kept within the free tier) after a few games, and caching tiles beyond their HTTP headers isn't allowed.
  Relief from swisstopo, which the map picker already used, so no extra provider.
  Gemeinden without an OSM place of their name near the pin (mostly merged ones: Surses, Lema) get their name under the seat's label.
- **Google tiles only through the official Map Tiles API** (Google logo and the API's copyright line are required). The unofficial tile URL isn't a documented API and skips keys and billing. The key lives in its own billed Cloud project `hinterpfupfige-maps`.
- **Domain:** hinterpfupfige.ch (Infomaniak; `hinterpfupfigen.ch` and the www's redirect, set in Firebase Hosting). The site's own
  `web.app`/`firebaseapp.com` addresses can't redirect server-side without looping .ch too, so `index.html` sends them over with a
  script. Guests from there lost their duels (guest accounts live per address); there was one.
- **Self-hosted fonts:** unlike the map, Google Fonts would send players' IPs to Google for no gain.

## Duel flow
- The creator picks the settings: rounds, Gemeinden per round, minimum inhabitants (slider) and/or canton, time per Gemeinde (default 1 min),
  hints easy, hard or off, and optionally the one map both play on.
  Defaults (5 × 3, from 10'000 inhabitants) make a challenge one tap.
- **Canton mode** (duels, practice, tour; only across all of Switzerland): each town starts with a click into its canton,
  +250 if right, on the town's own clock and without hints. A wrong canton isn't revealed until the town is.
  The reveal also shows that first click, as it's often closer than the second.
- **Hard hints** (duels, practice, tour): with easy ones the same known town leads to many Gemeinden, so players memorise it. Hard ones
  start with the smallest, so each further hint is worth its points. Not in the daily: its Hard mode already means no hints.
- Invite by link, to one person or a group: whoever accepts gets their own copy of the open duel, with a nickname.
- Both players get the same Gemeinden.
- Turns work like Quizduell: the player whose turn it is plays the open round, then starts the next one.
- After a round each player can leave the other one line (100 chars). Like the scores, it shows only once the other has played that round too.

## Daily
- The same 10 Gemeinden for everyone, from all 2'110, villages nobody knows included, seeded by the Swiss date (`src/daily.ts`).
  Anyone can compute tomorrow's from the code; not worth a server seed, as today's leak anyway (a second guest account, a friend)
  and scores are unverified.
- One play per account and day, in one mode picked up front: Normal (hints, any map) or Hard (no hints, NoName only). 1 min per Gemeinde, 30 s in Hard.
- Ranking is per mode, as Travle-like "Top X%" against the day's distribution, no names. The function `countDaily` keeps it in
  `dailies/{day}` as counts per 10 points and second: one doc read per player instead of every play. Ranked like duels,
  points first, then time, here within a 10-point band. Unindexed (`firestore.indexes.json`): the doc grows by a key or so per play, and
  index entries per doc are capped at 40'000.

## Misses
- Practice on the Gemeinden whose latest guess, in any mode, was under 300 points or took a hint (`src/misses.ts`). One good guess without
  hints takes a Gemeinde off again. Not "missed most often": with 2'110 Gemeinden hardly any comes up twice.

## Data (Firestore)
- One doc per duel (`Duel` in `src/duel.ts`). A duel stays far below the 1 MiB doc limit, and one doc keeps the lobby to a single query.
- Results are saved after each guess, so reloading mid-round can't re-roll a bad guess.
- Rounds hold town snapshots, not indexes into the town data.
- Per account: practice bests and tour progress per setting (`users/{uid}/bests|tours/{minPop}_{canton}`, bests with `_cantonStep` in canton mode), push tokens (`users/{uid}/devices`), daily plays (`users/{uid}/dailies/{day}`), misses to practise (`users/{uid}/misses/pile`).
