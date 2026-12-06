# 048 Saved-routes quota e2e stability — Plan

1. Reproduce the three failures on HEAD with the backend freshly started.
2. Add a helper that waits for the saved store to be loaded (open the Saved
   dialog, wait for the seeded route rows, close it) and call it after
   `page.goto`/before Save in each quota test.
3. Keep the existing assertions and quota behavior; no fixed sleeps.
4. Run `saved-routes-quota.spec.ts` twice (`--workers=1`), then the full e2e
   suite, frontend check/lint/unit.
