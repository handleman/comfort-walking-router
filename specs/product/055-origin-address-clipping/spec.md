# 055 Origin Address Must Not Clip — Spec

## What / Why

Live iPhone (2026-12-08): the origin shows the reverse-geocoded address, but the
Mapbox label includes the city/postcode/country suffix
(`Вуліца Дзекабрыстаў 18, Minsk 220069, Belarus`). The input row cuts it
mid-glyph at the right edge ("Вуліца Дзекабрыстаў 18, |") with no ellipsis, so
it reads as broken. The essential part is the street + house number.

## Scope

- `frontend/src/App.svelte`: for the **automatic** origin, shorten the
  reverse-geocoded label to its first two comma-separated parts (street +
  number), e.g. `Вуліца Дзекабрыстаў 18`. Keep the full label for a
  typed/selected/map-picked origin and keep the exact coordinates.
- `frontend/src/lib/components/TopSearchCard.svelte`: the origin input must not
  cut mid-glyph; if a value still overflows, end with an ellipsis and fit more
  of it (smaller origin font / narrower marker button), without hiding the
  house number.
- `frontend/e2e/search.spec.ts` (and the visual capture if it covers the card):
  a long automatic address fits or ends with an ellipsis at 390 px, and
  focusing the input reveals the full value with select-all.
- Live iPhone re-check.

## Non-goals

- The reverse geocoder's choice of street (it is the nearest address to the
  fix); routing keeps the exact fix.
- The destination row, the drawer or desktop layout.

## Acceptance Criteria

- [ ] AC-1: On a 390 px viewport the automatic origin shows the street + house
  number without a mid-glyph cut; an overflowing value ends with an ellipsis.
- [ ] AC-2: Focusing the origin reveals the full value (native scroll), the 049
  focus-only popup still opens, and the 047 select-all still works.
- [ ] AC-3: e2e covers the shortened label and the no-clip/ellipsis layout;
  full gates stay green.
- [ ] AC-4: A live iPhone re-test shows the address readable in the input.
