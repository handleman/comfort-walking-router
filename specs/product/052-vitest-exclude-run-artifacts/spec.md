# 052 Vitest Must Ignore Run Artifacts — Spec

## What / Why

On 2026-12-07 the unit gate went red with no product change: the harness keeps
reverted out-of-scope writes under `harness/runs/<run-id>/reverted/`, and one
of those copies is `frontend/src/lib/savedStore.test.ts`. Vitest's include
pattern `**/*.test.ts` collected that copy, failed to resolve its sibling
import, and reported a failed suite while all 19 real tests passed. Ten such
artifact directories had accumulated; any run that reverts a test file can
turn the gate red again.

The test config excludes only `e2e/**`. It must also exclude the harness run
directory (artifacts and evidence are not source).

## Scope

- `frontend/vite.config.ts`: add `harness/**` to `test.exclude` (keep the
  existing `e2e/**` and the defaults).
- No product, test or behaviour changes.

## Non-goals

- Changing where the harness stores reverted artifacts.
- Deleting run evidence.

## Acceptance Criteria

- [ ] AC-1: A `*.test.ts` placed under `harness/runs/**` is not collected by
  vitest, while every test under `frontend/src/**` still is (20 files, 168
  tests).
- [ ] AC-2: Lint, unit and e2e gates stay green.
