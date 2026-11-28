# 005 Saved Routes — Plan

## Approach

Browser-first storage with a best-effort server cache (045 decisions):

1. **`frontend/src/lib/savedStore.ts`** — the localStorage store: namespaced
   keys, migration from the legacy token, quota + synced-only eviction, the
   90-day sweep, pending-delete queue and version metadata.
2. **`frontend/src/lib/savedRoutes.ts`** — the app-facing wrappers
   (`saveRoute`, `listRoutes`, `recallRoute`, `deleteRoute`, `getPrefs`,
   `updatePrefs`) and the snapshot sync engine (`syncSavedRoutes`,
   `adoptSyncCode`).
3. **`app/saved_store.py`** — the JSON file store: holder hash, locked
   read/modify/write, atomic replace, version LWW, deletes and `revision`.
4. **`app/saved_routes.py`** — `GET/PUT /saved-routes/snapshot` with a DB-free
   bearer holder; `app/main.py` reports `saved_routes: true`, a separate
   `sync` flag and `store: "json"` from `/capabilities`.
5. **`frontend/src/App.svelte`** — the Saved dialog (local list, recall/delete,
   status, Retry, copyable sync code, code entry) and the quota notice.
6. **Removal** — Postgres, Alembic, psycopg, migrations, DB repositories,
   `DATABASE_URL`, `harness/db.sh` and the DB make targets are gone; 004/005
   acceptance no longer depends on a database.

## Data flow

```
Browser localStorage (durable)
  routes + prefs + pending deletes + last sync
        │  pull GET /saved-routes/snapshot
        │  merge (version LWW, stale-synced delete)
        │  push PUT {routes, prefs, deleted_ids}
        ▼
Server JSON file (best-effort cache)
  holders[token_sha256] = {routes, prefs, revision}
```

Load: sweep TTL → pull → merge → push local changes. A mutation schedules a
debounced sync; a failure keeps local state and queues the change for Retry.

## Risks / Open Questions

- The JSON file resets on a free Render deploy/restart. The browser copy is the
  durable one and re-syncs, so this is acceptable for v1.
- Single uvicorn worker only; the lock + atomic replace protect concurrent
  requests in one process, not multiple replicas.
- A sync code grants read/write access to the anonymous holder. The UI warns;
  there is no rotation in v1.
- Quota is counted from the serialized store, so very large single snapshots can
  hit the ~4 MB cap before 300 routes.
