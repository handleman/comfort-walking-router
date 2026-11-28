import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  isSavedAvailable,
  resetSavedAvailable,
  saveRoute,
  toSavedRoute,
  type RouteSnapshot,
  type SavedRouteRow,
} from './savedRoutes'

const SNAPSHOT: RouteSnapshot = {
  name: 'Marienplatz, Munich',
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

const ROW: SavedRouteRow = {
  id: 'route-1',
  holder_id: 'holder-1',
  request: { name: 'Marienplatz, Munich' },
  response: SNAPSHOT,
  created_at: '2026-11-27T00:00:00Z',
  last_accessed_at: '2026-11-27T01:00:00Z',
}

afterEach(() => {
  vi.unstubAllGlobals()
  resetSavedAvailable()
})

describe('toSavedRoute', () => {
  it('adapts the persisted request/response row to the client shape', () => {
    const saved = toSavedRoute(ROW)

    expect(saved).toMatchObject({
      id: 'route-1',
      name: 'Marienplatz, Munich',
      snapshot: SNAPSHOT,
      created_at: '2026-11-27T00:00:00Z',
      updated_at: '2026-11-27T01:00:00Z',
    })
  })

  it('still accepts the legacy client row', () => {
    const saved = toSavedRoute({
      id: 'route-2',
      name: 'Legacy',
      snapshot: SNAPSHOT,
      created_at: '2026-11-27T00:00:00Z',
      updated_at: '2026-11-27T00:00:00Z',
    })

    expect(saved.name).toBe('Legacy')
    expect(saved.snapshot).toEqual(SNAPSHOT)
  })

  it('falls back to the response name when the request has none', () => {
    const saved = toSavedRoute({ ...ROW, request: {} })
    expect(saved.name).toBe('Marienplatz, Munich')
  })
})

describe('saveRoute', () => {
  it('saves to the local store without any fetch', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const saved = await saveRoute('Marienplatz, Munich', SNAPSHOT)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(saved.id).toBeTruthy()
    expect(saved.name).toBe('Marienplatz, Munich')
    expect(saved.snapshot).toEqual(SNAPSHOT)
  })
})

describe('isSavedAvailable', () => {
  it('is always true with the local store (no backend probe)', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    expect(await isSavedAvailable()).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
