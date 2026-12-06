# 049 Origin Prefill and Suggestion Popup — Spec

## What / Why

Live iPhone session (2026-12-06, 22:45): the origin input was prefilled with
`Вуліца Дзекабрыстаў 18` while the walker was at Дзяржынскага 19, and the
suggestion list was already open, covering the map. Two causes:

1. `SearchInput.runSearch()` sets `open = results.length > 0` for every
   programmatic prefill, even without focus. The origin prefill therefore opens
   the popup on load.
2. The geolocation request may reuse a cached/coarse position. A fresh
   high-accuracy fix at Дзяржынскага 19 reverse-geocodes to
   `Праспект Дзяржынскага 19`; a cached fix at a neighbouring street does not.

There is also a manual-repro caveat: tapping the prefilled origin intentionally
opens the list (focus), so the fix must distinguish programmatic prefill from
user focus.

## Scope

- `SearchInput`: the popup opens only when the input is focused or the user is
  typing. A programmatic `query` change (reverse-geocode prefill) updates the
  value without opening the list. Blur/Escape/closeToken close it; focus
  reopens it. Keep the 047 focus-select behavior.
- Geolocation: request a fresh high-accuracy fix (`maximumAge: 0`) for the
  initial locate and the watch; keep the 047 auto-origin refresh and manual
  lock. A coarse first fix may be replaced by the next meaningful fix.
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
- [ ] AC-2: Geolocation requests a fresh high-accuracy fix (`maximumAge: 0`) and
  an improved fix refreshes the automatic origin label/coords; a manual origin
  is never overwritten.
- [ ] AC-3: Mobile e2e covers the closed-on-load/focus-open/close paths and the
  origin refresh; full gates stay green.
- [ ] AC-4: A live iPhone re-test confirms the popup stays closed on load and
  the origin reflects the latest fix.
