import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RouteSnapshot } from './savedRoutes'
import {
  DEFAULT_LOCAL_PREFS,
  deleteLocalRoute,
  getLocalPrefs,
  listLocalRoutes,
  recallLocalRoute,
  resetLocalPrefs,
  saveLocalRoute,
  updateLocalPrefs,
} from './savedStore'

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

beforeEach(() => {
  storage = {}
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => {
      storage[key] = value
    },
    removeItem: (key: string) => {
      delete storage[key]
    },
    clear: () => {
      for (const key of Object.keys(storage)) {
        delete storage[key]
      }
    },
  })
  vi.stubGlobal('crypto', {
    getRandomValues: (arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i++) {
        arr[i] = i + 1
      }
      return arr
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('saveLocalRoute', () => {
  it('persists a route and marks it as local', () => {
    const saved = saveLocalRoute('Park entrance', SNAPSHOT)

    expect(saved.local).toBe(true)
    expect(saved.name).toBe('Park entrance')
    expect(saved.snapshot).toEqual(SNAPSHOT)
    expect(saved.id).toHaveLength(16)
    expect(listLocalRoutes()).toHaveLength(1)
  })

  it('places the newest route first', () => {
    saveLocalRoute('First', SNAPSHOT)
    saveLocalRoute('Second', SNAPSHOT)

    const routes = listLocalRoutes()
    expect(routes[0].name).toBe('Second')
    expect(routes[1].name).toBe('First')
  })
})

describe('recallLocalRoute', () => {
  it('returns the matching route by id and refreshes last access', () => {
    const saved = saveLocalRoute('Park entrance', SNAPSHOT)

    const recalled = recallLocalRoute(saved.id)
    expect(recalled?.id).toBe(saved.id)
    expect(recalled?.snapshot).toEqual(saved.snapshot)
    expect(Date.parse(recalled?.last_accessed_at ?? '')).toBeGreaterThanOrEqual(
      Date.parse(saved.last_accessed_at),
    )
  })

  it('returns null for an unknown id', () => {
    expect(recallLocalRoute('missing')).toBeNull()
  })
})

describe('deleteLocalRoute', () => {
  it('removes the route with the given id', () => {
    const first = saveLocalRoute('First', SNAPSHOT)
    const second = saveLocalRoute('Second', SNAPSHOT)

    deleteLocalRoute(first.id)

    expect(listLocalRoutes()).toEqual([second])
  })
})

describe('local preferences', () => {
  it('returns defaults when nothing is stored', () => {
    expect(getLocalPrefs()).toEqual(DEFAULT_LOCAL_PREFS)
  })

  it('merges partial updates with existing prefs', () => {
    updateLocalPrefs({ shade: 80, prefer_lit: true })

    expect(getLocalPrefs()).toEqual({
      ...DEFAULT_LOCAL_PREFS,
      shade: 80,
      prefer_lit: true,
    })
  })

  it('persists the extra walking time stop', () => {
    updateLocalPrefs({ max_extra_minutes: 10 })

    expect(getLocalPrefs().max_extra_minutes).toBe(10)
  })

  it('resetLocalPrefs restores defaults', () => {
    updateLocalPrefs({ quiet: 100 })
    resetLocalPrefs()

    expect(getLocalPrefs()).toEqual(DEFAULT_LOCAL_PREFS)
  })
})

describe('reload persistence', () => {
  it('keeps saved routes across re-reads', () => {
    const saved = saveLocalRoute('Park entrance', SNAPSHOT)

    expect(listLocalRoutes()).toEqual([saved])
  })

  it('keeps preferences across re-reads', () => {
    updateLocalPrefs({ greenery: 60 })

    expect(getLocalPrefs().greenery).toBe(60)
  })
})

describe('legacy migration', () => {
  it('migrates an array stored under the swarm_saved_walks key', () => {
    storage['swarm_saved_walks'] = JSON.stringify([
      { id: 'legacy-1', snapshot: SNAPSHOT, created_at: '2026-11-27T00:00:00Z' },
    ])

    const routes = listLocalRoutes()

    expect(routes).toHaveLength(1)
    expect(routes[0].id).toBe('legacy-1')
    expect(routes[0].local).toBe(true)
    expect(routes[0].name).toBe('Angerlohe park')
    expect(storage['swarm_local_saved_routes']).toContain('legacy-1')
  })

  it('migrates a wrapped collection under the mellow_walk_saved_routes key', () => {
    storage['mellow_walk_saved_routes'] = JSON.stringify({
      routes: [{ id: 'legacy-2', snapshot: SNAPSHOT }],
    })

    const routes = listLocalRoutes()

    expect(routes).toHaveLength(1)
    expect(routes[0].id).toBe('legacy-2')
  })

  it('ignores corrupt legacy data and returns an empty list', () => {
    storage['swarm_saved_walks'] = 'not-json'

    expect(listLocalRoutes()).toEqual([])
  })

  it('uses the new store when both legacy and current keys exist', () => {
    storage['swarm_saved_walks'] = JSON.stringify([{ id: 'legacy-old', snapshot: SNAPSHOT }])
    saveLocalRoute('Current', SNAPSHOT)

    const ids = listLocalRoutes().map((r) => r.id)

    expect(ids).not.toContain('legacy-old')
    expect(ids).toHaveLength(1)
  })
})

describe('wired round-trip (AC-1)', () => {
  it('saves, lists, recalls, deletes and round-trips prefs without touching fetch', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const saved = saveLocalRoute('Park entrance', SNAPSHOT)
    expect(listLocalRoutes()).toEqual([saved])
    const recalled = recallLocalRoute(saved.id)
    expect(recalled).toEqual({ ...saved, last_accessed_at: expect.any(String) })
    expect(Date.parse(recalled?.last_accessed_at ?? '')).toBeGreaterThanOrEqual(
      Date.parse(saved.last_accessed_at),
    )

    updateLocalPrefs({ shade: 80, prefer_lit: true })
    expect(getLocalPrefs()).toEqual({ ...DEFAULT_LOCAL_PREFS, shade: 80, prefer_lit: true })

    deleteLocalRoute(saved.id)
    expect(listLocalRoutes()).toEqual([])
    expect(recallLocalRoute(saved.id)).toBeNull()

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('keeps values readable after re-reading localStorage (reload)', () => {
    const saved = saveLocalRoute('Park entrance', SNAPSHOT)
    updateLocalPrefs({ greenery: 60 })

    // The store keeps no in-memory cache: every read goes back to
    // localStorage, so these reads are what a reload sees.
    const persisted = JSON.parse(storage['swarm_local_saved_routes']) as {
      routes: { id: string }[]
    }
    expect(persisted.routes.map((r) => r.id)).toEqual([saved.id])

    // The route re-read straight from localStorage still equals the saved
    // copy: a reload loses no route fields.
    const copy = listLocalRoutes()[0]
    expect(copy).toEqual(saved)

    // Recalling refreshes last_accessed_at, so the deep-equal check above
    // stays separate from the refreshed-timestamp assertion.
    const recalled = recallLocalRoute(saved.id)
    expect(recalled).toEqual({
      ...saved,
      last_accessed_at: expect.any(String),
    })
    expect(Date.parse(recalled?.last_accessed_at ?? '')).toBeGreaterThanOrEqual(
      Date.parse(saved.last_accessed_at),
    )

    expect(getLocalPrefs().greenery).toBe(60)
  })

  it('migrates legacy keys into swarm_local_saved_routes and keeps the browser token unchanged', () => {
    storage['swarm_saved_routes_token'] = 'token-abc-123'
    storage['swarm_saved_walks'] = JSON.stringify([
      { id: 'legacy-1', snapshot: SNAPSHOT, created_at: '2026-11-27T00:00:00Z' },
    ])

    const routes = listLocalRoutes()
    expect(routes.map((r) => r.id)).toEqual(['legacy-1'])
    expect(JSON.parse(storage['swarm_local_saved_routes'])).toEqual({ routes })

    saveLocalRoute('Park entrance', SNAPSHOT)
    updateLocalPrefs({ quiet: 40 })

    expect(storage['swarm_saved_routes_token']).toBe('token-abc-123')
  })
})

describe('fastest-route metadata', () => {
  it('round-trips the fastest fields with a saved snapshot', () => {
    const saved = saveLocalRoute('Detour', {
      ...SNAPSHOT,
      fastest_duration_s: 600,
      fastest_distance_m: 900,
    })

    expect(recallLocalRoute(saved.id)?.snapshot.fastest_duration_s).toBe(600)
    expect(recallLocalRoute(saved.id)?.snapshot.fastest_distance_m).toBe(900)
  })
})
