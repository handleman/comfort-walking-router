# 047 Live Location, Build and Drawer Layout — Tasks

- [x] T0 (AC-6): **P0 hotfix** — make `Route.weather` nullable and guard every
  dereference (`App.svelte`, `RouteCard.svelte`, `ControlsContent.svelte`,
  `BottomDrawer.svelte`, `savedRoutes.ts`); add
  `frontend/e2e/weather-missing.spec.ts`. Recorded reason:
  `operator-exception` (live route returns `weather: null`; the unguarded read
  aborts Svelte's flush and freezes Edit/Apply/Build). Reproduced live with
  Дзяржынскага 19 → 16 (98 m): route rendered, then every tap was dead.
- [ ] T1 (AC-1): Make the blue control “Use my location” and add a separate
  `Pick start on map` control; update `frontend/src/lib/components/TopSearchCard.svelte`
  and `frontend/src/App.svelte`.
  Cover in `frontend/e2e/geolocation.spec.ts` and `frontend/e2e/build-route.spec.ts`.
- [ ] T2 (AC-1): Refresh the auto origin on better fixes until a manual origin
  is chosen; keep routing coordinates exact. Cover in
  `frontend/e2e/geolocation.spec.ts`.
- [ ] T3 (AC-2): Resolve typed endpoints in `handleBuildRoute` and in the
  preferences Apply path, or show the inline error; make the button state
  obvious and dedupe `/route`; tests in `frontend/e2e/build-route.spec.ts` and
  `frontend/e2e/preferences.spec.ts`.
- [ ] T4 (AC-3): Fix the preferences/top-card overlap and safe-area tap target;
  capture 390×844 screenshots and update `specs/product/046.../visual/`.
- [ ] T5 (AC-4/AC-5): Run pytest/ruff/mypy, frontend check/lint/unit,
  `make e2e`, strict acceptance and a live iPhone re-test.
