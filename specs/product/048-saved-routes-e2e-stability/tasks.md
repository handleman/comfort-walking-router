# 048 Saved-routes quota e2e stability — Tasks

- [ ] T1 (AC-1, AC-2): In `frontend/e2e/saved-routes-quota.spec.ts`, wait for
  `App.loadSaved()` to populate the seeded routes before saving/recalling
  (use the Saved dialog as the deterministic signal; no fixed sleeps), keep
  every assertion, and make the three tests pass twice including
  `--workers=1`.
- [ ] T2 (AC-3): Run `npm --prefix frontend run test:e2e`, check, lint and the
  unit suite; confirm no production code changed.
