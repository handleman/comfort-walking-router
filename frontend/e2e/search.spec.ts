import { expect, test } from '@playwright/test'

import { enableFixturesMode, planRoute, setGeolocation } from './helpers'

test('search page loads with fixtures and Munich geolocation', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  // Auto-plan (T16/AC-8): typing alone does not arm it — both endpoints must
  // be *selected suggestions*, so use planRoute and wait for the auto-fired
  // POST /route.
  const status = await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  expect(status).toBe(200)
  await expect(page.locator('section.route-summary')).toBeVisible()
})

test('a routed walk shows the OSM comfort data behind its score', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const status = await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  expect(status).toBe(200)
  await expect(page.locator('section.route-summary')).toBeVisible()

  // 001 AC-2: the explanation has to name the data it actually used. The
  // fixture corridor is 5 ways with 2 trees, so shade 0.60 / quiet 0.80.
  await expect(page.locator('section.route-summary')).toContainText('Comfort data: OSM corridor')
  await expect(page.locator('section.route-summary')).toContainText('shade 0.60')
  await expect(page.locator('section.route-summary')).toContainText('quiet 0.80')
})

test('a routed walk shows the comfort profile legend and bands', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  // Auto-plan (T16/AC-8): typing alone does not arm it — both endpoints must
  // be *selected suggestions*, so use planRoute and wait for the auto-fired
  // POST /route.
  const status = await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  expect(status).toBe(200)
  await expect(page.locator('section.route-summary')).toBeVisible()

  await expect(page.locator('.comfort-legend')).toBeVisible()

  // 028 T5 AC-4: at least two distinct comfort-band classes must be present.
  const bandClasses = await page.locator('.comfort-band').evaluateAll((els) => {
    const seen = new Set<string>()
    for (const el of els) {
      for (const name of Array.from(el.classList)) {
        if (name !== 'comfort-band') seen.add(name)
      }
    }
    return Array.from(seen)
  })
  expect(bandClasses.length).toBeGreaterThan(1)

  // 028 T5 AC-5: one tooltip/label must show a `.../100` score.
  await expect(page.locator('.comfort-segments')).toContainText(/\/100/)
})

test('focusing a filled location input selects its whole value', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  // planRoute picks suggestions in both fields, leaving each input filled.
  const status = await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  expect(status).toBe(200)

  for (const placeholder of ['e.g. Marienplatz, Munich', 'e.g. Englischer Garten']) {
    const input = page.locator(`input[placeholder="${placeholder}"]`)
    await input.focus()
    const value = await input.inputValue()
    expect(value).not.toBe('')
    await expect
      .poll(() =>
        input.evaluate((el) => {
          const field = el as HTMLInputElement
          return { start: field.selectionStart, end: field.selectionEnd }
        }),
      )
      .toEqual({ start: 0, end: value.length })
  }
})

test('prefilled origin stays closed until focus, then a selection sets the origin', async ({
  page,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  // The automatic origin is a coordinate string with no suggestions. Give the
  // prefilled label a suggestion so a later focus can open the list.
  await page.route('**/geocode?**', async (route) => {
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'prefill-place',
            label: 'Marienplatz, Munich',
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

  await expect(startInput).not.toHaveValue('')
  await expect(listbox).toHaveCount(0)

  await startInput.focus()
  await expect(listbox).toBeVisible()
  await expect(option).toBeVisible()

  await startInput.press('Escape')
  await expect(listbox).toHaveCount(0)

  await startInput.blur()
  await startInput.focus()
  await expect(listbox).toBeVisible()

  await startInput.blur()
  await expect(listbox).toHaveCount(0)
  await startInput.focus()
  await expect(listbox).toBeVisible()
  await option.click()
  await expect(startInput).toHaveValue('Marienplatz, Munich')
  await expect(listbox).toHaveCount(0)
})

test('mobile: prefilled origin opens only on focus and refreshes without opening', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.route('**/geocode?**', async (route) => {
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'prefill-place',
            label: 'Marienplatz, Munich',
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

  await expect(startInput).not.toHaveValue('')
  await expect(listbox).toHaveCount(0)

  await startInput.focus()
  await expect(listbox).toBeVisible()
  await startInput.blur()
  await expect(listbox).toHaveCount(0)

  const prefilled = await startInput.inputValue()
  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })
  await expect(startInput).not.toHaveValue(prefilled)
  await expect(listbox).toHaveCount(0)

  await startInput.focus()
  await expect(listbox).toBeVisible()
  await page.getByRole('option', { name: 'Marienplatz, Munich' }).click()
  await expect(startInput).toHaveValue('Marienplatz, Munich')
  await expect(listbox).toHaveCount(0)
})
