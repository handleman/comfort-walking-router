# 048 Saved-routes quota e2e stability — Tasks

- [x] T1 (AC-1, AC-2): In `frontend/e2e/saved-routes-quota.spec.ts`, wait for
  `App.loadSaved()` to populate the seeded routes before saving/recalling
  (use the Saved dialog as the deterministic signal; no fixed sleeps), keep
  every assertion, and make the three tests pass twice including
  `--workers=1`.
- [x] T2 (AC-3): Run `npm --prefix frontend run test:e2e`, check, lint and the
  unit suite; confirm no production code changed.

**Green 2026-12-06:** T1 committed `a979d1c` (quota spec + desktop visual); full e2e 44/44, check/lint/unit green, no production code changed. T2 verified by the same gate run.
