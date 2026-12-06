import { test, expect } from '@playwright/test'

import {
  chooseSuggestion,
  countRequestsMatching,
  enableFixturesMode,
  planRoute,
  setGeolocation,
} from './helpers'

// Preferences live in localStorage (spec 045/005): the panel needs no backend,
// so these scenarios run in the hermetic fixture stand.

test('comfort panel exposes the shade segments and quieter switch', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const panel = page.locator('[data-testid="comfort-panel"]')
  await expect(panel).toBeVisible()

  await expect(panel.locator('[data-testid="shade-more"]')).toBeVisible()
  await expect(panel.locator('[data-testid="shade-balanced"]')).toBeVisible()
  await expect(panel.locator('[data-testid="shade-more-sun"]')).toBeVisible()
  await expect(panel.locator('[data-testid="quieter"]')).toBeVisible()

  // Desktop applies immediately: no Edit / Save buttons any more.
  await panel.locator('[data-testid="shade-more"]').click()
  await expect(panel.locator('[data-testid="shade-more"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel.locator('[data-testid="shade-balanced"]')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})

test('shade More sun saves cloudy and is applied to the routed result', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const panel = page.locator('[data-testid="comfort-panel"]')
  await panel.locator('[data-testid="shade-more-sun"]').click()
  await expect(panel.locator('[data-testid="shade-more-sun"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  const summary = page.locator('section.route-summary')
  await expect(summary).toBeVisible()
  await summary.getByText('Why this route?').click()
  await expect(summary.locator('ul.factors')).toBeVisible()
  await expect(summary.locator('ul.factors')).toContainText('cloud cover')
  await expect(summary.locator('ul.factors')).toContainText('Cloudy preference')
  await expect(page.locator('.comfort-legend')).toBeVisible()

  // Reset restores the balanced default for the next run.
  await panel.getByRole('button', { name: 'Reset' }).click()
  await expect(panel.locator('[data-testid="shade-balanced"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('repeating an identical route query renders the cached result without a second external call', async ({
  page,
}) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const routeRequestCount = countRequestsMatching(page, '/route')

  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  await expect(page.locator('section.route-summary .duration')).toBeVisible()

  // Re-enter the same endpoints and re-select the same suggestions; the 040
  // auto-plan guard must not fire a second POST /route for the same pair.
  await chooseSuggestion(
    page,
    'input[placeholder="e.g. Marienplatz, Munich"]',
    'Marienplatz, Munich',
  )
  await chooseSuggestion(page, 'input[placeholder="e.g. Englischer Garten"]', 'Englischer Garten')

  await expect(page.locator('section.route-summary .duration')).toBeVisible()
  expect(routeRequestCount()).toBe(1)
})

test('Apply resolves typed destination text, replans once and returns to preview', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  const resolved = { lat: 48.171, lng: 11.612 }
  await page.route('**/geocode?**', async (route) => {
    const query = new URL(route.request().url()).searchParams.get('q') ?? ''
    await route.fulfill({
      json: {
        suggestions:
          query === 'Angerlohe'
            ? [
                {
                  id: 'typed-destination',
                  label: 'Angerlohe park',
                  value: 'Angerlohe park',
                  ...resolved,
                  type: 'place',
                },
              ]
            : [],
      },
    })
  })
  let routeRequests = 0
  let routeBody: Record<string, unknown> | null = null
  await page.route('**/route', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue()
      return
    }
    routeRequests += 1
    routeBody = route.request().postDataJSON() as Record<string, unknown>
    await route.continue()
  })
  await page.goto('/')
  await expect(page.locator('input[placeholder="e.g. Marienplatz, Munich"]')).not.toHaveValue('')

  const drawer = page.getByTestId('drawer')
  if ((await drawer.getAttribute('data-open')) === 'false') {
    await page.getByTestId('drawer-handle').click()
  }
  await page.getByTestId('prefs-edit').click()
  await expect(drawer).toHaveAttribute('data-mode', 'preferences')
  // Change the destination while the sheet is open; no suggestion is chosen.
  await page.locator('input[placeholder="e.g. Englischer Garten"]').fill('Angerlohe')
  expect(routeRequests).toBe(0)

  await page.getByTestId('prefs-apply').click()
  await expect(drawer).toHaveAttribute('data-mode', 'preview')
  await expect(page.locator('section.route-summary')).toHaveCount(1)
  await expect(drawer).toHaveAttribute('data-open', 'false')
  expect(routeRequests).toBe(1)
  const body = routeBody as unknown as Record<string, unknown> | null
  expect(body).not.toBeNull()
  expect(body?.end_coords).toEqual([resolved.lat, resolved.lng])
  await page.waitForTimeout(350)
  expect(routeRequests).toBe(1)
})

test('Apply leaves the sheet open with an inline error when typed text has no match', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.route('**/geocode?**', async (route) => {
    await route.fulfill({ json: { suggestions: [] } })
  })
  const routeRequests = countRequestsMatching(page, '/route')
  await page.goto('/')
  await expect(page.locator('input[placeholder="e.g. Marienplatz, Munich"]')).not.toHaveValue('')

  const drawer = page.getByTestId('drawer')
  if ((await drawer.getAttribute('data-open')) === 'false') {
    await page.getByTestId('drawer-handle').click()
  }
  await page.getByTestId('prefs-edit').click()
  await page.locator('input[placeholder="e.g. Englischer Garten"]').fill('No such park')
  await page.getByTestId('prefs-apply').click()

  await expect(drawer).toHaveAttribute('data-mode', 'preferences')
  await expect(page.getByTestId('preferences-error')).toHaveText(
    'Choose a destination from the list',
  )
  await expect(page.getByTestId('prefs-sheet')).toBeVisible()
  await expect(page.getByTestId('route-loading')).toHaveCount(0)
  expect(routeRequests()).toBe(0)
})

