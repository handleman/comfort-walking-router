# 051 Compact Walk-Mode Drawer — Spec

## What / Why

Live iPhone session (2026-12-07, walking): with the walk started, the mobile
bottom sheet still renders the full results layout — handle, "Your kind of
walk" header, Walking/Saved tabs, the preference chip with Edit, the route
card, a large empty gap, then Stop walk/Save. The sheet reserves roughly half
the screen and the empty gap is pure waste; the walker needs the map.

In walking mode the sheet should shrink to its content — the route summary and
the walk controls — leaving most of the phone screen to the map. The
header/tabs/preference chip belong to planning, not walking.

## Scope

- `frontend/src/lib/components/BottomDrawer.svelte`: in walk mode
  (`$walkMode.active || $walkMode.arrived`) render the compact sheet — drag
  handle, route summary (duration, distance, profile/quiet meta), Stop walk
  and Save — with no fixed 360px height, no empty filler and no tabs/pref chip.
  Honour the iOS safe area.
- Tapping the handle (or the summary) expands the sheet on demand; tapping
  again collapses it. The expanded state shows the same content, never the
  planning tabs.
- `frontend/src/App.svelte` only if the walk sheet's open/height state must be
  driven from the page; desktop keeps its current layout.
- `frontend/e2e/walk-mode.spec.ts` (+ the visual capture spec if it covers the
  drawer) for the mobile walking layout.
- Live iPhone check.

## Non-goals

- Redesigning the planning (non-walking) sheet, the preferences sheet or the
  desktop layout.
- Changing route scoring, walk guidance or arrival behavior.
- Localization.

## Acceptance Criteria

- [ ] AC-1: On a mobile viewport during a walk, the sheet's height fits its
  content (route summary + Stop walk/Save) and is at most ~30% of the viewport
  height; there is no empty filler between the summary and the controls, and
  the map remains visible above the sheet.
- [ ] AC-2: The "Your kind of walk" header, Walking/Saved tabs and the
  preference chip/Edit are not rendered while walking; they return when the
  walk ends.
- [ ] AC-3: Tapping the handle expands the sheet (the same content, not tabs);
  tapping it again collapses it to the content height.
- [ ] AC-4: The desktop layout is unchanged, and the e2e suite plus the full
  gates stay green.
- [ ] AC-5: A live iPhone walk shows the compact sheet with the map occupying
  the rest of the screen.
