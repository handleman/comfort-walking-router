# 053 Origin Shows the Address at the Marker Fix — Spec

## What / Why

Live iPhone session (2026-12-07, after 050/051): the origin read `My location`
while the walker stood at a building and the marker was on it. The walker wants
the **address of the marker's fix**, e.g. `проспект Дзержинского 19`, not a
generic label. Reverse-geocoding the correct fix returns the building address
(verified against Mapbox), so the label can and should be the address.

The 050 sentinel was a workaround for the frozen-label bug. That bug is fixed
(origin ownership is explicit and only real user actions lock it), so the
address can come back: on every accepted fix, reverse-geocode the **exact fix**
the marker uses and write that label with its coordinates. The label and the
marker then describe the same point.

## Scope

- `frontend/src/App.svelte`: in `refreshAutomaticOrigin`, restore
  `reverseLabel(coords)` for the automatic origin, fall back to the coordinate
  string when geocoding fails, and write `start = label` + `setStartCoords(coords)`
  together. Keep the explicit ownership flag (050) and the 049 refresh rules.
- `frontend/src/lib/components/TopSearchCard.svelte`: drop the static
  `My location` marker-label text so the origin row shows the address once
  (the icon button keeps its `aria-label`).
- `frontend/src/lib/search/suggestions.ts`,
  `frontend/src/lib/components/SearchInput.svelte`: remove the sentinel
  (`AUTOMATIC_ORIGIN_LABEL`, the sentinel query skip and the `autoLabel` prop);
  the origin value is a real address again. Keep the 049 focus-only popup and
  the option `mousedown` preventDefault.
- Tests: `frontend/e2e/geolocation.spec.ts` and `frontend/e2e/search.spec.ts`
  expect the mocked reverse labels again and the second fix's marker/route.
- Live iPhone re-check.

## Non-goals

- Guaranteeing a house number when the fix is between buildings; the marker and
  route use the exact fix, and the label is its nearest address.
- Changing destination behavior, walk mode or the drawer.

## Acceptance Criteria

- [x] AC-1: The automatic origin shows the reverse-geocoded address of the
  exact latest fix, updating with the fix; the start marker and `/route`
  `start_coords` still equal that fix. A typed/selected/map-picked origin locks
  and is never overwritten.
- [x] AC-2: The origin row does not duplicate `My location`; on load the
  prefilled address does not open the suggestion list (049 AC-1), focusing
  opens it, and typing searches.
- [x] AC-3: e2e covers the two-fix label + marker + `start_coords`, the lock,
  and the closed-on-load/focus-open paths; full gates stay green.
- [ ] AC-4: A live iPhone re-test shows the address at the marker (e.g.
  `проспект Дзержинского 19` when standing there) and the route from it.
