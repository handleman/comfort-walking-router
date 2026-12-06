# 049 Origin Prefill and Suggestion Popup — Tasks

- [ ] T1 (AC-1, AC-3): Make `SearchInput` open only on focus/typing, not on a
  programmatic prefill; keep blur/Escape/closeToken and selection. Files:
  `frontend/src/lib/components/SearchInput.svelte`,
  `frontend/e2e/search.spec.ts`.
  **Resume note (2026-12-06):** the first attempt landed only
  `frontend/e2e/search.spec.ts`; `SearchInput.svelte` is unchanged, so the
  prefill/focus test fails at focus (`aria-expanded` stays false, no listbox).
  Implement the product code: add a `focused` state; `runSearch` opens only
  when `focused` (and results exist); focus sets it and opens if suggestions
  exist; blur closes; keep Escape/closeToken/selection and the 047 select-all.
  The prefill must stay closed, and a **subsequent focus must open**. Do not
  change, delete or weaken the test assertions.
- [ ] T2 (AC-2, AC-3): Request a fresh high-accuracy fix (`maximumAge: 0`) for
  the initial locate and watch; keep the auto-origin refresh/manual lock. Files:
  `frontend/src/App.svelte`, `frontend/e2e/geolocation.spec.ts`.
  **Live repro 2026-12-06 22:47:** the route builds, but the origin stays at
  `Вуліца Дзекабрыстаў 20` (the first fix) while the walker is at
  Дзяржынскага 19; a later/better fix never replaces it. Fix both: add
  `maximumAge: 0` (and high accuracy) to the **initial** locate as well as the
  watch, and prove the programmatic prefill does not flip `originAutomatic`
  false via the bound `start` reactive. Test with two distinct reverse labels;
  assert the input changes on the second fix and that a manual origin still
  locks.
  **23:45 update (confirmed by the user):** the marker has **always** been on
  the correct spot (Дзяржынскага 19); the input still says
  `Вуліца Дзекабрыстаў 18`. GPS is fine. Keep `automaticOriginLabel` when the
  manual lock fires and, on every fix whose `start` still equals that automatic
  label, update **both** the label and `startCoords` even if `originAutomatic`
  was flipped false by the programmatic bind. A manually typed/selected origin
  (start differs) stays locked. Do not chase a GPS/cached-fix theory; assert
  the marker and `/route` `start_coords` use the same latest fix.
- [ ] T3 (AC-4): Run the full gates and a live iPhone re-test; record the
  screenshots and the exact origin/route; run `make e2e` and `make swarm-test` first.
