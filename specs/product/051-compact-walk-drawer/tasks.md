# 051 Compact Walk-Mode Drawer — Tasks

- [x] T1 (AC-1, AC-2): In `frontend/src/lib/components/BottomDrawer.svelte` and
  `frontend/src/App.svelte`, render the walking sheet as content-height (no
  360px fixed height, no empty spacer) and hide the "Your kind of walk"
  header, Walking/Saved tabs and the preference chip/Edit while
  `$walkMode.active || $walkMode.arrived`; restore them when the walk ends.
  Keep the route summary, Stop walk and Save. Files:
  `frontend/src/lib/components/BottomDrawer.svelte`,
  `frontend/src/App.svelte`, `frontend/e2e/walk-mode.spec.ts`.
  **Live evidence 2026-12-07:** the walking sheet (iPhone, 390x844) occupies
  roughly half the screen with a large blank gap between the route card and
  Stop walk. The map must get that space; target ≤30% of the viewport.
  Assert in e2e: header/tabs/pref chip absent, Stop walk/Save visible, the
  sheet's bounding height ≤ 30% of 844, and the map element still visible.
- [ ] T2 (AC-3): Add the walk-sheet expand/collapse toggle on the handle in
  `frontend/src/lib/components/BottomDrawer.svelte`; expand shows the same
  content (never the planning tabs), collapse returns to content height, and
  `aria-expanded` tracks it. Files:
  `frontend/src/lib/components/BottomDrawer.svelte`,
  `frontend/e2e/walk-mode.spec.ts`.
- [ ] T3 (AC-4): Confirm the desktop (1280x900) planning layout is unchanged
  and run `make e2e` and `make swarm-test`; record the results and the live
  iPhone walk. Files: `frontend/e2e/walk-mode.spec.ts`.

**Green 2026-12-07:** T1 merged (`7d42c77`): walking mode hides the
"Your kind of walk" header, the Walking/Saved tabs and the preference chip,
sets the sheet to `height: auto` with `max-height: 30dvh`, and removes the
flex filler. E2e asserts the chrome is hidden, Stop walk/Save visible, the
sheet bounding height <= 30% of 844, and the map still visible. T2
(expand/collapse handle) remains.
