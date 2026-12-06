# 049 Origin Prefill and Suggestion Popup — Plan

1. Add a `focused` state to `SearchInput`; `runSearch` sets
   `open = results.length > 0 && focused`; focus sets `focused = true` and
   opens when suggestions exist; blur sets `focused = false` and closes.
   Preserve `closeToken`, selection and the 047 select-all.
2. Add `maximumAge: 0` (and `enableHighAccuracy: true`) to the initial
   `map.locate` and the watch; keep `onLocationFound`'s auto-origin refresh and
   the manual lock.
3. Extend `frontend/e2e/search.spec.ts`/`geolocation.spec.ts`: prefilled
   origin has no listbox; focus opens; Escape/blur closes; geolocation jump
   updates the auto origin; a manual origin survives a later fix.
4. Run the full gates and the live iPhone re-test.
