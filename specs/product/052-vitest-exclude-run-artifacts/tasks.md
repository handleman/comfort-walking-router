# 052 Vitest Must Ignore Run Artifacts — Tasks

- [x] T1 (AC-1, AC-2): Add `harness/**` to `test.exclude` in
  `frontend/vite.config.ts` so vitest never collects `*.test.ts` files under
  `harness/runs/<id>/reverted/`, and prove the suite still collects every
  `frontend/src/**` test. Files: `frontend/vite.config.ts`.
  **Evidence 2026-12-07:** a reverted copy of a test file left under
  the harness run directory made `npm --prefix frontend test -- --run` report
  `1 failed | 19 passed` suite files while all 168 real tests passed. Run
  `npm --prefix frontend test -- --run` (the unit oracle) and
  `npm --prefix frontend run test:e2e` after the change.

**Green 2026-12-07:** merged (`23342ac`): `harness/**` is in the vitest
`test.exclude`. Proof: a copy of `savedStore.test.ts` placed under
`harness/runs/probe/reverted/` is not collected — `npm --prefix frontend test
-- --run` still reports **20 files / 168 tests passed**; full e2e **51/51**.
