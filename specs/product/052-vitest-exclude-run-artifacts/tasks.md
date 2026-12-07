# 052 Vitest Must Ignore Run Artifacts — Tasks

- [ ] T1 (AC-1, AC-2): Add `harness/**` to `test.exclude` in
  `frontend/vite.config.ts` so vitest never collects `*.test.ts` files under
  `harness/runs/<id>/reverted/`, and prove the suite still collects every
  `frontend/src/**` test. Files: `frontend/vite.config.ts`.
  **Evidence 2026-12-07:** `harness/runs/20261206-170939-30738-5c15/reverted/frontend/src/lib/savedStore.test.ts`
  made `npm --prefix frontend test -- --run` report `1 failed | 19 passed`
  suite files while all 168 tests passed. Run
  `npm --prefix frontend test -- --run` (the unit oracle) and
  `npm --prefix frontend run test:e2e` after the change.
