# 053 T1 — the three test bodies (apply verbatim, keep the titles)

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

## geolocation.spec.ts — exact value substitutions (keep every test and title)

- Test "the automatic origin refreshes as the fix improves":
  `toHaveValue('My location')` (first) → `toHaveValue(labels[0])`;
  `toHaveValue('My location')` (second) → `toHaveValue(labels[1])`.
- Test "a manual origin locks out later automatic fixes":
  `toHaveValue('My location')` → `toHaveValue(labels[0])`.
- Test "routing uses the latest exact fix, not geocoded coordinates":
  `toHaveValue('My location')` (first) → `toHaveValue('Fix 48.13700')`;
  `toHaveValue('My location')` (second) → `toHaveValue('Fix 48.14700')`.
- Test "the retry banner re-arms an automatic origin after a manual choice":
  `toHaveValue('My location')` (first) → `toHaveValue('Automatic origin')`;
  `toHaveValue('My location')` (after retry) → `toHaveValue('Retry origin')`;
  `.toBe('My location')` → `.toBe('Retry origin')`;
  `toHaveValue('My location')` (after the newer fix) →
  `toHaveValue('Refreshed after retry')`.

Do not drop assertions. Every `expect(` that exists before must exist after;
the only change is the expected value.
