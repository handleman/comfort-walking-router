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
