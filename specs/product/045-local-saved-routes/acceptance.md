# 045-local-saved-routes — Acceptance

Generated: 2026-11-28T19:48:47Z · Verdict: **PASS** (0 failed · 1 passed · 0 unverified · 3 n/a · 2 e2e)

| AC | Verdict | Source | Evidence |
| --- | --- | --- | --- |
| AC-2 | E2E | e2e | frontend/e2e/saved-routes-quota.spec.ts |
| AC-4 | E2E | e2e | frontend/e2e/saved-routes-sync.spec.ts |
| AC-1 | PASS | probe | found 1 element(s); clicked; visible |
| AC-3 | N/A | declared | tests/test_saved_store.py covers atomic writes, locks, version LWW, deletes, revision and bearer scoping |
| AC-5 | N/A | declared | no browser surface: the removal is asserted by the gates and by `make swarm-test`/preflight without Postgres |
| AC-6 | N/A | declared | pytest/ruff/mypy + frontend check/lint/unit/e2e + the strict acceptance are the gates |

## Global checks

- desktop: tiles=24 · leaflet=True · duplicateButtons=none · zeroSize=0 · overflow=False · routeRequests=0
- mobile: tiles=24 · leaflet=True · duplicateButtons=none · zeroSize=0 · overflow=False · routeRequests=0
