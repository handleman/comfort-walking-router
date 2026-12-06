# 047 Live Location, Build and Drawer Layout — Tasks

- [x] T0 (AC-6): **P0 hotfix** — make `Route.weather` nullable and guard every
  dereference (`App.svelte`, `RouteCard.svelte`, `ControlsContent.svelte`,
  `BottomDrawer.svelte`, `savedRoutes.ts`); add
  `frontend/e2e/weather-missing.spec.ts`. Recorded reason:
  `operator-exception` (live route returns `weather: null`; the unguarded read
  aborts Svelte's flush and freezes Edit/Apply/Build). Reproduced live with
  Дзяржынскага 19 → 16 (98 m): route rendered, then every tap was dead.
- [ ] T1 (AC-1): Keep the blue marker as **Pick start on map**. Make the origin
  automatic: `onLocationFound` updates the label + exact coordinates on
  meaningful fixes (about 25 m / 15 s) instead of only the first one; a typed
  suggestion, map pick or swap locks it; the retry banner re-arms it. Files:
  `frontend/src/App.svelte`, `frontend/e2e/geolocation.spec.ts`.
- [ ] T2 (AC-2): Resolve typed endpoints in `handleBuildRoute` and in the
  preferences Apply path, or show the inline error; make the button state
  obvious and dedupe `/route`. Files: `frontend/src/App.svelte`,
  `frontend/e2e/build-route.spec.ts`, `frontend/e2e/preferences.spec.ts`.
- [ ] T3 (AC-3): Hide/compact the search card while the preferences state is
  open, close the suggestion dropdown, and add safe-area bottom padding so
  “Walk your way” and Apply are visible and tappable at 390×844. Files:
  `frontend/src/App.svelte`, `frontend/src/lib/components/BottomDrawer.svelte`,
  `frontend/e2e/preferences.spec.ts`, `specs/product/046.../visual/`.
- [ ] T4 (AC-7): Select the whole value when either location input receives
  focus. Files: `frontend/src/lib/components/SearchInput.svelte`,
  `frontend/e2e/search.spec.ts`.
- [ ] T5 (AC-4/AC-5): Run pytest/ruff/mypy, frontend check/lint/unit,
  `make e2e`, strict acceptance and a live iPhone re-test.
