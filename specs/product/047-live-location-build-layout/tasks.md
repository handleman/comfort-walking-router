# 047 Live Location, Build and Drawer Layout — Tasks

- [ ] T1 (AC-1): Make the blue control “Use my location” and add a separate
  `Pick start on map` control; update `TopSearchCard.svelte`/`App.svelte`.
  Cover in `frontend/e2e/geolocation.spec.ts` and `frontend/e2e/build-route.spec.ts`.
- [ ] T2 (AC-1): Refresh the auto origin on better fixes until a manual origin
  is chosen; keep routing coordinates exact. Cover in
  `frontend/e2e/geolocation.spec.ts`.
- [ ] T3 (AC-2): Resolve typed endpoints in `handleBuildRoute` or show the
  inline error; make the button state obvious and dedupe `/route`; tests in
  `frontend/e2e/build-route.spec.ts`/`preferences.spec.ts`.
- [ ] T4 (AC-3): Fix the preferences/top-card overlap and safe-area tap target;
  capture 390×844 screenshots and update `specs/product/046.../visual/`.
- [ ] T5 (AC-4/AC-5): Run pytest/ruff/mypy, frontend check/lint/unit,
  `make e2e`, strict acceptance and a live iPhone re-test.
