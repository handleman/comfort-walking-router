// Spec 045 T8 (AC-4): adopting a sync code keeps and merges unsynced work.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adoptSyncCode, getToken, syncSavedRoutes, type RouteSnapshot } from './savedRoutes'
import { listLocalRoutes, saveLocalRouteWithResult } from './savedStore'

const SNAPSHOT: RouteSnapshot = {
  name: 'Local walk',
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
  explanation: ['3.72 km'],
  applied_preference: 'balanced',
  preference_source: 'manual',
  weather: { temperature: 12, cloudCover: 60 },
  comfort_profile: null,
  timestamp: '2026-11-28T11:00:00Z',
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('adoptSyncCode', () => {
  let storage: Record<string, string>

  beforeEach(() => {
    storage = { swarm_saved_routes_token: 'old-holder' }
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage[key] ?? null,
      setItem: (key: string, value: string) => {
        storage[key] = String(value)
      },
      removeItem: (key: string) => {
        delete storage[key]
      },
      clear: () => {
        storage = {}
      },
      key: (index: number) => Object.keys(storage)[index] ?? null,
      get length() {
        return Object.keys(storage).length
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('uses the entered holder, merges local unsynced routes and pushes them', async () => {
    const { route: local } = saveLocalRouteWithResult('Local walk', SNAPSHOT)
    const remote = {
      id: 'remote-walk',
      name: 'Remote walk',
      snapshot: { ...SNAPSHOT, name: 'Remote walk' },
      created_at: '2026-11-20T00:00:00Z',
      updated_at: '2026-11-20T00:00:00Z',
      last_accessed_at: '2026-11-20T00:00:00Z',
      version: 2,
      synced: true,
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ routes: { 'remote-walk': remote }, prefs: {}, revision: 3 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          routes: { 'remote-walk': remote, [local.id]: local },
          prefs: {},
          revision: 4,
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    await expect(adoptSyncCode('  holder-b  ')).resolves.toMatchObject({ synced: true })

    expect(getToken()).toBe('holder-b')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const call of fetchMock.mock.calls) {
      expect((call[1] as RequestInit).headers).toMatchObject({
        Authorization: 'Bearer holder-b',
      })
    }
    const pushed = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body))
    expect(Object.keys(pushed.routes)).toContain(local.id)
    expect(
      listLocalRoutes()
        .map((route) => route.id)
        .sort(),
    ).toEqual([local.id, 'remote-walk'].sort())
  })

  it('rejects a blank code without changing the holder or calling the backend', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(adoptSyncCode('   ')).rejects.toThrow('Enter a sync code.')
    expect(getToken()).toBe('old-holder')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not mint or use a token when sync is disabled', async () => {
    localStorage.setItem('cwr:saved:sync-disabled', '1')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(syncSavedRoutes()).resolves.toEqual({ synced: false, skipped: 'disabled' })
    expect(getToken()).toBe('old-holder')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
