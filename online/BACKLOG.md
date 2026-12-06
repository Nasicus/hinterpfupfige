# Backlog

Ideas for Hinterpfupfige, not yet built. Decisions already made are in [PLAN.md](PLAN.md).

## Push when it's your turn
Notify a player when the opponent has played ("Päde hät sini Rundi gspilt, du bisch dra!", link to the duel); "Hans hät dis Duell aagnoh" comes cheap.

Plan:
- **Sending needs a server** (the FCM send key can't be in the client): a Cloud Function on duel updates, when `turn` changes, sends via FCM to the new `turn` player's devices. When `players` changed, no turn push: 1→2 players is a join (send "aagnoh" to `players[0]` instead), same size but different players is a guest-to-Google merge (`moveSeat`, send nothing). Requires switching the Firebase project from Spark to Blaze; free at our scale (2M function calls/month), with a budget alert. Alternative without Blaze: a Cloudflare Worker as sender.
- **Receiving:** service worker + "notify me when it's my turn" button (permission needs a tap). Device tokens per account, guests included, with the language for the text: own collection or subcollection with its own rules (`users/{uid}` only allows `name` and is overwritten by `setName`). Move tokens along on the guest-to-Google merge, delete on sign-out, prune on FCM `UNREGISTERED`.
- **iPhone:** web push only works for the home-screen app (iOS 16.4+) in standalone mode. The manifest is `display: browser` today because the sign-in popup fails there: switch back to standalone and sign in with a redirect on iOS. That needs `authDomain` = `hinterpfupfige.web.app` (Safari breaks redirects via `firebaseapp.com`) plus its redirect URI on the OAuth client, and the merge in `account.ts` has to survive the reload (`getRedirectResult`).
- **Check first:** iOS 26 reportedly opens every home-screen site as a web app; if `display: browser` doesn't override that, the sign-in popup may already fail there today.
- **Where:** `online/functions/` (TypeScript, Cloud Functions v2), region `europe-west6` like the Firestore database; add it to `firebase.json` and `npm run deploy`. Device tokens are readable only by their owner (and the function's admin SDK); a client never reads someone else's tokens.
- **Content:** title "Hinterpfupfige", text in the token's language (en/de/gsw like `i18n.tsx`): "<name> hät gspilt, du bisch dra!" and "<name> hät dis Duell aagnoh"; a tap opens `/d/<id>`. Nothing when the player is the one who just moved.
- **Opt-in button:** in the account box on the start page and on the duel page while waiting for the opponent; hidden once allowed, a short note if the browser blocks it.
- **Testing:** functions + Firestore emulators for the trigger logic (FCM sending isn't emulated: log instead); real end-to-end push on Android Chrome first, then the iPhone home-screen app.
- **Setup (Patrick), done 2026-12-06** (Blaze, CHF 5 budget alert, VAPID key in `src/firebase.ts`, redirect URI registered):
  - Blaze: https://console.firebase.google.com/project/hinterpfupfige/usage/details → Modify plan → Blaze, existing billing account.
  - Budget alert, e.g. CHF 5 (only alerts, doesn't cap): https://console.cloud.google.com/billing/budgets
  - VAPID public key (not secret): https://console.firebase.google.com/project/hinterpfupfige/settings/cloudmessaging → Web Push certificates → Generate key pair. Goes next to `CONFIG` in `src/firebase.ts`.
  - Before the `authDomain` switch (it moves the desktop popup sign-in too): https://console.cloud.google.com/apis/credentials?project=hinterpfupfige → OAuth client "Web client (auto created by Google Service)" → redirect URI `https://hinterpfupfige.web.app/__/auth/handler`.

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
For people without a Google account (mainly iPhone users). Guests can be linked the same way as with Google. Passwordless e-mail links would be nicer, but Firebase Spark sends only 5 of those a day.

## Privacy page
Before sharing beyond friends: Google sign-in stores e-mail addresses, and the Google map (when picked) sends players' IPs to Google. Swiss data protection wants an operator and contact.

## Own domain
`hinterpfupfige.ch` was free on 2026-12-04 (so were `hinterpfupfigen.ch` and both `.com`s).
When moving: add it to Firebase Auth's authorized domains, and change `SITE` in `scripts/prerender.mjs`.
