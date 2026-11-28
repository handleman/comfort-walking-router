// Local saved-routes store (spec 045-local-saved-routes, tasks T1 + T2)
// localStorage-backed save/list/delete for routes, plus a small preferences
// record. Reuses the existing RouteSnapshot / SavedRoute / Prefs shapes from
// savedRoutes.ts. T2 adds the 300-route / ~4 MB quota (evict oldest synced,
// refuse when everything is unsynced) and the silent 90-day-from-last-access
// TTL sweep that runs on load; recall refreshes the timer.

import type { SavedRoute, RouteSnapshot, Prefs } from './savedRoutes'

const LOCAL_ROUTES_KEY = 'swarm_local_saved_routes'
const LOCAL_PREFS_KEY = 'swarm_local_prefs'
const LOCAL_PENDING_DELETES_KEY = 'swarm_local_pending_deletes'

/** Quota (spec 045 T2): at most 300 routes and ~4 MB of stored JSON. */
export const MAX_LOCAL_ROUTES = 300
export const MAX_LOCAL_BYTES = 4 * 1024 * 1024

/** TTL (spec 045 T2): routes not accessed for 90 days are swept on load. */
export const LOCAL_ROUTE_TTL_MS = 90 * 24 * 60 * 60 * 1000

/** Error thrown when a save would exceed the quota and nothing may be
 *  evicted (every stored route is unsynced). */
export class QuotaExceededError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QuotaExceededError'
  }
}

/** The outcome of a save, so the UI can surface a visible eviction notice. */
export interface SaveLocalResult {
  route: LocalSavedRoute
  evicted: LocalSavedRoute[]
}

/** Legacy keys used by earlier iterations of this spec. */
const LEGACY_ROUTES_KEYS = ['swarm_saved_walks', 'mellow_walk_saved_routes']

/** A locally-stored saved route keeps the public shape but adds a local id. */
export interface LocalSavedRoute extends SavedRoute {
  local: true
  /** Last time the route was recalled (or saved); drives the 90-day TTL. */
  last_accessed_at: string
  /** False until the sync layer (T4) acks the route; never evict unsynced. */
  synced: boolean
}

/** The stored collection shape; kept minimal and versioned by a key. */
interface StoredRouteCollection {
  routes: LocalSavedRoute[]
}

/**
 * Normalise one legacy record into a LocalSavedRoute. Legacy entries predate
 * the `local` flag (and may lack timestamps or a name), so any record with a
 * string `id` and a `snapshot` is accepted and upgraded; anything else is
 * dropped. Returns null for records that cannot be a saved route at all.
 */
function toLocalRoute(record: unknown): LocalSavedRoute | null {
  if (!record || typeof record !== 'object') return null
  const r = record as Partial<SavedRoute>
  if (typeof r.id !== 'string' || !r.snapshot) return null
  const now = new Date().toISOString()
  const created_at = typeof r.created_at === 'string' && r.created_at ? r.created_at : now
  const updated_at = typeof r.updated_at === 'string' && r.updated_at ? r.updated_at : created_at
  const last = (r as Partial<LocalSavedRoute>).last_accessed_at
  return {
    ...(r as SavedRoute),
    id: r.id,
    name: typeof r.name === 'string' && r.name ? r.name : (r.snapshot.name ?? 'Saved route'),
    snapshot: r.snapshot,
    created_at,
    updated_at,
    last_accessed_at: typeof last === 'string' && last ? last : updated_at,
    // Legacy records predate sync; treat them as unsynced so the quota never
    // evicts them silently.
    synced: (r as Partial<LocalSavedRoute>).synced === true,
    local: true,
  }
}

function migrateLegacyRoutes(): LocalSavedRoute[] | null {
  try {
    for (const key of LEGACY_ROUTES_KEYS) {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw) as unknown
      const candidates: unknown[] = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as StoredRouteCollection).routes)
          ? (parsed as StoredRouteCollection).routes
          : []
      const routes = candidates.map(toLocalRoute).filter((r): r is LocalSavedRoute => r !== null)
      // Only report a migration when something valid was found; returning
      // null lets readRoutes avoid persisting an empty collection over
      // un-migrated legacy data.
      if (routes.length > 0) return routes
    }
  } catch {
    /* ignore corrupt legacy data */
  }
  return null
}

/**
 * Read only the current-key collection, with no legacy migration. Used by
 * saveLocalRoute so that a first write to the new store takes precedence
 * over legacy data instead of resurrecting legacy records into it.
 */
function normaliseRoutes(routes: LocalSavedRoute[]): LocalSavedRoute[] {
  return routes.map(toLocalRoute).filter((r): r is LocalSavedRoute => r !== null)
}

