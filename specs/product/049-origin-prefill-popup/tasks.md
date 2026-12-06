# 049 Origin Prefill and Suggestion Popup — Tasks

- [ ] T1 (AC-1, AC-3): Make `SearchInput` open only on focus/typing, not on a
  programmatic prefill; keep blur/Escape/closeToken and selection. Cover in
  `frontend/e2e/search.spec.ts`.
- [ ] T2 (AC-2, AC-3): Request a fresh high-accuracy fix (`maximumAge: 0`) for
  the initial locate and watch; keep the auto-origin refresh/manual lock.
  Cover in `frontend/e2e/geolocation.spec.ts`.
  **Live repro 2026-12-06 22:47:** the route builds, but the origin stays at
  `Вуліца Дзекабрыстаў 20` (the first fix) while the walker is at
  Дзяржынскага 19; a later/better fix never replaces it. Fix both: add
  `maximumAge: 0` (and high accuracy) to the **initial** locate as well as the
  watch, and prove the programmatic prefill does not flip `originAutomatic`
  false via the bound `start` reactive. Test with two distinct reverse labels;
  assert the input changes on the second fix and that a manual origin still
  locks.
- [ ] T3 (AC-4): Run the full gates and a live iPhone re-test; record the
  screenshots and the exact origin/route; run `make e2e` and `make swarm-test` first.
