# 054 Saved-Store Reload Test Must Not Depend on the Clock — Plan

1. In the `keeps values readable after re-reading localStorage (reload)` test,
   replace `expect(recallLocalRoute(saved.id)).toEqual(saved)` with
   `expect(recallLocalRoute(saved.id)).toEqual({ ...saved, last_accessed_at:
   expect.any(String) })` and add
   `expect(Date.parse(recalled?.last_accessed_at ?? '')).toBeGreaterThanOrEqual(Date.parse(saved.last_accessed_at))`.
2. Run the file repeatedly (e.g. `npm --prefix frontend test -- --run
   src/lib/savedStore.test.ts` twice) and the full gates.
