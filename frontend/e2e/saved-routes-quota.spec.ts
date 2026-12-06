// Spec 045-local-saved-routes T2 (AC-2): mobile end-to-end coverage for the
// local store's quota eviction notice, all-unsynced refusal, and the silent
// 90-day-from-last-access TTL sweep (recall refreshes the timer).
// The suite drives the real UI and the real savedStore module in the browser;
// only localStorage fixtures are seeded.
import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

import { enableFixturesMode, planRoute, setGeolocation } from './helpers'

test.use({ viewport: { width: 390, height: 844 } })

test.beforeEach(async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  // These are local-store quota/TTL tests, not sync tests. Keep the real sync
  // engine enabled (the TTL sweep must still queue pending deletes), but make
  // its endpoint deterministically unavailable so a background pull cannot
  // delete synced seeds and a push cannot mark unsynced seeds as synced.
  await page.route('**/saved-routes/snapshot', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ detail: 'Sync unavailable in local quota fixtures' }),
    })
  })
})

const NOW = Date.parse('2026-11-28T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

function snapshot(name: string) {
  return {
    name,
    waypoints: [
      { lat: 48.1374, lng: 11.5755 },
      { lat: 48.1642, lng: 11.6056 },
    ],
    geometry: {
      type: 'LineString',
      coordinates: [
        [11.5755, 48.1374],
        [11.6056, 48.1642],
      ],
    },
    distance_m: 3723.8,
    duration_s: 2640,
    comfort_score: 72,
    explanation: ['3.72 km, about 44 min walking.'],
    applied_preference: 'cloudy',
    preference_source: 'auto',
    weather: { temperature: 12, cloudCover: 60 },
    comfort_profile: null,
    timestamp: '2026-11-28T11:00:00Z',
  }
}

function route(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: id,
    snapshot: snapshot(id),
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-11-20T00:00:00Z',
    last_accessed_at: '2026-11-20T00:00:00Z',
    synced: true,
    local: true,
    ...overrides,
  }
}

async function seedRoutes(page: Page, routes: unknown[]): Promise<void> {
  await page.addInitScript((seeded) => {
    localStorage.setItem('swarm_local_saved_routes', JSON.stringify({ routes: seeded }))
  }, routes)
}

async function openSavedDialog(page: Page): Promise<void> {
  const dialog = page.getByTestId('saved-walks-dialog')
  if (await dialog.isVisible()) return
  const drawer = page.getByTestId('drawer')
  if ((await drawer.getAttribute('data-open')) !== 'true') {
    await page.getByTestId('drawer-handle').click()
  }
  await drawer.getByRole('button', { name: 'Saved', exact: true }).click()
  await expect(dialog).toBeVisible()
}

async function closeSavedDialog(page: Page): Promise<void> {
  const dialog = page.getByTestId('saved-walks-dialog')
  if (await dialog.isVisible()) {
    await page.getByRole('button', { name: 'Close saved walks' }).click()
    await expect(dialog).toBeHidden()
  }
}

/**
 * Open the real Saved dialog and wait until the route list contains every
 * seeded route. Counting the rows, rather than merely finding the first name,
 * is the deterministic signal that `App.loadSaved()` has finished replacing
 * the initially empty array. The dialog is then closed before the interaction
 * under test, so Save still runs from the normal route-results UI.
 */
async function waitForLoadSaved(page: Page, expectedCount: number): Promise<void> {
  const dialog = page.getByTestId('saved-walks-dialog')
  await expect
    .poll(async () => {
      // loadSaved can complete between an early open and this poll. Re-open
      // after the previous close instead of waiting on a stale dialog state.
      if (!(await dialog.isVisible())) await openSavedDialog(page)
      return dialog.locator('.dialog-list > li').count()
    })
    .toBe(expectedCount)
  await expect(dialog.getByRole('button', { name: 'Recall', exact: true })).toHaveCount(
    expectedCount,
  )
  await closeSavedDialog(page)
}

test('301st save evicts the oldest synced walk and shows a visible notice', async ({ page }) => {
  await page.addInitScript(() => {
    // Freeze "today" so the seeded timestamps are deterministic.
    const fixed = Date.parse('2026-11-28T12:00:00Z')
    Date.now = () => fixed
  })
  const routes = [
    route('newest', { last_accessed_at: new Date(NOW - DAY).toISOString() }),
    ...Array.from({ length: 298 }, (_, i) => route(`mid-${i}`)),
    route('oldest-walk', { last_accessed_at: new Date(NOW - 20 * DAY).toISOString() }),
  ]
  await seedRoutes(page, routes)
  await page.goto('/')
  await waitForLoadSaved(page, 300)

  // Plan a real route through the fixture-backed UI, then press the real Save
  // button. App.handleSaveRoute uses saveRouteWithResult and raises the toast.
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await page.getByTestId('drawer').getByTestId('save-route').click()

  await expect(page.getByTestId('saved-quota-toast')).toBeVisible()
  await expect(page.getByTestId('saved-quota-toast')).toContainText('Storage limit reached')
  await expect(page.getByTestId('saved-quota-toast')).toContainText('1 older synced walk')

  await openSavedDialog(page)
  const dialog = page.getByTestId('saved-walks-dialog')
  await expect(dialog).not.toContainText('oldest-walk')
  await expect(dialog).toContainText('newest')
  await expect(page.getByTestId('saved-quota-notice')).toBeVisible()
})

test('an all-unsynced full store refuses the save with a clear message', async ({ page }) => {
  await seedRoutes(
    page,
    Array.from({ length: 300 }, (_, i) => route(`unsynced-${i}`, { synced: false })),
  )
  await page.goto('/')
  await waitForLoadSaved(page, 300)
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await page.getByTestId('drawer').getByTestId('save-route').click()
  await openSavedDialog(page)

  const dialog = page.getByTestId('saved-walks-dialog')
  await expect(dialog).toContainText('Saved walks are full')
  await expect(dialog).toContainText('waiting to sync')
  const stored = await page.evaluate(() => localStorage.getItem('swarm_local_saved_routes'))
  expect(stored).not.toContain('Refused')
})

test('TTL sweeps stale routes on load and recall refreshes the timer', async ({ page }) => {
  await enableFixturesMode(page)
  const stale = new Date(Date.now() - 91 * DAY).toISOString()
  const almostStale = new Date(Date.now() - 89 * DAY).toISOString()
  await seedRoutes(page, [
    route('stale-synced', { last_accessed_at: stale }),
    route('stale-unsynced', { last_accessed_at: stale, synced: false }),
    route('recently-recalled', { last_accessed_at: almostStale }),
  ])
  await page.goto('/')
  await waitForLoadSaved(page, 1)

  const dialog = page.getByTestId('saved-walks-dialog')
  await openSavedDialog(page)
  await expect(dialog).not.toContainText('stale-synced')
  await expect(dialog).not.toContainText('stale-unsynced')
  await expect(dialog).toContainText('recently-recalled')

  // Recall through the real UI: the dialog closes and the timestamp refreshes.
  await dialog.getByRole('button', { name: 'Recall' }).click()
  const refreshed = await page.evaluate(() => {
    const raw = localStorage.getItem('swarm_local_saved_routes')
    const parsed = raw ? JSON.parse(raw) : { routes: [] }
    return parsed.routes[0]?.last_accessed_at as string
  })
  expect(Date.parse(refreshed)).toBeGreaterThan(Date.parse(almostStale))

  const pending = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('swarm_local_pending_deletes') ?? '[]'),
  )
  expect(pending.sort()).toEqual(['stale-synced', 'stale-unsynced'])
})