function readStoredRoutes(): LocalSavedRoute[] {
  try {
    const raw = localStorage.getItem(LOCAL_ROUTES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as StoredRouteCollection
    return normaliseRoutes(Array.isArray(parsed.routes) ? parsed.routes : [])
  } catch {
    return []
  }
}

function readRoutes(): LocalSavedRoute[] {
  try {
    const raw = localStorage.getItem(LOCAL_ROUTES_KEY)
    if (!raw) {
      const legacy = migrateLegacyRoutes()
      if (legacy) {
        const swept = sweepExpiredRoutes(legacy)
        writeRoutes(swept)
        return swept
      }
      return []
    }
    const parsed = JSON.parse(raw) as StoredRouteCollection
    const routes = normaliseRoutes(Array.isArray(parsed.routes) ? parsed.routes : [])
    // T2: the 90-day-from-last-access sweep runs on load, silently, and
    // applies to every route (synced or not). Only rewrite when it removed
    // something, so a plain read stays a read.
    const kept = sweepExpiredRoutes(routes)
    if (kept.length !== routes.length) writeRoutes(kept)
    return kept
  } catch {
    return []
  }
}

/** Whether the sync layer is enabled. `SAVED_SYNC=0` disables only sync. */
function syncEnabled(): boolean {
  try {
    return localStorage.getItem('cwr:saved:sync-disabled') !== '1'
  } catch {
    return true
  }
}

/** Record ids swept by the TTL so the sync layer pushes the deletes. */
function queuePendingDeletes(ids: string[]): void {
  if (ids.length === 0 || !syncEnabled()) return
  try {
    const raw = localStorage.getItem(LOCAL_PENDING_DELETES_KEY)
    const existing: unknown = raw ? JSON.parse(raw) : []
    const pending = new Set(Array.isArray(existing) ? (existing as string[]) : [])
    for (const id of ids) pending.add(id)
    localStorage.setItem(LOCAL_PENDING_DELETES_KEY, JSON.stringify([...pending]))
  } catch {
    /* storage unavailable; the local sweep still happened */
  }
}

/** Ids awaiting a sync delete (T4 consumes and clears them after an ack). */
export function listPendingDeletes(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_PENDING_DELETES_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

/** Remove every route whose last access is older than 90 days. Silent. */
function sweepExpiredRoutes(
  routes: LocalSavedRoute[],
  now: number = Date.now(),
): LocalSavedRoute[] {
  const expired: string[] = []
  const kept = routes.filter((r) => {
    const accessed = Date.parse(r.last_accessed_at || r.updated_at || r.created_at)
    // Unparseable timestamps are not evidence of age: keep the route.
    const stale = Number.isFinite(accessed) && now - accessed > LOCAL_ROUTE_TTL_MS
    if (stale) expired.push(r.id)
    return !stale
  })
  queuePendingDeletes(expired)
  return kept
}

/** Approximate size of the persisted collection, in bytes (UTF-16 units). */
export function estimateLocalBytes(routes: LocalSavedRoute[]): number {
  return JSON.stringify({ routes }).length * 2
}

/**
 * Make room for `candidate`: evict the oldest *synced* routes first, never an
 * unsynced one. Throws QuotaExceededError when the quota still cannot be met
 * (i.e. every remaining route is unsynced). Returns the routes to persist and
 * the evicted routes so the caller can show a visible notice.
 */
export function enforceQuota(
  routes: LocalSavedRoute[],
  candidate: LocalSavedRoute,
): { routes: LocalSavedRoute[]; evicted: LocalSavedRoute[] } {
  const kept = [...routes]
  const evicted: LocalSavedRoute[] = []
  const overQuota = () =>
    kept.length + 1 > MAX_LOCAL_ROUTES || estimateLocalBytes([...kept, candidate]) > MAX_LOCAL_BYTES

  while (overQuota()) {
    // Oldest synced by last access, falling back to updated/created. Ties keep
    // the current order (stable sort), so the oldest stored record goes first.
    let oldestIndex = -1
    let oldestTime = Number.POSITIVE_INFINITY
    kept.forEach((r, index) => {
      if (!r.synced) return
      const time = Date.parse(r.last_accessed_at || r.updated_at || r.created_at)
      const comparable = Number.isFinite(time) ? time : 0
      if (comparable < oldestTime) {
        oldestTime = comparable
        oldestIndex = index
      }
    })
    if (oldestIndex < 0) {
      throw new QuotaExceededError(
        `Saved walks are full (${MAX_LOCAL_ROUTES} routes / ~4 MB). ` +
          'Every saved walk is still waiting to sync, so nothing can be removed safely. ' +
          'Delete a walk or sync before saving another.',
      )
    }
    const [removed] = kept.splice(oldestIndex, 1)
    evicted.push(removed)
    // The evicted route is deleted locally; make the deletion propagate.
    queuePendingDeletes([removed.id])
  }
  return { routes: [candidate, ...kept], evicted }
}

function writeRoutes(routes: LocalSavedRoute[]): void {
  try {
    const payload = JSON.stringify({ routes })
    localStorage.setItem(LOCAL_ROUTES_KEY, payload)
  } catch {
    /* storage unavailable or unserialisable; writes are silently ignored */
  }
}

/**
 * Generate a short random id for a locally saved route. Ids must be unique
 * within the stored collection: `deleteLocalRoute` removes the first record
 * matching an id, so a duplicate would delete the wrong route. When the
 * (stubbed or real) RNG returns bytes that collide with an existing id, the
 * collision is mixed into the next attempt so retries actually differ.
 */
function makeLocalId(taken: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 8; attempt++) {
    const bytes = new Uint8Array(8)
    crypto.getRandomValues(bytes)
    bytes[7] = (bytes[7] + attempt) & 0xff
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    if (!taken.has(id)) return id
  }
  // Deterministic last resort: derive an id from the existing ids so the
  // collection stays addressable even under a broken RNG.
  let id = ''
  do {
    id = `local-${taken.size.toString(16)}${id ? `-${id.length.toString(16)}` : ''}`
  } while (taken.has(id))
  return id
}

/** Persist a route locally, enforcing the quota and reporting evictions. */
export function saveLocalRouteWithResult(name: string, snapshot: RouteSnapshot): SaveLocalResult {
  // Read the current store only: a first write must not pull legacy records
  // into the new collection (the current key takes precedence once written).
  const routes = sweepExpiredRoutes(readStoredRoutes())
  const taken = new Set(routes.map((r) => r.id))
  const now = new Date().toISOString()
  const route: LocalSavedRoute = {
    id: makeLocalId(taken),
    name,
    snapshot,
    created_at: now,
    updated_at: now,
    last_accessed_at: now,
    synced: false,
    local: true,
  }
  // Estimate before writing: the new route is included in the size check.
  const { routes: next, evicted } = enforceQuota(routes, route)
  writeRoutes(next)
  return { route, evicted }
}

/** Persist a route locally. Throws QuotaExceededError when nothing may be
 *  evicted; evictions of synced routes are reported on the returned route's
 *  companion API `saveLocalRouteWithResult`. */
export function saveLocalRoute(name: string, snapshot: RouteSnapshot): LocalSavedRoute {
  return saveLocalRouteWithResult(name, snapshot).route
}

/** List all locally saved routes, newest first. Runs the TTL sweep on load. */
export function listLocalRoutes(): LocalSavedRoute[] {
  return readRoutes()
}

/** Recall a single locally saved route by id, or null when absent. Recalling
 *  refreshes `last_accessed_at`, restarting the 90-day TTL. */
export function recallLocalRoute(id: string): LocalSavedRoute | null {
  const routes = readRoutes()
  const index = routes.findIndex((r) => r.id === id)
  if (index < 0) return null
  const recalled: LocalSavedRoute = {
    ...routes[index],
    last_accessed_at: new Date().toISOString(),
  }
  routes[index] = recalled
  writeRoutes(routes)
  return recalled
}

/** Delete a locally saved route by id. */
export function deleteLocalRoute(id: string): void {
  const routes = readRoutes()
  const index = routes.findIndex((r) => r.id === id)
  if (index === -1) return
  routes.splice(index, 1)
  writeRoutes(routes)
}

/** Default local preferences. Mirrors savedRoutes.ts NO_DB_PREFS. */
export const DEFAULT_LOCAL_PREFS: Prefs = {
  default_preference: '',
  shade: 0,
  quiet: 0,
  greenery: 0,
  prefer_lit: false,
  avoid_traffic: false,
}

/** Read local preferences from localStorage. */
export function getLocalPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY)
    if (!raw) return DEFAULT_LOCAL_PREFS
    const parsed = JSON.parse(raw) as Partial<Prefs>
    return { ...DEFAULT_LOCAL_PREFS, ...parsed }
  } catch {
    return DEFAULT_LOCAL_PREFS
  }
}

/** Write local preferences to localStorage. Partial updates are merged with the
 *  currently stored preferences so callers can update a single setting.
 */
export function updateLocalPrefs(prefs: Partial<Prefs>): void {
  try {
    const merged = { ...getLocalPrefs(), ...prefs }
    const payload = JSON.stringify(merged)
    localStorage.setItem(LOCAL_PREFS_KEY, payload)
  } catch {
    /* storage unavailable or unserialisable; writes are silently ignored */
  }
}

/** Reset local preferences to the default values. */
export function resetLocalPrefs(): void {
  updateLocalPrefs(DEFAULT_LOCAL_PREFS)
}
