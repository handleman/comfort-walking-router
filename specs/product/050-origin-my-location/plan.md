# 050 Automatic Origin Says "My location" — Plan

1. **Explicit ownership.** Replace the value comparison
   `originAutomatic && start !== automaticOriginLabel` with an explicit
   `originOwner: 'auto' | 'user'` (or equivalent flag). Only real user paths
   set `user`: the input's own `edit` event, `handleStartChosen`, map pick,
   swap. The app's programmatic label/coordinate writes never flip ownership.
   Keep `originAutomatic` as a derived/alias if other code reads it, so the
   retry path still re-arms `auto`.
2. **Sentinel label.** Add `AUTO_ORIGIN_LABEL = 'My location'`. In
   `refreshAutomaticOrigin`, drop the reverse-geocode call: on each accepted
   fix set `automaticOriginLabel = AUTO_ORIGIN_LABEL`,
   `start = AUTO_ORIGIN_LABEL`, and `setStartCoords(coords)` for that exact
   fix, in that order. Update `startCoords` on every accepted fix even if the
   label is already the sentinel.
3. **No query for the sentinel.** Pass the sentinel into `SearchInput`
   (`export let autoLabel = ''`). In `runSearch`, when `q === autoLabel` and
   the sentinel is non-empty, clear suggestions and keep the popup closed — no
   `/geocode` request for the literal text. Typing a different string fetches
   normally. Dispatch an `edit` event on the component's `on:input` so the host
   learns about real typing. Keep focus-only opening,
   `on:mousedown|preventDefault` on options, Escape/blur and select-all.
4. **Retry/lock.** `retryLocate` re-arms `auto`, uses the sentinel and the
   newest known fix. `handleStartChosen`/map pick set `user` and the chosen
   label; later fixes never overwrite it.
5. **Tests.** `frontend/e2e/search.spec.ts`: sentinel on load, no suggestion
   request on focus, typing opens, picking replaces and locks.
   `frontend/e2e/geolocation.spec.ts`: two fixes → sentinel stays, marker and
   `POST /route` `start_coords` equal the **second** fix; a manual origin is
   not overwritten.
6. Run `make e2e` and `make swarm-test`, then the live iPhone re-test.
