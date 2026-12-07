import { expect, test } from '@playwright/test'

import { enableFixturesMode, planRoute, setGeolocation } from './helpers'

test('walk mode finds a route with fixtures and Munich geolocation', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  const status = await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  expect(status).toBe(200)

  await expect(page.locator('section.route-summary')).toBeVisible()
})

test('walk mode shows a marker at the origin after starting navigation', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await expect(page.locator('section.route-summary')).toBeVisible()

  await page.locator('button.walk-start').click()
  await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible()
})

test('walk mode shows the reroute warning after drifting off route', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await expect(page.locator('section.route-summary')).toBeVisible()

  await page.locator('button.walk-start').click()
  await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible()

  // Simulate position ticks that drift the marker off the route.
  await setGeolocation(page, 48.15, 11.6)
  await setGeolocation(page, 48.16, 11.62)

  await expect(page.locator('.reroute-warning')).toContainText('Off route — reroute?')
})

test('compact walk drawer hides results chrome and fits within 30% of the viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await expect(page.locator('section.route-summary')).toBeVisible()

  await page.locator('button.walk-start').click()

  const drawer = page.locator('.bottom-drawer')
  await expect(drawer).toHaveAttribute('data-walking', 'true')
  await expect(drawer.locator('.sheet-title')).toBeHidden()
  await expect(drawer.locator('.sheet-saved')).toBeHidden()
  await expect(drawer.locator('.prefs-row')).toBeHidden()
  await expect(page.locator('button.walk-stop')).toBeVisible()
  await expect(page.locator('button.save-route')).toBeVisible()

  const box = await drawer.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.height).toBeLessThanOrEqual(844 * 0.3)

  await expect(page.locator('#map')).toBeVisible()
  await expect(page.locator('section.route-summary')).toBeVisible()
})

test('walk sheet handle expands and collapses the compact walk content', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await expect(page.locator('section.route-summary')).toBeVisible()

  await page.locator('button.walk-start').click()

  const drawer = page.locator('.bottom-drawer')
  const handle = page.getByTestId('drawer-handle')
  await expect(drawer).toHaveAttribute('data-walking', 'true')
  await expect(handle).toHaveAttribute('aria-expanded', 'false')

  await page.waitForTimeout(300)
  const collapsed = await drawer.boundingBox()
  expect(collapsed).not.toBeNull()

  await handle.click()
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await expect(drawer).toHaveAttribute('data-walk-expanded', 'true')
  await expect(drawer.locator('section.route-summary')).toBeVisible()
  await expect(page.locator('button.walk-stop')).toBeVisible()
  await expect(page.locator('button.save-route')).toBeVisible()
  await expect(drawer.locator('.sheet-title')).toBeHidden()
  await expect(drawer.locator('.sheet-saved')).toBeHidden()
  await expect(drawer.locator('.prefs-row')).toBeHidden()

  await page.waitForTimeout(300)
  const expanded = await drawer.boundingBox()
  expect(expanded).not.toBeNull()
  expect(expanded!.height).toBeGreaterThan(collapsed!.height)
  expect(expanded!.height).toBeLessThanOrEqual(844 * 0.6)

  await handle.click()
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
  await expect(drawer).toHaveAttribute('data-walk-expanded', 'false')

  await page.waitForTimeout(300)
  const collapsedAgain = await drawer.boundingBox()
  expect(collapsedAgain).not.toBeNull()
  expect(collapsedAgain!.height).toBeCloseTo(collapsed!.height, 0)
})

test('walk mode shows the arrived banner after reaching the destination', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.goto('/')

  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await expect(page.locator('section.route-summary')).toBeVisible()

  await page.locator('button.walk-start').click()
  await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible()

  // Simulate a final position fix at the destination. The fixture geocoder
  // records "Englischer Garten" at 48.1642, 11.6056 (app/fixtures.py) and the
  // fixture route ends there, so the fix has to land on that point to be inside
  // the 25 m arrival radius.
  await setGeolocation(page, 48.1642, 11.6056)

  await expect(page.locator('.walk-arrived-banner')).toContainText('Arrived!')

  await page.locator('button.walk-stop').click()
  await expect(page.locator('.walk-arrived-banner')).toBeHidden()
  await expect(page.locator('button.walk-start')).toBeEnabled()
})
