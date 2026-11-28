# 005 Saved Routes — Tasks

Implemented by 045-local-saved-routes. The tasks below describe the delivered
local-first feature; the old Postgres tasks are historical (045 removed them).

- [x] T1 (AC-1): Add the localStorage store in `frontend/src/lib/savedStore.ts`
  (namespaced keys, legacy-token migration, route CRUD, recall timestamp) with
  Vitest coverage.
- [x] T2 (AC-2): Store preferences locally and drive the next route from the
  manual preference; keep the existing chip/`Manual:` behaviour.
- [x] T3 (AC-3): Add `app/saved_store.py` (JSON file, `flock` + thread lock,
  atomic `os.replace`, holder hash, version LWW, deletes, revision) and
  `GET/PUT /saved-routes/snapshot` with a DB-free bearer holder; tests in
  `tests/test_saved_store.py`.
- [x] T4 (AC-4): Add the sync engine in `savedRoutes.ts` — pull/merge/push,
  delete-stale-absent only for synced routes, pending-delete ack, offline
  queue/retry and `SAVED_SYNC=0`; mocked-fetch Vitest coverage.
- [x] T5 (AC-4): Add the Saved-dialog status, last sync, Retry, copyable sync
  code and code adoption; two-context e2e in
  `frontend/e2e/saved-routes-sync.spec.ts`.
- [x] T6 (AC-5): Enforce the 300-route/~4 MB quota (evict oldest synced with a
  notice, refuse when all unsynced) and the 90-day TTL sweep; e2e in
  `frontend/e2e/saved-routes-quota.spec.ts`.
- [x] T7 (AC-6): Keep the bearer scoping on the JSON store; assert wrong-holder
  isolation and that tokens are hashed, never stored raw server-side.
- [x] T8 (AC-7): Remove Postgres and its tooling; keep `pytest`, ruff, mypy,
  frontend check/lint/unit, the e2e suite and the strict acceptance green.
