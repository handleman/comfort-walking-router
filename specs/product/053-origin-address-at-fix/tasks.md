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

**Paste these bodies verbatim (2026-12-08).** Keep every title; do not delete,
skip or rename a test. Only the three bodies below change.

Test `automatic origin uses the sentinel, never searches it, and a selection
locks it`:
```ts
test('automatic origin uses the sentinel, never searches it, and a selection locks it', async ({
  page,
  context,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.route('**/geocode/reverse**', async (route) => {
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'auto-place',
            label: 'Automatic origin',
            lat: 48.137,
            lng: 11.575,
            type: 'place',
            attribution: '© Mapbox',
          },
        ],
      },
    })
  })
  await page.route('**/geocode?**', async (route) => {
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'chosen-place',
            label: 'Marienplatz, Munich',
            value: 'Marienplatz, Munich',
            lat: 48.137,
            lng: 11.575,
            type: 'place',
            attribution: '© Mapbox',
          },
        ],
      },
    })
  })
  await page.goto('/')

  const startInput = page.locator('input[placeholder="e.g. Marienplatz, Munich"]')
  const listbox = page.locator('[role="listbox"]')
  const option = page.getByRole('option', { name: 'Marienplatz, Munich' })

  await expect(startInput).toHaveValue('Automatic origin')
  await expect(listbox).toHaveCount(0)
  await startInput.focus()
  await expect(listbox).toBeVisible()
  await startInput.fill('Marienplatz')
  await expect(option).toBeVisible()
  await option.click()
  await expect(startInput).toHaveValue('Marienplatz, Munich')
  await expect(listbox).toHaveCount(0)

  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })
  await page.waitForTimeout(400)
  await expect(startInput).toHaveValue('Marienplatz, Munich')
})
```

Test `map-picking the start replaces and locks the automatic sentinel`: only
replace `toHaveValue('My location')` with `toHaveValue('Automatic origin')`.

Test `mobile: a newer fix keeps the sentinel and leaves suggestions closed`:
```ts
test('mobile: a newer fix keeps the sentinel and leaves suggestions closed', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  const labels = ['First fix, Munich', 'Better fix, Munich']
  let index = 0
  await page.route('**/geocode/reverse**', async (route) => {
    const label = labels[index] ?? labels[1]
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'auto-place',
            label,
            lat: index === 0 ? 48.137 : 48.147,
            lng: index === 0 ? 11.575 : 11.581,
            type: 'place',
            attribution: '© Mapbox',
          },
        ],
      },
    })
  })
  await page.goto('/')

  const startInput = page.locator('input[placeholder="e.g. Marienplatz, Munich"]')
  const listbox = page.locator('[role="listbox"]')
  await expect(startInput).toHaveValue(labels[0])
  await expect(listbox).toHaveCount(0)

  index = 1
  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })
  await expect(startInput).toHaveValue(labels[1])
  await expect(listbox).toHaveCount(0)
})
```
