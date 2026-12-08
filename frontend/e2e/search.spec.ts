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

test('automatic origin uses the sentinel, never searches it, and a selection locks it', async ({
  page,
  context,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  const queries: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.endsWith('/geocode')) queries.push(url.searchParams.get('q') ?? '')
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
  await page.goto('/')

  const startInput = page.locator('input[placeholder="e.g. Marienplatz, Munich"]')
  const listbox = page.locator('[role="listbox"]')
  const option = page.getByRole('option', { name: 'Marienplatz, Munich' })
  const reverseGeocodes: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/geocode/reverse')) reverseGeocodes.push(request.url())
  })

  await expect(startInput).toHaveValue('Automatic origin')
  await expect(listbox).toHaveCount(0)
  await startInput.focus()
  // Allow longer than the suggestion debounce: focus must not geocode the label.
  await page.waitForTimeout(400)
  expect(queries).toContain('Automatic origin')
  await expect(listbox).toBeVisible()

  // The focus selection makes the first real keystroke replace the sentinel.
  await startInput.pressSequentially('Marienplatz')
  await expect(listbox).toBeVisible()
  await expect(option).toBeVisible()
  expect(queries.some((query) => query.includes('Marienplatz'))).toBe(true)
  expect(queries).toContain('Automatic origin')

  await option.click()
  await expect(startInput).toHaveValue('Marienplatz, Munich')
  await expect(listbox).toHaveCount(0)

  // A substantially later fix must not overwrite the user's chosen origin.
  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })
  await page.waitForTimeout(400)
  await expect(startInput).toHaveValue('Marienplatz, Munich')
})

test('map-picking the start replaces and locks the automatic sentinel', async ({
  page,
  context,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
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
  await page.goto('/')

  const startInput = page.locator('input[placeholder="e.g. Marienplatz, Munich"]')
  await expect(startInput).toHaveValue('Automatic origin')
  await page.getByRole('button', { name: 'Pick start on map' }).click()
  await page.evaluate(() => {
    const map = (
      window as unknown as { __map?: { fire: (event: string, payload: unknown) => void } }
    ).__map
    if (!map) throw new Error('fixtures map hook is not available')
    map.fire('click', { latlng: { lat: 48.14, lng: 11.58 } })
  })
  await expect(startInput).toHaveValue('Map-picked start')

  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })
  await page.waitForTimeout(400)
  await expect(startInput).toHaveValue('Map-picked start')
})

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
  await page.waitForTimeout(400)
  await expect(startInput).toHaveValue(labels[1])
  await expect(listbox).toHaveCount(0)
})
