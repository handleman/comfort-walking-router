# 045 Local Saved Routes — Tasks

- [ ] T1 (AC-1): **Local routes + prefs store.** Add `frontend/src/lib/savedStore.ts`
  with the versioned `cwr:saved:v1` record (routes, prefs, pending deletes,
  last sync), local `list/save/recall/delete` and `get/updatePrefs`, a
  `last_accessed_at` refresh on recall, and a one-time migration that keeps
  `swarm_saved_routes_token`. Wire the Saved dialog and preference panel to the
  local store first; no backend call is required for save/list/recall/delete/
  prefs. Add Vitest coverage for CRUD, prefs and reload/migration. The route
  snapshot shape (`{request,response}`) and the 041 visual language stay
  unchanged.

- [x] T2 (AC-2): **Quota and TTL.** Enforce 300 routes / ~4 MB in the local
  store: estimate before writing, evict the oldest `synced` routes with a
  visible toast, and refuse a new save when every route is unsynced. On load,
  silently sweep routes older than 90 days since `last_accessed_at` (recall
  refreshes it); add swept ids to `pending_deletes` when sync is on. Cover
  eviction, refusal, TTL-from-last-access and recall-refresh with Vitest and a
  mobile e2e. Do not evict unsynced routes.

- [x] T3 (AC-3): **JSON file store + snapshot API.** Add
  `app/saved_store.py`: `SAVED_ROUTES_FILE` (default `data/saved_routes.json`,
  gitignored), atomic temp-file + `os.replace`, `fcntl` lock, holder =
  SHA-256 bearer hash, routes/prefs/revision, version-max LWW with
  `updated_at`/id tie-break, delete application and revision increment; a
  corrupt file is a typed error. Replace the CRUD router with
  `GET/PUT /saved-routes/snapshot` (bearer scoped) and update
  `/capabilities` to `saved_routes: true`, `sync: true|false`, `store: "json"`.
  Add pytest for atomic/locked concurrent writes, merge/tie-break/delete,
  corrupt file, scoping and the endpoints. No Postgres import remains in the
  saved-routes path.

- [x] T4 (AC-4): **Sync engine.** Add the local↔snapshot sync in
  `savedStore`/`savedRoutes`: pull the bearer snapshot, merge by version/per-route
  `synced`, apply delete-stale-absent only to `synced` routes, keep unsynced
  routes, push local changes + `pending_deletes`, mark acked routes `synced`,
  clear deletes after ack, and queue/retry when offline. `SAVED_SYNC=0` makes no
  backend calls. No UI changes in this task; Vitest with a mocked fetch for
  pull/merge/delete/pending/ack/offline/flag.

- [x] T5 (AC-5): **Remove the Postgres runtime.** Delete `app/db.py`,
  `app/migrations`, the DB repository modules (`holders`, `routes`, `prefs`),
  the old saved-routes CRUD/prefs endpoints and `bearer_holder` DB gate, the
  startup migration hook and the `app.db` imports. Keep the JSON snapshot
  router and `store_holder`; `/capabilities` must not expose a DB requirement.
  Remove `psycopg`/`alembic` from the app dependencies. Update/remove the tests
  that import the DB layer; no app runtime import may require Postgres. (DB
  tooling, env and the 005 rewrite are T9.)

- [x] T6 (AC-6): **Verification, docs and live round-trip.** Update app
  docs/README/AGENTS/changelog for local-first saved routes, `SAVED_ROUTES_FILE`
  and `SAVED_SYNC`; run pytest, ruff, mypy, frontend check/lint/unit, the full
  e2e suite, the strict acceptance for 001–045 and a live file-store sync
  round-trip (save → snapshot → restore → delete) on the deployed app. Confirm
  no Postgres process is needed, the 90-day/300-route policies are documented,
  and no operator-written feature code was added (the queue owns this spec).

- [x] T7 (AC-1): **Wire T1 into the app.** Replace the API calls in
  `App.svelte` for list/save/recall/delete and prefs with `savedStore`
  (`listLocalRoutes`, `saveLocalRoute`, `recallLocalRoute`, `deleteLocalRoute`,
  `getLocalPrefs`, `updateLocalPrefs`), make Saved always available locally
  (no `/capabilities` or 503 gating for visibility), and add
  `frontend/src/lib/savedStore.test.ts` covering save/list/recall/delete,
  prefs, migration of the legacy token/keys, and a reload. T1's module alone
  is not AC-1; this task closes the wiring and tests.

- [x] T8 (AC-4): **Sync status and code UI.** Add the Saved-dialog status
  (“Saved locally / Synced / Offline — will retry”, last sync, Retry) driven by
  the T4 engine, and the **Sync code** section: show/copy the token with a
  warning; entering a code adopts that holder, pulls, merges local unsynced
  routes and pushes. Add Vitest for the code/merge helper and a two-context e2e
  (save in A, enter A's code in B, see the route) plus the `SAVED_SYNC=0` path.

- [x] T9 (AC-5): **Remove DB tooling and rewrite 005.** Delete `harness/db.sh`
  and its `DB_ENV` Makefile uses, the `swarm-db-*` targets, the `db:` and
  `drivers.db:` entries in `swarm.yaml`, `DATABASE_URL` from `render.yaml` and
  `.env.example`, and the DB live checks in 004/005 `live.toml`/the live lane.
  Rewrite `specs/product/005-saved-routes` and its acceptance/tests/e2e to the
  local/JSON sync contract so nothing skips for a missing DB. Update docs/README
  and confirm no test or run needs Postgres.
