// Spec 045-local-saved-routes T2 (AC-2): quota + TTL behaviour of the real
// local store. Imports the module under test; only localStorage/crypto/time
// are stubbed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RouteSnapshot } from './savedRoutes'
import {
  LOCAL_ROUTE_TTL_MS,
  MAX_LOCAL_BYTES,
  MAX_LOCAL_ROUTES,
  QuotaExceededError,
  deleteLocalRoute,
  enforceQuota,
  estimateLocalBytes,
  listLocalRoutes,
  listPendingDeletes,
  recallLocalRoute,
  saveLocalRoute,
  saveLocalRouteWithResult,
} from './savedStore'
import type { LocalSavedRoute } from './savedStore'

const SNAPSHOT: RouteSnapshot = {
  name: 'Angerlohe park',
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
  weather: { temperature: -1.5, cloudCover: 100 },
  comfort_profile: null,
  timestamp: '2026-11-27T00:00:00Z',
}

let storage: Record<string, string>
let now: number

beforeEach(() => {
  storage = {}
  now = Date.parse('2026-11-28T12:00:00Z')
  vi.useFakeTimers()
  vi.setSystemTime(now)
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => {
      storage[key] = value
    },
    removeItem: (key: string) => {
      delete storage[key]
    },
    clear: () => {
      for (const key of Object.keys(storage)) delete storage[key]
    },
  })
  vi.stubGlobal('crypto', {
    getRandomValues: (arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i++) arr[i] = i + 1
      return arr
    },
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Seed the current store directly with realistic records. */
function seed(routes: LocalSavedRoute[]): void {
  storage['swarm_local_saved_routes'] = JSON.stringify({ routes })
}

function record(id: string, overrides: Partial<LocalSavedRoute> = {}): LocalSavedRoute {
  return {
    id,
    name: id,
    snapshot: SNAPSHOT,
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-11-20T00:00:00Z',
    last_accessed_at: '2026-11-20T00:00:00Z',
    version: 1,
    synced: true,
    local: true,
    ...overrides,
  }
}

describe('AC-2 route-count quota', () => {
  it('keeps 300 routes without evicting anything', () => {
    seed(Array.from({ length: MAX_LOCAL_ROUTES - 1 }, (_, i) => record(`r-${i}`)))

    const { evicted } = saveLocalRouteWithResult('New walk', SNAPSHOT)

    expect(evicted).toEqual([])
    expect(listLocalRoutes()).toHaveLength(MAX_LOCAL_ROUTES)
  })

  it('evicts the oldest synced route when the 301st is saved', () => {
    seed([
      record('newest', { last_accessed_at: '2026-11-27T00:00:00Z' }),
      ...Array.from({ length: MAX_LOCAL_ROUTES - 2 }, (_, i) =>
        record(`mid-${i}`, { last_accessed_at: '2026-11-21T00:00:00Z' }),
      ),
      record('oldest', { last_accessed_at: '2026-11-01T00:00:00Z' }),
    ])

    const { route, evicted } = saveLocalRouteWithResult('New walk', SNAPSHOT)

    expect(evicted.map((r) => r.id)).toEqual(['oldest'])
    const routes = listLocalRoutes()
    expect(routes).toHaveLength(MAX_LOCAL_ROUTES)
    expect(routes[0].id).toBe(route.id)
    expect(routes.some((r) => r.id === 'oldest')).toBe(false)
    expect(routes.some((r) => r.id === 'newest')).toBe(true)
  })

  it('never evicts an unsynced route', () => {
    seed([
      record('unsynced-old', { synced: false, last_accessed_at: '2026-11-01T00:00:00Z' }),
      ...Array.from({ length: MAX_LOCAL_ROUTES - 1 }, (_, i) =>
        record(`synced-${i}`, { last_accessed_at: '2026-11-21T00:00:00Z' }),
      ),
    ])

    const { evicted } = saveLocalRouteWithResult('New walk', SNAPSHOT)

    expect(evicted).toHaveLength(1)
    expect(evicted[0].synced).toBe(true)
    expect(listLocalRoutes().some((r) => r.id === 'unsynced-old')).toBe(true)
  })

  it('refuses the save when every route is unsynced', () => {
    seed(Array.from({ length: MAX_LOCAL_ROUTES }, (_, i) => record(`u-${i}`, { synced: false })))

    expect(() => saveLocalRoute('One too many', SNAPSHOT)).toThrow(QuotaExceededError)
    expect(() => saveLocalRoute('One too many', SNAPSHOT)).toThrow(/waiting to sync/)
    // Nothing was written or dropped.
    expect(listLocalRoutes()).toHaveLength(MAX_LOCAL_ROUTES)
    expect(listLocalRoutes().some((r) => r.name === 'One too many')).toBe(false)
  })

  it('reports evicted ids as pending deletes for sync', () => {
    seed(Array.from({ length: MAX_LOCAL_ROUTES }, (_, i) => record(`r-${i}`)))

    saveLocalRoute('New walk', SNAPSHOT)

    expect(listPendingDeletes()).toHaveLength(1)
  })
})

describe('AC-2 ~4 MB byte quota', () => {
  it('estimates the stored payload size', () => {
    expect(estimateLocalBytes([])).toBeLessThan(100)
    expect(estimateLocalBytes([record('a')])).toBeGreaterThan(estimateLocalBytes([]))
  })

  it('evicts synced routes until the byte cap is met', () => {
    // Two large routes: adding a third must evict the oldest synced one.
    const big = 'x'.repeat(Math.floor(MAX_LOCAL_BYTES / 4))
    const bigSnapshot = { ...SNAPSHOT, explanation: [big] }
    seed([
      record('small', { last_accessed_at: '2026-11-27T00:00:00Z' }),
      record('big-old', {
        snapshot: bigSnapshot,
        last_accessed_at: '2026-11-01T00:00:00Z',
      }),
      record('big-new', {
        snapshot: bigSnapshot,
        last_accessed_at: '2026-11-26T00:00:00Z',
      }),
    ])

    const { evicted } = saveLocalRouteWithResult('Another big walk', bigSnapshot)

    expect(evicted.map((r) => r.id)).toContain('big-old')
    expect(estimateLocalBytes(listLocalRoutes())).toBeLessThanOrEqual(MAX_LOCAL_BYTES)
    expect(listLocalRoutes().some((r) => r.id === 'small')).toBe(true)
  })

  it('enforceQuota throws instead of dropping unsynced bytes', () => {
    const big = 'x'.repeat(MAX_LOCAL_BYTES)
    const candidate = record('candidate', {
      snapshot: { ...SNAPSHOT, explanation: [big] },
      synced: false,
    })

    expect(() => enforceQuota([record('unsynced', { synced: false })], candidate)).toThrow(
      QuotaExceededError,
    )
  })
})

describe('AC-2 90-day TTL from last access', () => {
  it('silently sweeps routes older than 90 days on load, synced or not', () => {
    const stale = new Date(now - LOCAL_ROUTE_TTL_MS - 1000).toISOString()
    seed([
      record('stale-synced', { last_accessed_at: stale }),
      record('stale-unsynced', { last_accessed_at: stale, synced: false }),
      record('fresh', { last_accessed_at: new Date(now).toISOString(), synced: false }),
    ])

    const routes = listLocalRoutes()

    expect(routes.map((r) => r.id)).toEqual(['fresh'])
    expect(listPendingDeletes().sort()).toEqual(['stale-synced', 'stale-unsynced'])
  })

  it('keeps a route accessed exactly within the TTL window', () => {
    const recent = new Date(now - LOCAL_ROUTE_TTL_MS + 60_000).toISOString()
    seed([record('recent', { last_accessed_at: recent })])

    expect(listLocalRoutes()).toHaveLength(1)
  })

  it('measures age from last_accessed_at, not created_at', () => {
    seed([
      record('old-but-recalled', {
        created_at: '2020-01-01T00:00:00Z',
        updated_at: '2020-01-01T00:00:00Z',
        last_accessed_at: new Date(now - 1000).toISOString(),
      }),
    ])

    expect(listLocalRoutes().map((r) => r.id)).toEqual(['old-but-recalled'])
  })

  it('does not queue pending deletes when sync is disabled', () => {
    storage['cwr:saved:sync-disabled'] = '1'
    const stale = new Date(now - LOCAL_ROUTE_TTL_MS - 1000).toISOString()
    seed([record('stale', { last_accessed_at: stale })])

    expect(listLocalRoutes()).toEqual([])
    expect(listPendingDeletes()).toEqual([])
  })

  it('refreshes last_accessed_at on recall so the route survives the sweep', () => {
    const almostStale = new Date(now - LOCAL_ROUTE_TTL_MS + 60_000).toISOString()
    seed([record('recalled', { last_accessed_at: almostStale })])

    const recalled = recallLocalRoute('recalled')

    expect(recalled).not.toBeNull()
    expect(Date.parse(recalled!.last_accessed_at)).toBe(now)

    // Two minutes later the old timestamp would have expired; the refreshed
    // one keeps the route alive.
    vi.setSystemTime(now + 120_000)
    expect(listLocalRoutes().map((r) => r.id)).toEqual(['recalled'])
  })

  it('recall returns null for an unknown id and writes nothing extra', () => {
    expect(recallLocalRoute('missing')).toBeNull()
  })

  it('a saved route starts with a fresh last_accessed_at and is unsynced', () => {
    const saved = saveLocalRoute('Fresh', SNAPSHOT)

    expect(saved.last_accessed_at).toBe(new Date(now).toISOString())
    expect(saved.synced).toBe(false)
    expect(recallLocalRoute(saved.id)?.id).toBe(saved.id)
    deleteLocalRoute(saved.id)
    expect(listLocalRoutes()).toEqual([])
  })
})
