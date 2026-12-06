# 051 Compact Walk-Mode Drawer — Plan

1. In `BottomDrawer.svelte`, derive `walking = $walkMode.active || $walkMode.arrived`
   and, when walking, render a compact sheet body:
   handle, the existing route summary card (`.summary`), Stop walk and Save.
   Do not render the title row, tabs or the preference chip in this state.
2. Height: replace the fixed `height: 360px` for the walking state with
   content-driven sizing (`height: auto` / `max-height: 30vh` / intrinsic
   section) plus the safe-area inset; remove any flex spacer that produces the
   blank gap. Keep the planning sheet exactly as it is.
3. Expansion: add a `walkExpanded` state (default false). The handle button
   toggles it; expanded shows the same content with breathing room (e.g.
   `max-height: 60vh`, scrollable), collapsed returns to content height.
   Announce the state with `aria-expanded` and keep a clear label.
4. Keep the existing `open`/mode plumbing and the auto-open-on-result logic;
   only the walking presentation changes.
5. Tests: `frontend/e2e/walk-mode.spec.ts` at 390x844 — start a walk, assert
   the tabs/header/pref chip are absent, the Stop walk/Save are visible, the
   sheet's bounding height ≤ 30% of 844, and the handle toggles `aria-expanded`.
   Assert the desktop viewport still shows the planning layout.
6. Run `make e2e` and `make swarm-test`, then the live iPhone walk.
