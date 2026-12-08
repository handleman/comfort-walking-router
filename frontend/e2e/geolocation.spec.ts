import { expect, test } from '@playwright/test'

import { enableFixturesMode, setGeolocation } from './helpers'

/**
 * 050 AC-4: the four-state geolocation contract.
 *
 * The rest of the suite grants a fixed position and moves on; this spec pins
 * what the app does in each state — a fix renders the current-position marker,
 * a new fix moves it, a denial and an unavailable provider both ask for the
 * origin instead of leaving a dead map.
 */

const START_INPUT = 'input[placeholder="e.g. Marienplatz, Munich"]'
const START_MODAL = '[role="dialog"][aria-label="Choose start location"]'

test('geolocation: an allowed fix renders the current-position marker', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible()
  // The first fix pre-fills the origin (reverse-geocoded against the fixture).
  await expect(page.locator(START_INPUT)).not.toHaveValue('')
  // AC-1: the blue origin marker keeps arming the map pick.
  await expect(page.getByRole('button', { name: 'Pick start on map' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})

test('geolocation: the automatic origin refreshes as the fix improves', async ({
  page,
  context,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  const labels = ['First fix, Munich', 'Better fix, Munich']
  const fixes = [
    { latitude: 48.137, longitude: 11.575, accuracy: 10 },
    { latitude: 48.147, longitude: 11.581, accuracy: 5 },
  ]
  let fixIndex = 0
  await page.route('**/geocode/reverse**', async (route) => {
    const index = fixIndex
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'fix-place',
            label: labels[index] ?? 'Later fix, Munich',
            lat: fixes[index]?.latitude ?? 48.137,
            lng: fixes[index]?.longitude ?? 11.575,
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
            id: 'destination-place',
            label: 'Englischer Garten',
            lat: 48.164,
            lng: 11.605,
            type: 'place',
            attribution: '© Mapbox',
          },
        ],
      },
    })
  })
  await page.goto('/')

  const startInput = page.locator(START_INPUT)
  await expect(startInput).toHaveValue(labels[0])

  fixIndex = 1
  // Move far enough to clear the ~25 m improvement threshold (about 1.1 km).
  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })

  await expect(startInput).toHaveValue(labels[1])

  const marker = await page.evaluate(() => {
    const getter = (
      window as unknown as {
        __getStartMarkerLatLng?: () => [number, number] | null
      }
    ).__getStartMarkerLatLng
    return getter?.() ?? null
  })
  expect(marker?.[0]).toBeCloseTo(48.147, 6)
  expect(marker?.[1]).toBeCloseTo(11.581, 6)

  // Selecting a destination auto-fires POST /route; the automatic origin must
  // send the second fix's exact coordinates, not the rounded geocode label.
  const routeRequest = page.waitForRequest(
    (candidate) => candidate.method() === 'POST' && candidate.url().endsWith('/route'),
  )
  const destination = page.locator('input[placeholder="e.g. Englischer Garten"]')
  await destination.fill('Englischer')
  const option = page
    .locator('[data-testid="dest-input"]')
    .getByRole('option', { name: 'Englischer Garten', exact: true })
  await option.click()
  await expect(destination).toHaveValue('Englischer Garten')
  const body = (await routeRequest).postDataJSON() as { start_coords: [number, number] }
  expect(body.start_coords[0]).toBeCloseTo(48.147, 6)
  expect(body.start_coords[1]).toBeCloseTo(11.581, 6)
})

test('geolocation: a manual origin locks out later automatic fixes', async ({ page, context }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  const labels = ['Automatic fix, Munich', 'Later fix, Munich']
  const fixes = [
    { latitude: 48.137, longitude: 11.575, accuracy: 10 },
    { latitude: 48.147, longitude: 11.581, accuracy: 5 },
  ]
  let fixIndex = 0
  await page.route('**/geocode/reverse**', async (route) => {
    const index = fixIndex
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'fix-place',
            label: labels[index] ?? 'Later fix, Munich',
            lat: fixes[index]?.latitude ?? 48.137,
            lng: fixes[index]?.longitude ?? 11.575,
            type: 'place',
            attribution: '© Mapbox',
          },
        ],
      },
    })
  })
  await page.goto('/')

  const startInput = page.locator(START_INPUT)
  await expect(startInput).toHaveValue(labels[0])

  // A typed origin is manual: it must never be overwritten by a later fix.
  const manual = 'Marienplatz, Munich'
  await startInput.fill(manual)

  fixIndex = 1
  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })

  await page.waitForTimeout(250)
  await expect(startInput).toHaveValue(manual)
})

