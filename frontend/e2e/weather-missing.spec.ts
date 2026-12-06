import { test, expect, type Page } from '@playwright/test'

import { enableFixturesMode, setGeolocation } from './helpers'

/**
 * 047 AC-6: a live route can arrive with `weather: null` (the Open-Meteo
 * lookup has no data for the point). The old render read
 * `route?.weather.cloudCover`, which throws because optional chaining stops at
 * `route` and not at `weather`; the exception aborts Svelte's flush, so every
 * later tap (Edit, Apply, the drawer handle) silently does nothing.
 *
 * This spec forces that payload and proves the route still renders and the
 * sheet stays interactive.
 */

const ORIGIN = { lat: 53.88672, lng: 27.51741 }
const DESTINATION = { lat: 53.891, lng: 27.52298 }

const START_INPUT = 'input[placeholder="e.g. Marienplatz, Munich"]'

async function reverse(page: Page, route: import('@playwright/test').Route) {
  const url = new URL(route.request().url())
  const lat = Number(url.searchParams.get('lat') ?? '0')
  const destination = Math.abs(lat - DESTINATION.lat) < 0.001
  await route.fulfill({
    json: {
      suggestions: [
        {
          id: destination ? 'dest-place' : 'origin-place',
          label: destination ? 'Destination place' : 'My location',
          lat: destination ? DESTINATION.lat : ORIGIN.lat,
          lng: destination ? DESTINATION.lng : ORIGIN.lng,
          type: 'place',
          attribution: '© Mapbox',
        },
      ],
    },
  })
}

test.use({ viewport: { width: 390, height: 844 } })

test.beforeEach(async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, ORIGIN.lat, ORIGIN.lng)
  await page.route('**/geocode/reverse**', (route) => reverse(page, route))
})

test('a route without weather renders and keeps the sheet interactive', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.route('**/route', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue()
      return
    }
    const response = await route.fetch()
    const body = (await response.json()) as Record<string, unknown>
    body.weather = null
    await route.fulfill({ response, json: body })
  })

  await page.goto('/')
  await expect(page.locator(START_INPUT)).not.toHaveValue('')

  await page.getByRole('button', { name: 'Pick end on map' }).click()
  await page.evaluate(({ lat, lng }) => {
    const map = (
      window as unknown as { __map?: { fire: (event: string, payload: unknown) => void } }
    ).__map
    if (!map) throw new Error('fixtures map hook is not available')
    map.fire('click', { latlng: { lat, lng } })
  }, DESTINATION)
  await expect(page.getByTestId('route-builder')).toBeVisible()

  await page.getByTestId('build-route').click()
  await expect(page.locator('section.route-summary')).toHaveCount(1)
  // A null weather payload must not render a fabricated temperature.
  await expect(page.getByTestId('mobile-weather')).toHaveCount(0)

  // The freeze regression: after the route, the handle must still toggle and
  // Edit must still open the preferences state.
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-open', 'false')
  await page.getByTestId('drawer-handle').click()
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-open', 'true')
  await page.getByTestId('prefs-edit').click()
  await expect(page.getByTestId('prefs-sheet')).toBeVisible()

  // Apply must commit the staged draft and return to the preview, not hang.
  await page.getByTestId('prefs-apply').click()
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-mode', 'preview')
  await expect(page.getByTestId('prefs-sheet')).toHaveCount(0)

  expect(pageErrors).toEqual([])
})