test('mobile preferences and preview share one animated drawer without a scrim', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const drawer = page.getByTestId('drawer')
  await expect(drawer).toHaveAttribute('data-mode', 'preview')
  await expect(drawer).toHaveCSS('height', '360px')
  await expect(page.locator('.prefs-scrim')).toHaveCount(0)

  if ((await drawer.getAttribute('data-open')) === 'false') {
    await page.getByTestId('drawer-handle').click()
  }
  await page.getByTestId('prefs-edit').click()
  await expect(drawer).toHaveAttribute('data-mode', 'preferences')
  await expect(page.getByTestId('prefs-sheet')).toBeVisible()
  await expect(drawer).toHaveCSS('height', '604px')
  await expect(page.getByRole('dialog', { name: 'Walk your way' })).toHaveCount(0)

  await page.getByTestId('prefs-apply').click()
  await expect(drawer).toHaveAttribute('data-mode', 'preview')
  await expect(page.getByTestId('prefs-sheet')).toHaveCount(0)
  await expect(drawer).toHaveCSS('height', '360px')
  await expect(page.locator('.prefs-scrim')).toHaveCount(0)
})

test('preferences hides the search card and dropdown and keeps Apply tappable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  await page.getByTestId('prefs-edit').click()

  // AC-3: the preferences state shows its own header with no search card or
  // suggestion dropdown covering it at 390×844.
  await expect(page.getByTestId('top-card')).toHaveCount(0)
  await expect(page.locator('ul.suggestions')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Walk your way' })).toBeVisible()
  await expect(page.getByTestId('prefs-sheet')).toBeVisible()

  // AC-3: Apply is above the browser bottom bar and tappable at this size.
  await expect(page.getByTestId('prefs-apply')).toBeInViewport()
  await page.getByTestId('prefs-apply').click()
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-mode', 'preview')
})

test('mobile preferences stage both shade directions and commit them on Apply', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  const drawer = page.getByTestId('drawer')
  const routeRequests = countRequestsMatching(page, '/route')
  await page.getByTestId('prefs-edit').click()
  const sheet = page.getByTestId('prefs-sheet')

  await sheet.getByTestId('shade-more').click()
  await expect(sheet.getByTestId('shade-more')).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByTestId('shade-balanced')).toHaveAttribute('aria-pressed', 'false')
  expect(routeRequests()).toBe(0)

  await sheet.getByTestId('shade-more-sun').click()
  await expect(sheet.getByTestId('shade-more-sun')).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByTestId('shade-more')).toHaveAttribute('aria-pressed', 'false')
  await sheet.getByTestId('quieter-toggle').click()
  await expect(sheet.getByTestId('quieter-toggle')).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.getByTestId('extra-time-value')).toHaveText('No detour')
  expect(routeRequests()).toBe(0)

  await sheet.getByTestId('prefs-apply').click()
  await expect(drawer).toHaveAttribute('data-mode', 'preview')
  await expect(drawer.locator('.prefs-text')).toContainText('More sun')
  expect(routeRequests()).toBe(1)
})

