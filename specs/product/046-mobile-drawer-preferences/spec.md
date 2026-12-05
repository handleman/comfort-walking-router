# 046 Mobile Drawer Preferences — Spec

Status: implemented (2026-12-05; strict acceptance PASS, 35 e2e).

## What / Why

The mobile preferences are a separate 604 px modal with a dimming scrim, opened
over the results drawer. The Figma frames `6:57` (preferences) and `6:53`
(preview) show one bottom drawer with two states: edit preferences, tap Apply,
build, then return to the walk preview. The modal also has a real bug: tapping
**More shade** or **More sun** does not change the selection. And the Figma
preferences frame includes **Extra walking time**, which 041 deliberately
omitted; the route API currently returns one route with no fastest comparison.

This spec replaces the modal with the two-state drawer and makes the extra-time
budget a real routing preference: up to two Mapbox alternatives are scored and
the most comfortable route within the chosen budget is chosen. The preview
shows the fastest-route comparison only when the chosen walk is longer.

## Decisions (grilled, 2026-11-29)

- **Surface:** one mobile bottom drawer, two states. Preferences 604 px, preview
  360 px; height + cross-fade (~220 ms, reduced-motion aware). No scrim, no
  second dialog. Desktop `ComfortPanel` unchanged.
- **Staging:** shade, quieter and extra time change local draft state; only
  **Apply preferences** commits, saves, builds/replans, and returns to preview.
  X, Escape or the drawer handle discards the draft and returns to preview (or
  the builder when there is no route).
- **Apply/loading:** with both endpoints, Apply shows the existing full-screen
  042 spinner, builds, then switches to the 6:53 preview. No endpoints: save and
  return to the builder without a spinner. Build failure: stay on preferences
  with the error.
- **Shade:** More shade = `hot`, Balanced = `balanced`, More sun = `cloudy`.
  Both direction buttons must update selection (`aria-pressed`) and the next
  route; the current no-op selection is a defect to fix.
- **Extra walking time:** stops `0 / 5 / 10 / 15`, default **0** (“No detour”),
  persisted in prefs and the local/JSON sync. Label “Up to N min”.
- **Routing:** when N > 0, request up to two Mapbox walking alternatives and
  score every candidate with the existing corridor/comfort logic, in parallel,
  under one shared 10 s corridor budget. Choose the highest comfort whose
  duration is ≤ fastest + N minutes; tie-break shorter duration then distance.
  If none fit, use the fastest route. N = 0 keeps today's single-route path.
- **Comparison:** return `fastest_duration_s` / `fastest_distance_m`; the
  preview renders “Fastest route · X min / Y km” only when the chosen route is
  longer. When chosen is fastest, hide the line.
- **Cache:** the route cache key includes `preference`, `avoid_traffic`,
  `prefer_lit`, `max_extra_minutes` and coordinates; bump `CACHE_VERSION`.
- **Visual:** 90 % regions for both drawer states at 390×844, cropped from the
  cached 6:57/6:53 frames. Baselines live in this spec's `visual/` directory.

## Contract sketch

```json
// POST /route
{"max_extra_minutes": 5}          // 0 | 5 | 10 | 15

// RouteResponse additions
{"fastest_duration_s": 1200.0, "fastest_distance_m": 1500.0}
```

`max_extra_minutes` is optional (default 0). `fastest_*` are optional for older
clients and equal the chosen route when no alternative was requested.

## Acceptance Criteria

- [ ] AC-1: **One drawer, two states.** Mobile shows a 604 px preferences state
  and a 360 px preview state in the same bottom drawer; no scrim or separate
  dialog. Edit opens preferences, Apply returns to preview, and the height +
  content transition respects reduced motion. Desktop is unchanged.
- [ ] AC-2: **Interactive preferences.** Weather, Sun & shade, Quieter streets
  and Extra walking time are usable in the drawer; More shade and More sun both
  change selection and the applied route. Changes stage until Apply; X, Escape
  and the handle discard them. Apply follows the build/no-route rules above.
- [ ] AC-3: **Extra time end-to-end.** The slider persists and reaches
  `/route`; alternatives are requested and scored under the shared budget; the
  most comfortable route within fastest + N is chosen, with the fastest route as
  fallback; the preview shows the fastest comparison only for a real detour;
  the cache key includes the new preferences.
- [ ] AC-4: **Visual parity and accessibility.** Both drawer states match the
  cached 6:57/6:53 crops at ≥90 % on 390×844; controls are keyboard/ARIA
  accessible; reduced motion is honoured.
- [ ] AC-5: **Verification.** App gates, backend/contract tests, e2e, strict
  acceptance and the 90 % visual regions are green; 041 T5 is marked
  superseded and the old modal is removed; no regression in 001–045.

## Non-goals

- Desktop redesign; the inline `ComfortPanel` stays.
- More than two provider alternatives, or generating custom detours via
  waypoints.
- Accounts, cloud preference sync beyond the existing local/JSON sync.
- Changing the comfort score formula or the 90-day/300-route saved-route
  policies.
