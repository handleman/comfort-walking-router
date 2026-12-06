# 049 Origin Prefill and Suggestion Popup — Tasks

- [ ] T1 (AC-1, AC-3): Make `SearchInput` open only on focus/typing, not on a
  programmatic prefill; keep blur/Escape/closeToken and selection. Files:
  `frontend/src/lib/components/SearchInput.svelte`,
  `frontend/e2e/search.spec.ts`.
  **Resume note (2026-12-06):** the first attempt landed only
  `frontend/e2e/search.spec.ts`; `SearchInput.svelte` is unchanged, so the
  prefill/focus test fails at focus (`aria-expanded` stays false, no listbox).
  Implement the product code: add a `focused` state; `runSearch` opens only
  when `focused` (and results exist); focus sets it and opens if suggestions
  exist; blur closes; keep Escape/closeToken/selection and the 047 select-all.
  The prefill must stay closed, and a **subsequent focus must open**. Do not
  change, delete or weaken the test assertions.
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