test('X, Escape and the handle discard staged mobile preferences', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  const sheet = page.getByTestId('prefs-sheet')
  const routeRequests = countRequestsMatching(page, '/route')

  await page.getByTestId('prefs-edit').click()
  const initialShade = await sheet.getByTestId('shade-more').getAttribute('aria-pressed')
  const initialSun = await sheet.getByTestId('shade-more-sun').getAttribute('aria-pressed')
  const initialQuieter = await sheet.getByTestId('quieter-toggle').getAttribute('aria-checked')

  await sheet.getByTestId('shade-more').click()
  await sheet.getByTestId('quieter-toggle').click()
  await page.getByTestId('prefs-close').click()
  await page.getByTestId('prefs-edit').click()
  await expect(sheet.getByTestId('shade-more')).toHaveAttribute(
    'aria-pressed',
    initialShade ?? 'false',
  )
  await expect(sheet.getByTestId('quieter-toggle')).toHaveAttribute(
    'aria-checked',
    initialQuieter ?? 'false',
  )

  await sheet.getByTestId('shade-more-sun').click()
  await page.keyboard.press('Escape')
  await page.getByTestId('prefs-edit').click()
  await expect(sheet.getByTestId('shade-more-sun')).toHaveAttribute(
    'aria-pressed',
    initialSun ?? 'false',
  )

  await sheet.getByTestId('shade-more').click()
  await page.getByTestId('drawer-handle').click()
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-mode', 'preview')
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-open', 'true')
  await page.getByTestId('prefs-edit').click()
  await expect(sheet.getByTestId('shade-more')).toHaveAttribute(
    'aria-pressed',
    initialShade ?? 'false',
  )
  expect(routeRequests()).toBe(0)
})

test('a failed preference build stays open with its error', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  await page.route('**/route', async (route) => {
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: '{"message":"Try again"}',
    })
  })
  await page.getByTestId('prefs-edit').click()
  await page.getByTestId('shade-more').click()
  await page.getByTestId('prefs-apply').click()

  await expect(page.getByTestId('drawer')).toHaveAttribute('data-mode', 'preferences')
  await expect(page.getByTestId('preferences-error')).toHaveText('Try again')
  await expect(page.getByTestId('prefs-sheet')).toBeVisible()
  await expect(page.getByTestId('route-loading')).toHaveCount(0)
})

test('mobile drawer height and state changes are instant with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const drawer = page.getByTestId('drawer')
  await expect(drawer).toHaveCSS('transition-duration', '0s')
  if ((await drawer.getAttribute('data-open')) === 'false') {
    await page.getByTestId('drawer-handle').click()
  }
  await page.getByTestId('prefs-edit').click()
  await expect(page.getByTestId('prefs-sheet')).toBeVisible()
  await expect(drawer).toHaveCSS('height', '604px')
})

test('a manual preference survives a reload', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const panel = page.locator('[data-testid="comfort-panel"]')
  await panel.locator('[data-testid="shade-more"]').click()
  await expect(panel.locator('[data-testid="shade-more"]')).toHaveAttribute('aria-pressed', 'true')

  await page.reload()

  const reloaded = page.locator('[data-testid="comfort-panel"]')
  await expect(reloaded.locator('[data-testid="shade-more"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('Apply sends max_extra_minutes and the preview shows the fastest detour line', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  const requestBodies: Array<Record<string, unknown>> = []
  page.on('request', (request) => {
    if (request.url().includes('/route') && request.method() === 'POST') {
      requestBodies.push(request.postDataJSON() as Record<string, unknown>)
    }
  })
  await page.route('**/route', async (route) => {
    const response = await route.fetch()
    const body = (await response.json()) as Record<string, unknown>
    body.fastest_duration_s = Math.max(60, Number(body.duration_s) - 240)
    body.fastest_distance_m = Math.max(100, Number(body.distance_m) - 300)
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      json: body,
    })
  })
  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  await page.getByTestId('prefs-edit').click()
  const slider = page.getByTestId('extra-time-slider')
  await expect(slider).toHaveAttribute('aria-valuetext', 'No detour')
  await expect(slider).toHaveAttribute('id', 'extra-walking-time')
  await slider.fill('2')
  await expect(page.getByTestId('extra-time-value')).toHaveText('Up to 10 min')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Up to 10 minutes')
  await page.getByTestId('prefs-apply').click()

  await expect(page.getByTestId('drawer')).toHaveAttribute('data-mode', 'preview')
  await expect(page.getByTestId('fastest-route')).toContainText('Fastest route')
  expect(requestBodies.at(-1)?.max_extra_minutes).toBe(10)
})

test('the fastest line is hidden when the chosen route is already fastest', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.route('**/route', async (route) => {
    const response = await route.fetch()
    const body = (await response.json()) as Record<string, unknown>
    body.fastest_duration_s = body.duration_s
    body.fastest_distance_m = body.distance_m
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      json: body,
    })
  })
  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  await expect(page.getByTestId('drawer')).toHaveAttribute('data-mode', 'preview')
  await expect(page.getByTestId('fastest-route')).toHaveCount(0)
})

test('captures the preferences and preview drawer states for the 046 visual gate', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')

  const drawer = page.getByTestId('drawer')
  await page.getByTestId('prefs-edit').click()
  await expect(page.getByTestId('prefs-sheet')).toBeVisible()
  await expect(drawer).toHaveCSS('height', '604px')
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'test-results/046-prefs-mobile.png' })

  await page.getByTestId('prefs-apply').click()
  await expect(drawer).toHaveAttribute('data-mode', 'preview')
  await expect(drawer).toHaveCSS('height', '360px')
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'test-results/046-preview-mobile.png' })
})
