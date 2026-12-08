# 053 T1 — apply these edits exactly (keep every test, title and `expect`)

The anti-weakening guard compares the **number of `expect(` calls** in
`search.spec.ts` (currently 32). Do not remove any assertion; the same number
must remain. Change expected values only, plus the two `queries` assertions
noted below.

## search.spec.ts

### Test `automatic origin uses the sentinel, never searches it, and a selection locks it`

Add this stub before `page.goto('/')` (setup only, no assertion):

```ts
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
```

Then change only these lines:
1. `await expect(startInput).toHaveValue('My location')` →
   `await expect(startInput).toHaveValue('Automatic origin')`
2. The line `expect(queries).toEqual([])` →
   `expect(queries).toContain('Automatic origin')`
3. The following `await expect(listbox).toHaveCount(0)` (after focus) →
   `await expect(listbox).toBeVisible()`
4. `expect(queries).not.toContain('My location')` →
   `expect(queries).toContain('Automatic origin')`
   (keep the `expect(queries.some(...)).toBe(true)` line above it)
5. Keep every other assertion in the test unchanged (selection value, listbox
   count, the later-fix value).

### Test `map-picking the start replaces and locks the automatic sentinel`

Replace the fixed reverse stub with one that answers by coordinate:

```ts
  await page.route('**/geocode/reverse**', async (route) => {
    const url = new URL(route.request().url())
    const lat = Number(url.searchParams.get('lat') ?? '0')
    const picked = Math.abs(lat - 48.14) < 0.001
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: picked ? 'picked-place' : 'auto-place',
            label: picked ? 'Map-picked start' : 'Automatic origin',
            lat: picked ? 48.14 : 48.137,
            lng: picked ? 11.58 : 11.575,
            type: 'place',
            attribution: '© Mapbox',
          },
        ],
      },
    })
  })
```

Then `await expect(startInput).toHaveValue('My location')` →
`await expect(startInput).toHaveValue('Automatic origin')`. Keep the rest
(pick, `Map-picked start`, later fix).

### Test `mobile: a newer fix keeps the sentinel and leaves suggestions closed`

Add a two-label reverse stub (setup only):

```ts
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
```

Then: first `toHaveValue('My location')` → `toHaveValue(labels[0])`; set
`index = 1` before the newer fix; second `toHaveValue('My location')` →
`toHaveValue(labels[1])`. Keep both listbox-count assertions.

## geolocation.spec.ts — value substitutions (keep every test, title and `expect`)

- "the automatic origin refreshes as the fix improves":
  `toHaveValue('My location')` (first) → `toHaveValue(labels[0])`;
  `toHaveValue('My location')` (second) → `toHaveValue(labels[1])`.
- "a manual origin locks out later automatic fixes":
  `toHaveValue('My location')` → `toHaveValue(labels[0])`.
- "routing uses the latest exact fix, not geocoded coordinates":
  first → `toHaveValue('Fix 48.13700')`; second → `toHaveValue('Fix 48.14700')`.
- "the retry banner re-arms an automatic origin after a manual choice":
  first → `toHaveValue('Automatic origin')`; after retry →
  `toHaveValue('Retry origin')`; `.toBe('My location')` → `.toBe('Retry origin')`;
  after the newer fix → `toHaveValue('Refreshed after retry')`.

If any expected label does not match what the mocked reverse response returns,
fix the **mock setup**, never the number of assertions.
