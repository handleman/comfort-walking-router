# 050 Automatic Origin Says "My location" — Tasks

- [ ] T1 (AC-1, AC-3): In `frontend/src/App.svelte` and
  `frontend/src/lib/components/SearchInput.svelte`, add the
  `My location` sentinel for the automatic origin, skip suggestion fetches for
  that literal text, and replace the value-based ownership guard with an
  explicit ownership flag that only real user actions set. Files:
  `frontend/src/App.svelte`,
  `frontend/src/lib/components/SearchInput.svelte`,
  `frontend/src/lib/components/TopSearchCard.svelte`,
  `frontend/src/lib/search/suggestions.ts`,
  `frontend/e2e/search.spec.ts`, `frontend/e2e/geolocation.spec.ts`.
  **Resume note 2026-12-07:** the product change is in the tree and
  `search.spec.ts` passes. The remaining red is `geolocation.spec.ts`: its
  four tests still expect the old reverse-geocoded street labels and fail with
  `Received: "My location"`. **Do not delete or skip any test** (the auditor
  correctly rejected a deleted manual-origin test). Update the expectations,
  per test:
  1. "the automatic origin refreshes as the fix improves": expect
     `My location` before and after the second fix (the sentinel never
     changes); keep the marker and `POST /route` `start_coords` assertions on
     the **second** fix. Rename it to say the sentinel stays.
  2. "a manual origin locks out later automatic fixes": expect `My location`
     on load, then the typed `manual` value after the fill and after the
     later fix (unchanged).
  3. "routing uses the latest exact fix, not geocoded coordinates": expect
     `My location` on load and after the second fix (not `Fix 48.14700`);
     keep the `start_coords` = second-fix assertion. The reverse stub is no
     longer needed; remove only the stub, not the test.
  4. "the retry banner re-arms an automatic origin after a manual choice":
     expect `My location` on load, `Manual origin` after typing, and
     `My location` again after "Use my location" (the sentinel re-arms); drop
     the now-unused `label` variable and reverse stub, keep the marker/retry
     assertions.
  The full e2e suite must be green before finishing.
  If `TopSearchCard`/`suggestions.ts` already forward the `edit` event and
  suppress the sentinel query, leave them as they are.
  **Live evidence 2026-12-07 (confirmed by the user):** the marker is at the
  correct fix (Дзяржынскага 19) while the input still says
  `Вуліца Дзекабрыстаў 18`; Mapbox reverse of the correct fix returns
  `Праспект Дзяржынскага 19`. So the label/`startCoords` are stale, not the
  GPS. The app's own label write must never flip the automatic origin off.
  The e2e must assert: input is `My location`; focusing it issues **no**
  suggestion request; typing a real query opens the list; choosing a
  suggestion replaces the sentinel and a later fix does not overwrite it.
  **Concrete design:** the input component dispatches an `edit` event on its
  own `on:input` (the real user path); the app handles it by setting the
  ownership to `user`. Delete the reactive guard at ~L341
  (`originAutomatic && start !== automaticOriginLabel ...`) entirely — it is
  what locks the automatic origin on the app's own write-back. Audit all
  `originAutomatic` sites (~L286, 330, 687-695, 794, 817, 884, 1180): user
  paths (input edit, `handleStartChosen`, map pick, swap) set `user`; retry
  re-arms `auto`; the first fix arms `auto` only when ownership is not `user`.
  Do not leave any path that infers ownership from the text value.
- [ ] T2 (AC-2, AC-4): In `frontend/src/App.svelte` and
  `frontend/e2e/geolocation.spec.ts`, write `startCoords` for the exact latest
  fix on every accepted fix (not the first, not a geocoded address). Test with
  two distinct fixes; assert the start marker and the `POST /route`
  `start_coords` equal the second fix while the label stays `My location`.
- [ ] T3 (AC-4): Run `make e2e` and `make swarm-test`; record the results and
  the live iPhone re-test (screenshots + the exact origin/route).
