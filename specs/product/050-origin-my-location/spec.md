# 050 Automatic Origin Says "My location" — Spec

## What / Why

Live iPhone session (2026-12-07, after the 049 T1/T2 deploy): the map **marker
was in the correct place** (the walker's fix, at Дзяржынскага 19) but the
origin input still named `Вуліца Дзекабрыстаў 18`. So the GPS fix is right and
the label is **stale** — it was produced from an earlier fix and never
refreshed. Reverse-geocoding the correct fix returns
`Праспект Дзяржынскага 19` (verified against Mapbox), so this is not a
geocoder or GPS-accuracy problem.

The automatic origin therefore stops naming a street at all. While the origin
is automatic it reads **"My location"**; the marker and `/route` use the exact
latest fix. A street name appears only when the walker types, picks a
suggestion or picks on the map — i.e. when the app actually knows the place.
Independently, origin ownership becomes explicit (`auto`/`user`) so no
label/coordinate write can flip the automatic origin off and freeze the label
or `startCoords`.

## Scope

- `frontend/src/App.svelte`: the automatic-origin path sets the label to a
  single sentinel (`My location`) and writes the exact fix to `startCoords`
  immediately, without waiting for a reverse geocode. Replace the value-based
  `start !== automaticOriginLabel` guard with an explicit ownership flag
  (`originOwner: 'auto' | 'user'`) that only a real user action (typing,
  choosing a suggestion, map pick, swap) sets to `user`; the app's own
  label/coordinate writes never change ownership. Keep the 047 auto-origin
  refresh, retry and the 049 T2 fix ordering.
- `frontend/src/lib/components/SearchInput.svelte`: do not fetch suggestions
  for the automatic sentinel (no query for the literal text), so focusing the
  automatic origin does not show an irrelevant list; typing replaces the
  sentinel and searches normally. Dispatch the real user `edit` event. Keep
  the 049 T1 focus-only opening, option `mousedown` preventDefault and 047
  select-all.
- Tests: e2e for the sentinel, no-suggestion-on-focus, typing/picking locks
  the label, and the exact `/route` `start_coords`/marker on the **second**
  fix.
- Live iPhone re-check.

## Non-goals

- Guaranteeing a specific street/house number for a GPS fix within ~100 m of
  a boundary; the marker and route use the exact fix.
- Localizing the sentinel text (the UI is English today).
- Changing destination behavior, map picking or the 046 preferences.

## Acceptance Criteria

- [x] AC-1: While the origin is automatic, the input value is `My location`
  (no street), and focusing it does not issue a suggestion query for that
  text. Typing replaces it and searches.
- [x] AC-2: The start marker and the `/route` request's `start_coords` use the
  latest accepted fix, not the first one, and not a geocoded address.
- [x] AC-3: Choosing a suggestion or map-picking the start replaces
  `My location` with the chosen label and locks the origin; a later fix never
  overwrites it.
- [x] AC-4: e2e covers the sentinel/focus/typing/lock and exact-coordinate
  paths; full gates stay green.
- [ ] AC-5: A live iPhone re-test shows `My location` with the marker at the
  current position, and the built route starting from it.
