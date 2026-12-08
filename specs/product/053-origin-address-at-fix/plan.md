# 053 Origin Shows the Address at the Marker Fix — Plan

1. `App.svelte`: in the auto-origin drain, `label = await reverseLabel(lat, lng)
   || '<lat>, <lng>'`; if ownership is still `auto` and the request token is
   current, set `start = label` then `setStartCoords(coords)`. Keep the label
   before/after ordering irrelevant now that ownership is explicit. Do the same
   in `retryLocate` (keep the newest fix; let the drain write the label).
2. `TopSearchCard.svelte`: remove the `marker-label` span text (icon only);
   keep the button's `aria-label="Pick start on map"`. Remove `autoLabel`.
3. `SearchInput.svelte`: remove `autoLabel`, the sentinel branch in
   `runSearch`, and the sentinel guard in `onFocus`. Keep focus-only opening,
   `on:mousedown|preventDefault`, Escape/blur and select-all.
4. `suggestions.ts`: delete `AUTOMATIC_ORIGIN_LABEL` and the skip query.
5. Tests: restore the reverse-label expectations and keep the two-fix
   marker/`start_coords` assertions; the prefill test asserts closed on load
   and open on focus with a stubbed reverse label.
6. `make e2e` + `make swarm-test`, then the live iPhone re-test.
