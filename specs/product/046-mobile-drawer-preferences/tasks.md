# 046 Mobile Drawer Preferences — Tasks

- [x] T1 (AC-1): **Two-state drawer shell.** Replace the `PreferencesSheet`
  modal/scrim with a `preferences` mode inside `frontend/src/lib/components/BottomDrawer.svelte`:
  604 px preferences body, 360 px preview body, height + cross-fade animation,
  reduced-motion guard, mobile only, and the existing `data-testid`s retained.
  Open from `prefs-edit`; Apply returns to preview. Verify with
  `frontend/e2e/preferences.spec.ts` and `npm --prefix frontend run check`.
- [x] T2 (AC-2): **Interactive preferences and staging.** Move weather, Sun &
  shade, Quieter streets and the new Extra walking time slider
  (0/5/10/15, default 0) into the drawer; fix both More shade and More sun so
  selection changes, stage values until Apply, and discard on X/Escape/handle.
  Apply builds with the 042 overlay and returns to preview; no endpoints saves
  and returns; failure stays with the error. Cover in `frontend/e2e/preferences.spec.ts`
  and a Vitest component/state test.
- [x] T3 (AC-3): **Alternative route selection API.** Add
  `max_extra_minutes` to `app/main.py`/`contracts/route.json`; request up to two
  Mapbox alternatives, score all candidates in parallel under one 10 s budget,
  choose most-comfortable-within-fastest+N with fastest fallback, return
  `fastest_duration_s`/`fastest_distance_m`, explain detour/fallback, extend the
  cache key and bump `CACHE_VERSION`. Tests in `tests/test_route_alternatives.py`
  and the contract test.
- [x] T4 (AC-3): **Frontend extra-time wiring.** Persist `max_extra_minutes` in
  `frontend/src/lib/savedStore.ts`/`savedRoutes.ts`, send it with `/route`,
  include fastest fields in `RouteSnapshot`, and render the preview's
  “Fastest route · X min / Y km” line only when the chosen route is longer.
  Cover with `frontend/src/lib/*.test.ts` and `frontend/e2e/preferences.spec.ts`.
- [ ] T5 (AC-4): **Mobile visual and accessibility gate.** Capture 390×844
  screenshots to `frontend/test-results/046-prefs-mobile.png` and
  `frontend/test-results/046-preview-mobile.png`; the operator-owned
  `design.toml` and 6:57/6:53 baselines are already in place. Verify the two
  regions are ≥90 %, add reduced-motion and keyboard/ARIA assertions for the
  shade group, slider and toggle, and keep `npm --prefix frontend run check`
  green.
- [ ] T6 (AC-5): **Verification.** Remove the old `PreferencesSheet` modal,
  run pytest/ruff/mypy, frontend check/lint/unit, `make e2e`, strict acceptance
  and the 90 % visual regions, and confirm no regression in 001–045. (041 T5 is
  already marked superseded by the operator; docs stay outside the run scope.)
