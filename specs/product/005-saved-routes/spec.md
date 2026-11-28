# 005 Saved Routes — Spec

Status: rewritten for local-first storage (045, 2026-11-28).

## What / Why

Persist scored routes and the walker's preferences so a walk can be recalled
later. The durable copy is the walker's browser (`localStorage`); the server
keeps a best-effort JSON sync cache so a second browser (or a re-created
browser profile) can adopt the same anonymous holder. No accounts: an opaque
bearer token identifies a holder.

This replaces the original Postgres design. The free Render deployment has no
persistent disk, and a SQL service for a handful of route snapshots was
disproportionate; the browser is the correct home for the walker's own walks.

## Scope

- **Local store (primary):** routes and preferences save, list, recall and
  delete in `localStorage`; a reload preserves them with no backend.
- **Route shape:** id, name, the route snapshot (request, response, geometry,
  comfort score, weather), `created_at`, `updated_at`, `last_accessed_at`, a
  per-record `version` and a `synced` flag.
- **Preferences:** `default_preference`, `prefer_lit`, `avoid_traffic` plus a
  version; the manual preference drives the next route.
- **Quota:** at most 300 routes and ~4 MB of stored JSON. The oldest **synced**
  routes are evicted with a visible notice; when every route is unsynced the
  save is refused with a clear message. Unsynced work is never silently lost.
- **TTL:** routes untouched for 90 days are swept on load. Recall refreshes
  `last_accessed_at`; the sweep is silent and applies to synced and unsynced
  routes alike. TTL deletes join the pending-delete queue when sync is on.
- **Sync API:** `GET/PUT /saved-routes/snapshot`, bearer-scoped. The PUT body is
  `{routes, prefs, deleted_ids}`; the server merges by version (last write
  wins, ties on `updated_at` then id), applies deletes, increments `revision`
  and returns the canonical snapshot.
- **Sync store:** one JSON file (`SAVED_ROUTES_FILE`, default
  `data/saved_routes.json`) with a process `flock`, a thread lock and an atomic
  `os.replace`. Single uvicorn worker; the file is a cache, not the record.
- **Sync lifecycle:** pull on load and push after each local change (debounced),
  with an offline queue and retry/backoff, a status line
  (`Saved locally / Syncing / Synced / Offline — will retry`) and Retry.
- **Sync code:** the bearer token, shown with a warning that anyone holding it
  can read/write the anonymous routes. Entering a code adopts the holder, pulls,
  merges local unsynced routes, then pushes.
- **Sync flag:** `SAVED_SYNC=0` disables only the backend path; local Saved
  keeps working and makes no snapshot requests.

## Non-goals

- Accounts, passwords, public sharing or automatic background cross-device
  sync. Sync is manual via the code in v1.
- A persistent server disk or an external database. The JSON file may reset on
  a free Render deploy; the browser copy re-syncs.
- Export/import UI, conflict prompts and real-time collaboration.
- Changing the route/comfort payloads or the visual language.

## Acceptance Criteria

- [ ] AC-1: **Local routes.** Save, list, recall and delete work entirely in
  `localStorage`; a reload preserves the routes; no backend is needed. Recall
  reproduces the saved scored route.
- [ ] AC-2: **Local preferences.** The manual preference and toggles persist
  locally, survive a reload, and the chosen preference is applied to the next
  route (`Manual:` on the chip).
- [ ] AC-3: **JSON sync cache.** The bearer-scoped snapshot GET/PUT is backed by
  one JSON file with atomic replace + locks; version LWW, pending deletes,
  delete-stale-absent (synced only) and purge-after-ack behave as specified;
  `SAVED_ROUTES_FILE` relocates the file and concurrent writes cannot corrupt
  it.
- [ ] AC-4: **Sync lifecycle and code.** Sync runs on load and after a change,
  queues offline mutations and retries; the dialog shows the sync status, the
  last sync and Retry. The token is a copyable sync code with a warning; an
  entered code adopts the holder, pulls, merges unsynced routes and pushes.
  `SAVED_SYNC=0` leaves local Saved working with no snapshot requests.
- [ ] AC-5: **Quota and TTL.** The 300-route/4 MB cap evicts the oldest synced
  routes with a visible notice and refuses a save when every route is unsynced.
  The silent 90-day-from-last-access sweep runs on load and recall refreshes the
  timer.
- [ ] AC-6: **Scoping.** A holder can only read or merge their own snapshot;
  another holder's routes are never returned. Tokens are hashed at rest and
  never appear in URLs or logs.
- [ ] AC-7: **Verification.** `pytest`, ruff, mypy, frontend check/lint/unit,
  `make e2e` and the strict acceptance pass are green; no test or run needs
  Postgres. (045 is the implementation spec; this spec is the durable contract.)
