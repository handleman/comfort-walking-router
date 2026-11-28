// Spec 045 T4: the local↔snapshot sync engine, with fetch mocked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { syncSavedRoutes, type RouteSnapshot } from './savedRoutes'
import {
  deleteLocalRoute,
  getLastSyncAt,
  getLocalPrefs,
  listLocalRoutes,
  listPendingDeletes,
  saveLocalRouteWithResult,
  savedStoreSync,
} from './savedStore'

const SNAPSHOT: RouteSnapshot = {
  name: 'A walk',
  waypoints: [
    { lat: 48.1374, lng: 11.5755 },
    { lat: 48.1642, lng: 11.6056 },
  ],
  geometry: {
    type: 'LineString' as const,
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
  preference_source: 'manual' as const,
  weather: { temperature: 12, cloudCover: 60 },
  comfort_profile: null,
  timestamp: '2026-11-28T11:00:00Z',
}

function remoteRoute(id: string, version = 2) {
  return {
    id,
    name: id,
    snapshot: { ...SNAPSHOT, name: id },
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-11-20T00:00:00Z',
    last_accessed_at: '2026-11-20T00:00:00Z',
    version,
    synced: true,
  }
}

function seedLocal(name: string, synced = false, version = 1) {
  const { route } = saveLocalRouteWithResult(name, { ...SNAPSHOT, name })
  const routes = listLocalRoutes().map((r) => (r.id === route.id ? { ...r, synced, version } : r))
  savedStoreSync.replaceRoutes(routes)
  return routes.find((r) => r.id === route.id)!
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

let storage: Record<string, string>

describe('syncSavedRoutes', () => {
  beforeEach(() => {
    storage = {}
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
    vi.restoreAllMocks()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('pulls, merges, pushes and marks the canonical routes synced', async () => {
    const local = seedLocal('Local walk', false, 1)
    const remote = remoteRoute('remote-walk', 2)
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ routes: { 'remote-walk': remote }, prefs: {}, revision: 3 }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            routes: { 'remote-walk': remote, [local.id]: { ...local, synced: true } },
            prefs: {},
            revision: 4,
          },
          200,
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    const result = await syncSavedRoutes()

    expect(result.synced).toBe(true)
    expect(result.revision).toBe(4)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const methods = fetchMock.mock.calls.map((call) => (call[1] as RequestInit).method ?? 'GET')
    expect(methods).toEqual(['GET', 'PUT'])
    const ids = listLocalRoutes()
      .map((r) => r.id)
      .sort()
    expect(ids).toEqual(['remote-walk', local.id].sort())
    expect(listLocalRoutes().every((r) => r.synced)).toBe(true)
    expect(getLastSyncAt()).toBeTruthy()
  })

  it('removes a synced local route that is absent remotely, keeps unsynced work', async () => {
    const stale = seedLocal('Stale synced', true, 1)
    const offline = seedLocal('Offline unsynced', false, 1)
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ routes: {}, prefs: {}, revision: 1 }))
      .mockResolvedValueOnce(
        jsonResponse({ routes: { [offline.id]: offline }, prefs: {}, revision: 2 }),
      )
    vi.stubGlobal('fetch', fetchMock)

    await syncSavedRoutes()

    const ids = listLocalRoutes().map((r) => r.id)
    expect(ids).not.toContain(stale.id)
    expect(ids).toContain(offline.id)
  })

  it('queues a local delete until the push is acknowledged', async () => {
    const local = seedLocal('Delete me', true, 1)
    deleteLocalRoute(local.id)
    expect(listPendingDeletes()).toEqual([local.id])
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ routes: { [local.id]: local }, prefs: {}, revision: 1 }),
      )
      .mockResolvedValueOnce(jsonResponse({ routes: {}, prefs: {}, revision: 2 }))
    vi.stubGlobal('fetch', fetchMock)

    await syncSavedRoutes()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const push = fetchMock.mock.calls[1][1] as RequestInit
    expect(JSON.parse(String(push.body)).deleted_ids).toEqual([local.id])
    expect(listLocalRoutes().map((r) => r.id)).not.toContain(local.id)
    expect(listPendingDeletes()).toEqual([])
  })

  it('skips the backend when SAVED_SYNC is disabled', async () => {
    localStorage.setItem('cwr:saved:sync-disabled', '1')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const result = await syncSavedRoutes()

    expect(result).toEqual({ synced: false, skipped: 'disabled' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('leaves the local store and pending deletes intact when offline', async () => {
    const local = seedLocal('Offline', false, 1)
    savedStoreSync.replaceRoutes([local])
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(syncSavedRoutes()).rejects.toThrow('offline')
    expect(listLocalRoutes().map((r) => r.id)).toContain(local.id)
    expect(getLocalPrefs().default_preference).toBeDefined()
    expect(listPendingDeletes()).toEqual([])
  })
})
