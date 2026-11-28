// Saved routes client (spec 005-saved-routes, task T8; spec 045-local-saved-routes, task T7)
// Types + token helpers + the app-facing saved-routes entry points. The entry
// points are backed by the localStorage store in savedStore.ts (spec 045 T1):
// routes and preferences save, list, recall and delete entirely in
// localStorage, with no backend required.

import type { ComfortProfileSegment } from './map/comfortBands'
import {
  deleteLocalRoute,
  getLocalPrefs,
  listLocalRoutes,
  recallLocalRoute,
  saveLocalRouteWithResult,
  updateLocalPrefs,
  type LocalSavedRoute,
} from './savedStore'

/** A saved route as returned by the API. */
export interface SavedRoute {
  id: string
  name: string
  description?: string
  snapshot: RouteSnapshot
  created_at: string
  updated_at: string
}

/**
 * The persisted row as the API returns it (spec 005 T7): the database stores
 * the original request and the route response, not the client's `snapshot`
 * shape. `toSavedRoute` is the one adapter between the two.
 */
export interface SavedRouteRow {
  id: string
  holder_id?: string
  request?: { name?: string; description?: string } & Record<string, unknown>
  response?: RouteSnapshot & { name?: string; description?: string }
  created_at?: string
  last_accessed_at?: string
  /** Legacy/hand-written client shape; accepted so a stale deployment is safe. */
  name?: string
  description?: string
  snapshot?: RouteSnapshot
  updated_at?: string
}

/** Map an API row (request/response) or a legacy client row to `SavedRoute`. */
export function toSavedRoute(row: SavedRouteRow): SavedRoute {
  const snapshot = (row.snapshot ?? row.response) as RouteSnapshot
  const name =
    row.name ??
    row.request?.name ??
    (row.response as { name?: string } | undefined)?.name ??
    snapshot?.name ??
    'Saved route'
  const description =
    row.description ??
    row.request?.description ??
    (row.response as { description?: string } | undefined)?.description
  return {
    id: row.id,
    name,
    ...(description ? { description } : {}),
    snapshot,
    created_at: row.created_at ?? '',
    updated_at: row.updated_at ?? row.last_accessed_at ?? row.created_at ?? '',
  }
}

/** User preferences persisted server-side. */
export interface Prefs {
  default_preference: string
  shade: number
  quiet: number
  greenery: number
  prefer_lit: boolean
  avoid_traffic: boolean
}

/** The route payload captured when a route is saved. */
export interface RouteSnapshot {
  name: string
  waypoints: { lat: number; lng: number }[]
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  distance_m: number
  duration_s: number
  comfort_score: number
  explanation: string[]
  applied_preference: string
  preference_source: 'auto' | 'manual'
  weather: { temperature: number; cloudCover: number }
  comfort_profile: ComfortProfileSegment[] | null
  timestamp: string
}

const TOKEN_KEY = 'swarm_saved_routes_token'

/** Return the stored token, or null if none was minted yet. */
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

/** Mint a 128-bit hex token into localStorage on first run; return it. */
export function ensureToken(): string {
  const existing = getToken()
  if (existing) return existing
  const bytes = new Uint8Array(16) // 128 bits
  crypto.getRandomValues(bytes)
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* storage unavailable; token stays session-only */
  }
  return token
}

/**
 * Whether the saved-routes feature is on. With the local store (spec 045) the
 * feature is always on: routes and preferences live entirely in localStorage,
 * so there is no backend capability to probe. Kept async so existing callers
 * (`await isSavedAvailable()`) are unchanged.
 */
export async function isSavedAvailable(): Promise<boolean> {
  return true
}

/** Test hook: reset the cached capability probe (no-op for the local store). */
export function resetSavedAvailable(): void {
  /* local store is always available; nothing to reset */
}

/** Save a new route to the local store, reporting quota evictions. */
export async function saveRouteWithResult(
  name: string,
  snapshot: RouteSnapshot,
): Promise<{ route: LocalSavedRoute; evicted: LocalSavedRoute[] }> {
  return saveLocalRouteWithResult(name, snapshot)
}

/** Save a new route to the local store. */
export async function saveRoute(name: string, snapshot: RouteSnapshot): Promise<SavedRoute> {
  return (await saveRouteWithResult(name, snapshot)).route
}

/** List all locally saved routes, newest first. */
export async function listRoutes(): Promise<SavedRoute[]> {
  return listLocalRoutes()
}

/** Recall a single locally saved route by id; throws when absent. */
export async function recallRoute(id: string): Promise<SavedRoute> {
  const route = recallLocalRoute(id)
  if (!route) throw new Error(`saved route not found: ${id}`)
  return route
}

/** Delete a locally saved route by id. */
export async function deleteRoute(id: string): Promise<void> {
  deleteLocalRoute(id)
}

/** Read the locally stored preferences. */
export async function getPrefs(): Promise<Prefs> {
  return getLocalPrefs()
}

/** Merge updated preferences into the local store and return the result. */
export async function updatePrefs(prefs: Prefs): Promise<Prefs> {
  updateLocalPrefs(prefs)
  return getLocalPrefs()
}