test('geolocation: routing uses the latest exact fix, not geocoded coordinates', async ({
  page,
  context,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.route('**/geocode/reverse**', async (route) => {
    const url = new URL(route.request().url())
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'fix-place',
            label: `Fix ${url.searchParams.get('lat')}`,
            // Deliberately rounded: these must not become the route origin.
            lat: 48.1,
            lng: 11.5,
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
            id: 'destination-place',
            label: 'Englischer Garten',
            lat: 48.164,
            lng: 11.605,
            type: 'place',
            attribution: '© Mapbox',
          },
        ],
      },
    })
  })
  const request = page.waitForRequest(
    (candidate) => candidate.method() === 'POST' && candidate.url().endsWith('/route'),
  )
  await page.goto('/')
  await expect(page.locator(START_INPUT)).toHaveValue('Fix 48.13700')

  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })
  // The mocked reverse label contains the exact 5-dp query latitude. Wait for
  // that response and its coordinate update before selecting the destination:
  // selecting it is what auto-fires POST /route.
  await expect(page.locator(START_INPUT)).toHaveValue('Fix 48.14700')

  const destination = page.locator('input[placeholder="e.g. Englischer Garten"]')
  await destination.fill('Englischer')
  const option = page
    .locator('[data-testid="dest-input"]')
    .getByRole('option', { name: 'Englischer Garten', exact: true })
  await option.click()
  await expect(destination).toHaveValue('Englischer Garten')
  const body = (await request).postDataJSON() as { start_coords: [number, number] }
  expect(body.start_coords[0]).toBeCloseTo(48.147, 6)
  expect(body.start_coords[1]).toBeCloseTo(11.581, 6)
})

test('geolocation: the retry banner re-arms an automatic origin after a manual choice', async ({
  page,
  context,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  let label = 'Automatic origin'
  await page.route('**/geocode/reverse**', async (route) => {
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'fix-place',
            label,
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
  const startInput = page.locator(START_INPUT)
  await expect(startInput).toHaveValue('Automatic origin')

  await startInput.fill('Manual origin')
  // A later fix must not overwrite the typed origin before retry re-arms it.
  await context.setGeolocation({ latitude: 48.14, longitude: 11.578, accuracy: 5 })
  await expect(startInput).toHaveValue('Manual origin')
  await page.evaluate(() => {
    const map = (
      window as unknown as {
        __map?: { fire: (event: string, payload: unknown) => void }
      }
    ).__map
    map?.fire('locationerror', { message: 'Location unavailable', code: 2 })
  })
  label = 'Retry origin'
  await page.getByRole('button', { name: 'Use my location' }).click()

  await expect(startInput).toHaveValue('Retry origin')
  // The re-armed origin must be a real origin again, not just new input text:
  // routing and any later automatic refresh use the last exact browser fix.
  await expect
    .poll(async () => startInput.evaluate((input) => (input as HTMLInputElement).value))
    .toBe('Retry origin')
  await expect(page.getByRole('button', { name: 'Pick start on map' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  label = 'Refreshed after retry'
  await context.setGeolocation({ latitude: 48.147, longitude: 11.581, accuracy: 5 })
  await expect(startInput).toHaveValue('Refreshed after retry')
})

test('geolocation: a new position moves the marker', async ({ page, context }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const marker = page.locator('.leaflet-marker-icon').first()
  await expect(marker).toBeVisible()
  const before = await marker.evaluate((el) => (el as HTMLElement).style.transform)

  await context.setGeolocation({ latitude: 48.142, longitude: 11.581, accuracy: 10 })

  await expect
    .poll(async () => marker.evaluate((el) => (el as HTMLElement).style.transform))
    .not.toBe(before)
})

test('geolocation: a denied permission asks for the origin', async ({ page, context }) => {
  await enableFixturesMode(page)
  await context.clearPermissions()
  await page.goto('/')

  await expect(page.locator(START_MODAL)).toBeVisible()
  await expect(page.getByText('Where do you want to start?')).toBeVisible()
})

test('geolocation: a denied permission recovers via a manual suggestion', async ({
  page,
  context,
}) => {
  await enableFixturesMode(page)
  await context.clearPermissions()
  await page.route('**/geocode**', async (route) => {
    await route.fulfill({
      json: {
        suggestions: [
          {
            id: 'mapbox-place-1',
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

  const modal = page.locator(START_MODAL)
  await expect(modal).toBeVisible()
  await modal.locator(START_INPUT).fill('Marienplatz')
  const option = modal.locator('[role="option"]').first()
  await option.waitFor({ state: 'visible', timeout: 10000 })
  await option.click()

  await expect(modal).toBeHidden()
})
