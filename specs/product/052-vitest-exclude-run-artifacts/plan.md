# 052 Vitest Must Ignore Run Artifacts — Plan

1. In `frontend/vite.config.ts`, extend the `test.exclude` array with
   `'harness/**'` alongside `'e2e/**'`.
2. Prove it: with any `harness/runs/<id>/reverted/*.test.ts` present,
   `npm --prefix frontend test -- --run` still collects 20 files / 168 tests
   and passes.
3. Run lint and e2e.
