# 054 Saved-Store Reload Test Must Not Depend on the Clock — Spec

## What / Why

`recallLocalRoute` refreshes `last_accessed_at` (that is the 90-day TTL
behaviour). The reload test compares the recalled route to the saved object
with `toEqual`, so it fails whenever the refresh lands in a later millisecond:

```
FAIL src/lib/savedStore.test.ts > wired round-trip (AC-1) > keeps values
readable after re-reading localStorage (reload)
AssertionError: expected { id: '0102030406080708', …(8) } to deeply equal { … }
```

Observed on 2026-12-07 and again on 2026-12-08; the unit gate went red with no
product change. A flaky unit test blocks every queue run.

## Scope

- `frontend/src/lib/savedStore.test.ts`: in the reload test, compare the
  recalled route with the saved object while allowing the refreshed
  `last_accessed_at` (the file's own `recallLocalRoute` test already does
  `toEqual({ ...saved, last_accessed_at: expect.any(String) })`), and assert the
  refreshed timestamp is not earlier than the saved one. No product change.

## Non-goals

- Changing the TTL/refresh behaviour in `savedStore.ts`.
- Any other test.

## Acceptance Criteria

- [ ] AC-1: The reload test passes deterministically (run it repeatedly) and
  still proves the route is readable after a reload, including its refreshed
  timestamp.
- [ ] AC-2: Lint, unit and e2e gates stay green.
