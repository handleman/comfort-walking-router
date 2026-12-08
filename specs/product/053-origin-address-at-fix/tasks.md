# 053 Origin Shows the Address at the Marker Fix — Tasks

- [ ] T1 (AC-1, AC-2, AC-3): Restore the reverse-geocoded address for the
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
  The full e2e suite must be green before finishing.
