# 047 Live Location, Build and Drawer Layout — Tasks

- [x] T0 (AC-6): **P0 hotfix** — make `Route.weather` nullable and guard every
  dereference (`App.svelte`, `RouteCard.svelte`, `ControlsContent.svelte`,
  `BottomDrawer.svelte`, `savedRoutes.ts`); add
  `frontend/e2e/weather-missing.spec.ts`. Recorded reason:
  `operator-exception` (live route returns `weather: null`; the unguarded read
  aborts Svelte's flush and freezes Edit/Apply/Build). Reproduced live with
  Дзяржынскага 19 → 16 (98 m): route rendered, then every tap was dead.
- [x] T1 (AC-1): Keep the blue marker as **Pick start on map**. Make the origin
  automatic: `onLocationFound` updates the label + exact coordinates on
  meaningful fixes (about 25 m / 15 s) instead of only the first one; a typed
  suggestion, map pick or swap locks it; the retry banner re-arms it. Files:
  `frontend/src/App.svelte`, `frontend/e2e/geolocation.spec.ts`.
  **Green 2026-12-06:** 40/40 e2e at the final delta, auditor PASS on the
  0.9.7 e2e-evidence fix, acceptance PASS; commit `4397bf7`.
  **Resume note (2026-12-06):** the first attempt left an in-scope delta in
  both files but two of its new tests fail. Start from that delta; do not
  re-read the repo. Fix only:
  (a) `routing uses the latest exact fix, not geocoded coordinates` expects
  `Fix 48.137`, but the mocked reverse label contains the 5-dp query value
  (`Fix 48.13700`); align the expectations with the mock, and keep asserting
  the POST origin is the exact fix (`48.147, 11.581`), not the geocoded result.
  (b) `the retry banner re-arms an automatic origin after a manual choice`
  expects `Retry origin` after tapping **Use my location**, but the input stays
  empty; make retry rebind the last fix (or make the fixture's `map.locate`
  fire) so the mocked label appears, and keep the manual-origin lock check.
- [x] T2 (AC-2): Resolve typed endpoints in `handleBuildRoute` and in the
  preferences Apply path, or show the inline error; make the button state
  obvious and dedupe `/route`. Files: `frontend/src/App.svelte`,
  `frontend/e2e/build-route.spec.ts`, `frontend/e2e/preferences.spec.ts`.
  **Resume note 2 (2026-12-06):** the delta is nearly green. With a fresh
  fixtures backend, Apply resolves the typed destination, returns to preview
  and fires exactly one `/route`; the only failure is `data-open` staying
  `true` (expected `false`) at `preferences.spec.ts:145`. Cause:
  `handlePrefsSheetApply` closes the sheet and sets `drawerOpen=false`, then
  after `await tick()` sets `suppressAutoOpen=false`, which lets BottomDrawer's
  route auto-open reopen it. Keep the drawer closed after Apply (leave
  `suppressAutoOpen=true`, as `handleBuildRoute` does) and do not re-enable it.
  Start from the delta; do not re-read the repo. Keep the map-picked/typed
  Build tests and the other 43 passing.
  **Resume note 3 (2026-12-06):** 43/44 e2e pass. The only failure is
  `build-route.spec.ts:163 typed destination text resolves on Build and issues
  exactly one route request`: after a map-picked destination, filling
  `Angerlohe` and tapping Build sends one `/route` with the **map-picked**
  coords, and the captured geocode queries are only `My location` /
  `Destination place` — no `/geocode?q=Angerlohe`. The typed text is not
  resolved. Fix the Build path: when the input text no longer matches
  `endCoordsLabel`, clear the stale `endCoords` and geocode the typed text
  before planning (exactly one `/route`). Also make `TYPED_DESTINATION` use
  coordinates **different** from the map-picked `DESTINATION` and assert the
  route body uses the typed coords, so the oracle cannot pass on stale coords.
- [x] T3 (AC-3): Hide/compact the search card while the preferences state is
  open, close the suggestion dropdown, and add safe-area bottom padding so
  “Walk your way” and Apply are visible and tappable at 390×844. Files:
  `frontend/src/App.svelte`, `frontend/src/lib/components/BottomDrawer.svelte`,
  `frontend/e2e/preferences.spec.ts`, `specs/product/046.../visual/`.
  **Resume note (2026-12-06):** the layout delta is close: 43/44 e2e pass, but
  the T3 changes regressed two Build tests in `build-route.spec.ts`:
  (a) `typed destination text resolves on Build…` fails again (typed
  `Angerlohe` does not produce the expected geocode/route result);
  (b) `an unmatched typed destination shows the inline error…` fails because
  `[data-testid="build-error"]` is absent after Build. Fix the Build error path
  and typed resolution without weakening the T3 layout changes; start from the
  delta; keep the preferences/drawer tests and the other 43 green.
- [x] T4 (AC-7): Select the whole value when either location input receives
  focus. Files: `frontend/src/lib/components/SearchInput.svelte`,
  `frontend/e2e/search.spec.ts`.
- [ ] T5 (manual-only) (AC-4/AC-5): Run pytest/ruff/mypy, frontend check/lint/unit,
  `make e2e`, strict acceptance and a live iPhone re-test.

**Green 2026-12-06:** commit `9c5100a`; full e2e (including typed Build with distinct coords and Apply returning to a closed preview), acceptance PASS.

**Green 2026-12-06:** commit `c91e9b0`; full e2e, layout and Build regressions green; acceptance PASS.

**Green 2026-12-06:** commit `fb5d4ea`; focus selects the whole value, full e2e 46/46, acceptance PASS.
