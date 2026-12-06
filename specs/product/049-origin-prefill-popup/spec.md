# 049 Origin Prefill and Suggestion Popup — Spec

## What / Why

Live iPhone session (2026-12-06, 22:45): the origin input was prefilled with
`Вуліца Дзекабрыстаў 18` while the walker was at Дзяржынскага 19, and the
suggestion list was already open, covering the map. Two causes:

1. `SearchInput.runSearch()` sets `open = results.length > 0` for every
   programmatic prefill, even without focus. The origin prefill therefore opens
   the popup on load.
2. The origin label/`startCoords` freeze on the first fix while the marker keeps
   following the latest fix. The live session shows the marker correctly at
   Дзяржынскага 19 and the input still reading `Вуліца Дзекабрыстаў 18`; GPS is
   correct, so this is origin-state synchronization, not a GPS-quality problem.

There is also a manual-repro caveat: tapping the prefilled origin intentionally
opens the list (focus), so the fix must distinguish programmatic prefill from
user focus.

## Scope

- `SearchInput`: the popup opens only when the input is focused or the user is
  typing. A programmatic `query` change (reverse-geocode prefill) updates the
  value without opening the list. Blur/Escape/closeToken close it; focus
  reopens it. Keep the 047 focus-select behavior.
- Origin state: the marker and the automatic origin use the **same latest
  fix**. On every fix whose origin is still automatic (or whose text still
  equals the automatic label), update both the label and `startCoords`; the
  route’s `start_coords` must equal the marker position. A typed/selected/map-
  picked origin stays locked. `maximumAge: 0`/high accuracy may be kept, but
  GPS quality is not the cause.
- Tests: load with a reverse mock -> no listbox; focus -> listbox; blur/Escape
  -> closed; a geolocation jump updates the auto origin; a manual origin is not
  overwritten.
- Live iPhone re-test.

## Non-goals

- Guaranteeing the reverse geocoder's street number when the GPS fix itself is
  on a neighbouring street; the marker/routing use the exact fix.
- Changing the map-pick builder or the 046 preferences.

## Acceptance Criteria

- [ ] AC-1: On load with a prefilled origin, no suggestion listbox is visible
  and the map is unobstructed. Focusing or typing opens the list; blur/Escape
  closes it; a selection still sets the origin.
- [ ] AC-2: The map marker and the automatic origin use the same latest fix:
  a later fix updates the input label **and** `startCoords` (the `/route`
  `start_coords` equals the marker), even if the programmatic prefill previously
  flipped `originAutomatic` false. A manual origin is never overwritten.
- [ ] AC-3: Mobile e2e covers the closed-on-load/focus-open/close paths and the
  origin refresh; full gates stay green.
- [ ] AC-4: A live iPhone re-test confirms the popup stays closed on load and
  the origin reflects the latest fix.
