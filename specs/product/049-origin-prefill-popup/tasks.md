# 049 Origin Prefill and Suggestion Popup — Tasks

- [ ] T1 (AC-1, AC-3): Make `SearchInput` open only on focus/typing, not on a
  programmatic prefill; keep blur/Escape/closeToken and selection. Files:
  `frontend/src/lib/components/SearchInput.svelte`,
  `frontend/e2e/search.spec.ts`.
  **Attempt 3 evidence (2026-12-07, reproduced with a real browser):**
  the `focused` gate works, but the new `on:blur` handler closes and removes
  the `<ul>` on `mousedown`, **before** the option's `click` fires. The click is
  therefore lost: `select()` never runs, `selected`/`startSuggestion` stay
  null, no `startCoords`, and `planRoute` never sends `POST /route` (four route
  tests time out; with the delta stashed the route appears again). Fix:
  keep the blur close, but add `on:mousedown|preventDefault` (and
  `on:touchstart|preventDefault` if a touch path exists) to every
  `role="option"` `<li>` so the input keeps focus long enough for the click to
  select. Do not remove the blur handler and do not weaken the assertions.
  **Test-data evidence:** the e2e fixtures are keyed on the full labels —
  `GET /geocode?q=Marienplatz` returns `{"suggestions":[]}` while
  `q=Marienplatz, Munich` returns one suggestion. So the tests must type the
  fixture label (`Marienplatz, Munich`), not `Marienplatz`. For the
  prefill/focus tests, the automatic origin is a coordinate string with no
  suggestions, so stub `**/geocode?**` (as the geolocation spec does) to return
  a suggestion for the prefilled label; then assert closed on load, focus opens,
  Escape/blur closes, and a later focus reopens. The prefill must not open the
  list on its own.
- [ ] T2 (AC-2, AC-3): The map marker and the automatic origin must use the
  **same latest fix**. Files: `frontend/src/App.svelte`,
  `frontend/e2e/geolocation.spec.ts`.
  **Live repro (confirmed by the user):** the marker is always on the right
  spot (Дзяржынскага 19) but the origin input stays at the first label
  (`Вуліца Дзекабрыстаў 18/20`), so `/route` starts from the old
  `startCoords`. GPS is correct; do not pursue a cached-fix theory.
  **Cause:** the reactive guard at `App.svelte` ~L341
  (`originAutomatic && start !== automaticOriginLabel && !originRefreshQueued`)
  treats the app's own reverse-geocode write-back as a typed origin and sets
  `originAutomatic = false`; `refreshAutomaticOrigin()` then stops updating the
  label/coords while the marker keeps moving.
  **Required behaviour:**
  1. Track ownership explicitly. Only real user paths (typing in the input,
     choosing a suggestion, map pick, swap) may lock the origin. The app's own
     programmatic write of `start` (reverse geocode prefill/refresh) must never
     lock it — compare against the last value the app itself wrote, or gate on
     the input's user `on:input` event, not on `start` inequality alone.
  2. While the origin is automatic, each meaningful fix (≥25 m or ≥15 s)
     reverse geocodes that fix and updates `start`, `automaticOriginLabel` and
     `startCoords` together, then re-arms automatic ownership so the next fix
     still refreshes.
  3. A genuinely typed/selected/map-picked origin stays locked and is never
     overwritten.
  4. `maximumAge: 0` + `enableHighAccuracy: true` on the initial locate and the
     watch is allowed but optional; it must not be the only change.
  **Test (geolocation.spec.ts):** stub two distinct reverse labels for two
  fixes; assert the input text changes to the second label, the start marker
  and `/route` `start_coords` equal the second fix, and a manual origin
  survives a later fix. Do not weaken any existing assertion.
- [ ] T3 (AC-4): Run the full gates and a live iPhone re-test; record the
  screenshots and the exact origin/route; run `make e2e` and `make swarm-test` first.
