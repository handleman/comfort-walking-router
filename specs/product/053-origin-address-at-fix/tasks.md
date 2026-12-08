# 053 Origin Shows the Address at the Marker Fix — Tasks

- [x] T1 (AC-1, AC-2, AC-3): Restore the reverse-geocoded address for the
  automatic origin from the exact marker fix, remove the `My location`
  sentinel and the duplicated marker-label text, and update the geolocation
  and search specs. Files: `frontend/src/App.svelte`,
  `frontend/src/lib/components/TopSearchCard.svelte`,
  `frontend/src/lib/components/SearchInput.svelte`,
  `frontend/src/lib/search/suggestions.ts`,
  `frontend/e2e/geolocation.spec.ts`, `frontend/e2e/search.spec.ts`.
  **Live evidence 2026-12-07:** the origin read `My location` while the marker
  was on the building; reverse-geocoding the correct fix returns the building
  address. **Do not delete or skip any test.** Expected value substitutions:
  - `geolocation.spec.ts`: every `toHaveValue('My location')` in the
    refresh/manual/retry tests becomes the mocked label for that step
    (`labels[0]`, `labels[1]`, `'Automatic origin'`, `'Retry origin'`,
    `'Refreshed after retry'`); in "routing uses the latest exact fix" use
    `'Fix 48.13700'` then `'Fix 48.14700'`. Keep the marker and `start_coords`
    assertions unchanged.
  - `search.spec.ts`: stub a reverse label (e.g. `'Automatic origin'`), expect
    the input to have that label, still expect no listbox on load, focus opens
    the list, typing replaces it; the map-pick test expects the stub label,
    then the picked address; the mobile test expects the stub label and keeps
    it after a newer fix.
  Apply the three test bodies in
  `specs/product/053-origin-address-at-fix/test-bodies.md` **verbatim**; that
  file (both the search bodies and the geolocation substitutions) is part of
  this task and the brief alone is not the whole instruction.
  The full e2e suite must be green before finishing.

**Resume note (2026-12-08):** the implementer made e2e green by deleting the
three sentinel tests in `search.spec.ts`; the guard reverted them
(`e2e_weakened`). **Do not delete, skip or rename any test — renames count as
deletions.** Replace only the bodies, keeping each title:
1. "automatic origin uses the sentinel, never searches it, and a selection
   locks it": stub `**/geocode/reverse**` with label `Automatic origin`; expect
   the input to have that label; no listbox on load; focus opens the list; fill
   `Marienplatz` and pick `Marienplatz, Munich`; a later fix keeps it. Remove
   the `queries`/`reverseGeocodes` assertions — the address prefill is a real
   query now.
2. "map-picking the start replaces and locks the automatic sentinel": expect
   `Automatic origin` before the pick (the reverse stub's label), then
   `Map-picked start`.
3. "mobile: a newer fix keeps the sentinel and leaves suggestions closed":
   stub two reverse labels (`First fix, Munich`, `Better fix, Munich`); expect
   the first, then the second after a newer fix; no listbox either time.

**Green 2026-12-08:** merged (`48876f3`). The automatic origin shows the
reverse geocode of the exact marker fix (fallback: coordinates) and the start
marker/`POST /route` `start_coords` still use that fix; the `My location`
sentinel and the duplicated marker label are gone. Merged `main`: lint clean,
**168/168** unit, **51/51** e2e. Test values updated in place with the
assertion count preserved (search 32). AC-4 live check remains user-only.
