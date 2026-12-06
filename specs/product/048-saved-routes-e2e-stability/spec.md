# 048 Saved-routes quota e2e stability — Spec

## What / Why

The three `saved-routes-quota.spec.ts` tests fail on the current HEAD even
without the 047 T2 delta. They seed 300 routes and immediately plan + save, but
`App.loadSaved()` has not finished populating `savedRoutes` when the save runs.
The 301st-save eviction/refusal and the TTL recall then see an empty or partial
store, so the toast/dialog assertions fail. This is a test race, not a product
behavior change: the quota logic and UI are correct.

## Scope

- `frontend/e2e/saved-routes-quota.spec.ts`: wait for the app's saved store to
  be loaded before the save/recall action in each test. Prefer a deterministic
  app-visible signal (e.g. open and close the Saved dialog until the seeded
  routes are listed) over a fixed sleep.
- Keep the quota/TTL behavior, UI and assertions unchanged.
- Keep the fix local to the quota spec; do not weaken or skip any test.

## Non-goals

- Changing `savedStore`/`savedRoutes` quota or TTL semantics.
- Changing the saved-routes UI.
- Touching 047 T2's uncommitted delta.

## Acceptance Criteria

- [ ] AC-1: The three quota tests pass reliably (at least twice, including
  `--workers=1`) with the seeded store fully loaded before the save/recall.
- [ ] AC-2: The full e2e suite is green, with the quota assertions unchanged.
- [ ] AC-3: Frontend check/lint/unit stay green; no production code changes.
