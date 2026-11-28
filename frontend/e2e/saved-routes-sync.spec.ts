// Spec 045-local-saved-routes T8 (AC-4): sync-code transfer between two real
// browser contexts, plus local-only operation with SAVED_SYNC=0.
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

import {
  countRequestsMatching,
  enableFixturesMode,
  freshContextOptions,
  planRoute,
  setGeolocation,
} from './helpers'

const VIEWPORT = { width: 390, height: 844 }

test.use({ viewport: VIEWPORT })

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

async function openSyncCode(page: Page): Promise<void> {
  const dialog = page.getByTestId('saved-walks-dialog')
  if (!(await dialog.getByTestId('sync-code').isVisible())) {
    await dialog.getByText('Sync code', { exact: true }).click()
  }
  await expect(dialog.getByTestId('sync-code')).toBeVisible()
}

test('a route saved in browser A appears after browser B adopts its sync code', async ({
  browser,
  baseURL,
}) => {
  // Share one hermetic backend between the isolated browser contexts.
  const holders: Record<
    string,
    { routes: Record<string, unknown>; prefs: Record<string, unknown>; revision: number }
  > = {}
  const installSharedBackend = async (page: Page) => {
    await page.route('**/saved-routes/snapshot', async (route) => {
      const request = route.request()
      const token = request.headers().authorization?.replace(/^Bearer\s+/i, '') ?? ''
      const current = holders[token] ?? { routes: {}, prefs: {}, revision: 0 }
      if (request.method() === 'PUT') {
        const body = request.postDataJSON() as {
          routes?: Record<string, unknown>
          prefs?: Record<string, unknown>
          deleted_ids?: string[]
        }
        current.routes = { ...current.routes, ...(body.routes ?? {}) }
        current.prefs = body.prefs ?? {}
        for (const id of body.deleted_ids ?? []) delete current.routes[id]
        current.revision += 1
        holders[token] = current
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(current),
      })
    })
  }

  const contextA = await browser.newContext({
    ...freshContextOptions(),
    baseURL,
    viewport: VIEWPORT,
  })
  const contextB = await browser.newContext({
    ...freshContextOptions(),
    baseURL,
    viewport: VIEWPORT,
  })
  try {
    const pageA = await contextA.newPage()
    const pageB = await contextB.newPage()
    await Promise.all([enableFixturesMode(pageA), enableFixturesMode(pageB)])
    await Promise.all([
      setGeolocation(pageA, 48.137, 11.575),
      setGeolocation(pageB, 48.137, 11.575),
    ])
    await Promise.all([installSharedBackend(pageA), installSharedBackend(pageB)])

    await pageA.goto('/')
    await planRoute(pageA, 'Marienplatz, Munich', 'Englischer Garten')
    const pushed = pageA.waitForRequest(
      (request) => request.method() === 'PUT' && request.url().includes('/saved-routes/snapshot'),
    )
    await pageA.getByTestId('drawer').getByTestId('save-route').click()
    await pushed
    await openSavedDialog(pageA)
    await openSyncCode(pageA)
    const syncCode = await pageA.getByTestId('sync-code').inputValue()
    expect(syncCode).toMatch(/^[a-f0-9]{32}$/)

    await pageB.goto('/')
    await openSavedDialog(pageB)
    await openSyncCode(pageB)
    await expect(pageB.getByTestId('saved-walks-dialog')).toContainText('No saved walks yet.')
    await pageB.getByTestId('adopt-sync-code').fill(syncCode)
    await pageB.getByTestId('use-sync-code').click()

    const dialogB = pageB.getByTestId('saved-walks-dialog')
    await expect(dialogB).toContainText('Marienplatz')
    await expect(dialogB).not.toContainText('No saved walks yet.')
    await expect(pageB.getByTestId('saved-sync-status')).toContainText('Synced')
    expect(Object.keys(holders[syncCode].routes)).toHaveLength(1)
  } finally {
    await Promise.all([contextA.close(), contextB.close()])
  }
})

test('SAVED_SYNC=0 keeps local Saved working without snapshot requests', async ({ page }) => {
  await enableFixturesMode(page)
  await setGeolocation(page, 48.137, 11.575)
  await page.addInitScript(() => {
    ;(window as unknown as { SAVED_SYNC: string }).SAVED_SYNC = '0'
  })
  const snapshotRequests = countRequestsMatching(page, '/saved-routes/snapshot')

  await page.goto('/')
  await planRoute(page, 'Marienplatz, Munich', 'Englischer Garten')
  await page.getByTestId('drawer').getByTestId('save-route').click()
  await openSavedDialog(page)

  const dialog = page.getByTestId('saved-walks-dialog')
  await expect(dialog).toContainText('Marienplatz')
  await expect(page.getByTestId('saved-sync-status')).toContainText('Saved locally · sync off')
  await expect(page.getByTestId('use-sync-code')).toBeDisabled()
  expect(snapshotRequests()).toBe(0)
})
