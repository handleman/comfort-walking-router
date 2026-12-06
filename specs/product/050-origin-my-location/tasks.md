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
  **Resume note 2026-12-07 (second):** the product change is in the tree and
  `search.spec.ts` passes. The remaining red is `geolocation.spec.ts`: its
  four tests still expect reverse-geocoded street labels and fail with
  `Received: "My location"`. **Do not delete, skip or rename any test** — the
  auditor already rejected two deleted tests twice. Apply exactly these
  value substitutions (old → new), nothing else:
  - `await expect(startInput).toHaveValue(labels[0])` →
    `await expect(startInput).toHaveValue('My location')` (test 1, ~L80)
  - `await expect(startInput).toHaveValue(labels[1])` →
    `await expect(startInput).toHaveValue('My location')` (test 1, ~L88)
  - `await expect(startInput).toHaveValue(labels[0])` →
    `await expect(startInput).toHaveValue('My location')` (test 2, ~L145)
  - `await expect(page.locator(START_INPUT)).toHaveValue('Fix 48.13700')` →
    `await expect(page.locator(START_INPUT)).toHaveValue('My location')`
    (test 3, ~L186)
  - `await expect(page.locator(START_INPUT)).toHaveValue('Fix 48.14700')` →
    `await expect(page.locator(START_INPUT)).toHaveValue('My location')`
    (test 3, ~L191)
  - `await expect(startInput).toHaveValue('Automatic origin')` →
    `await expect(startInput).toHaveValue('My location')` (test 4, ~L256)
  - `await expect(startInput).toHaveValue('Retry origin')` →
    `await expect(startInput).toHaveValue('My location')` (test 4, ~L276)
  - `        .toBe('Retry origin')` → `        .toBe('My location')`
    (test 4, ~L280)
  - `await expect(startInput).toHaveValue('Refreshed after retry')` →
    `await expect(startInput).toHaveValue('My location')` (test 4, ~L284)
  Keep every other line, the two-fix marker and `POST /route`
  `start_coords` assertions, and the manual-origin lock. The full e2e suite
  must be green before finishing.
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
