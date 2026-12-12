# Refactor list

Opportunities to simplify, fix, and clean up the app, ordered by impact and safety. Tackle one item at a time.

## 1. Fix subtle runtime bugs and resource leaks
- **WebGL2 context leak ([src/basemap.ts](src/basemap.ts)):** `showLight()` creates a new `<canvas>` and calls `.getContext('webgl2')` on every round start or `pfuMpf`/`NoName` switch without releasing it. Browsers cap live WebGL contexts (~8–16), so repeated rounds can evict MapLibre's active context. Probe once, release the probe context via `WEBGL_lose_context`, and cache the result.
- **Sequential transaction reads ([src/duel.ts](src/duel.ts)):** `acceptInvite()` runs `[await tx.get(...), await tx.get(ref)]` serially instead of `await Promise.all([...])`.
- **Stale account state on switch/sign-out ([src/best.ts](src/best.ts), [src/duel.ts](src/duel.ts)):** `useBest()` tags cached state by `scope` only (not `uid`), so switching accounts briefly shows the previous account's record; `useMyDuels()` resets inside `useEffect` (one stale frame) instead of tagging state with `uid` like `useTours()`.
- **Canton-step timeout double-beep & listener leak ([src/components/Game.tsx](src/components/Game.tsx)):** if the clock expires within 400 ms of `pickCanton()`, `guess(pending, false)` hits the double-click guard and returns early, delaying timeout by one tick and playing the timeout beep twice. Also remove the `pointerdown` listener in the map `useEffect` cleanup.

## 2. Split `Game.tsx` (640 lines) by responsibility
- [src/components/Game.tsx](src/components/Game.tsx) currently mixes Leaflet lifecycle/overlays/camera, basemap fallback/retry, countdown/audio timer, per-town `localStorage` persistence, game state machine, and 16 nested `render*()` closures over 24 `useState`s and 10 `useRef`s.
- Extract:
  - Map setup, `ResizeObserver`, basemap attachment, camera `fly`, and overlay drawing into a focused map module/component.
  - Per-town progress storage (`hp:qs`, `hp:qh`, `hp:qc`) into a small helper.
  - Phase UIs (ask, reveal, summary, settings) as flat components instead of nested closures.

## 3. Deduplicate duel outcome, tiebreakers, and confirm timers
- **Tiebreaker logic ([src/duel.ts](src/duel.ts), [src/screens/DuelView.tsx](src/screens/DuelView.tsx)):** rounds → points → time is implemented twice (`getWinner` and `getStatusText`), and `DuelView` recomputes `getScoreboard`/`getTotals` multiple times per render. Return `{ winner, by }` from one helper in `src/duel.ts`.
- **Drop unsafe casts ([src/duel.ts](src/duel.ts)):** type `getProgress` (and its helpers) to the fields they actually read so `buildDuel` and `acceptInvite` don't need `as unknown as Duel` / `as Duel`.
- **Shared guess-detail label & confirm-arm timer ([src/screens/DuelView.tsx](src/screens/DuelView.tsx), [src/components/Game.tsx](src/components/Game.tsx)):** deduplicate the `formatKm` / `timeUpShort` / `skipped` formatting across `DuelView` and `Game`, and extract the duplicated 3 s `armed` confirmation logic in `handleDelete` / `handleAbandon` (cleaning up its timeout on unmount).

## 4. Unify persisted settings and safe `localStorage` JSON reads
- `TourSettings`/`getTourSettings` ([src/tour.ts](src/tour.ts)) and `PracticeSettings`/`getPracticeSettings` ([src/best.ts](src/best.ts)) are identical except for storage key and default `minPop`.
- All four `JSON.parse(localStorage.getItem(...) ?? ...)` reads ([src/tour.ts](src/tour.ts), [src/best.ts](src/best.ts), [src/screens/NewDuel.tsx](src/screens/NewDuel.tsx), [src/basemap.ts](src/basemap.ts)) crash if a stored value is corrupted. Add a small `readJson` helper and shared pool-settings loader; also clear `restartTimer` on unmount in [src/screens/Practice.tsx](src/screens/Practice.tsx).

## 5. Extract email-link sign-in from `AccountMenu.tsx`
- Roughly half of [src/components/AccountMenu.tsx](src/components/AccountMenu.tsx) (~95 of 223 lines) is the 4-step email-link sign-in flow (`EmailStep`, `renderEmail`, `handleEmailSubmit`, `handlePaste`, `finishEmailLink`). Extract an `EmailSignIn` subcomponent and use an explicit `close()` helper instead of `handleToggle()` for Escape / outside-click dismissal.

## 6. Split locale dictionaries out of `src/i18n.tsx` (905 lines)
- Move `en`, `de`, and `gsw` (~270 lines each) into `src/i18n/en.tsx`, `src/i18n/de.tsx`, `src/i18n/gsw.tsx` so [src/i18n.tsx](src/i18n.tsx) focuses on language detection, context, hooks, and `LangSelect`/`LangLinks`.

## 7. Pre-index towns by canton in `src/data.ts`
- `T` (2,110 towns) is static, yet `getCantonTowns` ([src/data.ts](src/data.ts)), `getTownsOf` ([src/cantons.ts](src/cantons.ts)), `getFacts` ([src/screens/Home.tsx](src/screens/Home.tsx) — 26 scans per render), and `CantonList` ([src/screens/Canton.tsx](src/screens/Canton.tsx)) repeatedly scan all 2,110 towns. Precompute `TOWNS_BY_CANTON` once in `src/data.ts` and compute `Home`'s static `FACTS` once at module load.

## 8. Reorganize and deduplicate `src/styles.css` (588 lines)
- Group rules that were appended to the end of [src/styles.css](src/styles.css) back into their feature sections (`.vs`/`.rv`/`.rcols`, `.clock.low`, `.count`/`.cflash`/`.mapfail`, `.email-form`), merge the four scattered `@media (prefers-reduced-motion: reduce)` blocks, and share the repeated `.faq`/`.cantons`/`.steps` container layout and `:focus-visible` rule.
