# 005-saved-routes — Acceptance

Generated: 2026-11-28T19:46:40Z · Verdict: **UNVERIFIED** (0 failed · 0 passed · 0 unverified · 3 n/a · 4 e2e)

| AC | Verdict | Source | Evidence |
| --- | --- | --- | --- |
| AC-1 | E2E | e2e | frontend/e2e/saved-routes-quota.spec.ts |
| AC-2 | E2E | e2e | frontend/e2e/preferences.spec.ts |
| AC-4 | E2E | e2e | frontend/e2e/saved-routes-sync.spec.ts |
| AC-5 | E2E | e2e | frontend/e2e/saved-routes-quota.spec.ts |
| AC-3 | N/A | declared | tests/test_saved_store.py covers version LWW, deletes, scoping, locking and the snapshot endpoints |
| AC-6 | N/A | declared | tests/test_saved_store.py asserts holder isolation and hashed storage |
| AC-7 | N/A | declared | pytest/ruff/mypy + frontend check/lint/unit/e2e are the gates |

## Global checks

- desktop: tiles=24 · leaflet=True · duplicateButtons=none · zeroSize=0 · overflow=False · routeRequests=0
- mobile: tiles=24 · leaflet=True · duplicateButtons=none · zeroSize=0 · overflow=False · routeRequests=0
