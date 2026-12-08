# 054 Saved-Store Reload Test Must Not Depend on the Clock — Tasks

- [ ] T1 (AC-1, AC-2): Make the saved-store reload test deterministic without
  weakening it: the copy still must equal the saved route, and the refreshed
  `last_accessed_at` must be at least the saved one. Files:
  `frontend/src/lib/savedStore.test.ts`.
  **Evidence 2026-12-07/08:** the test failed twice with a deep-equal
  mismatch on a refreshed timestamp; `npm --prefix frontend test -- --run`
  reports `1 failed | 167 passed` while every other suite passes. Run
  `npm --prefix frontend test -- --run` twice to prove determinism.
