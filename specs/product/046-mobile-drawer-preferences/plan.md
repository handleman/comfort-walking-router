# 046 Mobile Drawer Preferences — Plan

## Approach

1. **Drawer two-state shell.** Give `BottomDrawer` a `mode` (`preview` |
   `preferences`) and a `draft` set of preferences. Preferences renders a
   604 px body; preview keeps the 360 px result body. Animate height + content
   with a 220 ms transition and a `prefers-reduced-motion` guard. Remove the
   `PreferencesSheet` scrim/modal; keep the `prefs-sheet`, `prefs-close`,
   `prefs-edit`, `prefs-apply`, `shade-*` and `quieter-*` test ids so existing
   acceptance checks still address the controls.
2. **Preferences content.** Move the sheet body (weather, shade segment,
   quieter toggle) into a drawer-owned component and add the extra-time slider
   (`0/5/10/15`, native range semantics, “No detour” / “Up to N min”). The
   parent stages values; Apply commits, X/Escape/handle restores.
3. **Route API.** Add `max_extra_minutes` to `RouteRequest`; request
   `alternatives` from Mapbox when N > 0; score each candidate with the existing
   corridor/comfort logic in parallel under one 10 s deadline; pick by comfort
   then duration/distance; return `fastest_duration_s`/`fastest_distance_m`;
   explain detour/fallback. Extend the cache key and bump `CACHE_VERSION`.
4. **Frontend routing.** Send the preference, consume the fastest fields, add
   the fastest line to the preview, and include the new field in the saved
   snapshot and local prefs/sync types.
5. **Visual gate.** Capture 390×844 screenshots of both states to
   `frontend/test-results/046-prefs-mobile.png` and
   `046-preview-mobile.png`; compare the drawer regions to the cached 6:57/6:53
   baselines at ≥90 %.
6. **Verification.** Backend/contract tests, Vitest, e2e interaction matrix,
   `make e2e`, strict acceptance and the visual regions; mark 041 T5 superseded.

## Risks

- Alternatives double the corridor work. The shared 10 s budget and parallel
  scoring bound it; a candidate without corridor data falls back to the
  weather/tag score.
- The Figma drawer and the app's existing drawer have different heights and
  chrome; the visual region is limited to the drawer so the map/tiles do not
  count.
- The stage/apply state can drift if the drawer is reopened; the spec makes the
  draft reset on open and on close.
- Fixtures need an alternative route; without it the extra-time e2e can only
  assert the request/fields, not the chosen detour.
