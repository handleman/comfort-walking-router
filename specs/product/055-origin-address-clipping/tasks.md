# 055 Origin Address Must Not Clip — Tasks

- [ ] T1 (AC-1, AC-2, AC-3): Shorten the automatic origin label to the street +
  house number and stop the input cutting mid-glyph (ellipsis, row width,
  smaller origin font). Files: `frontend/src/App.svelte`,
  `frontend/src/lib/components/TopSearchCard.svelte`,
  `frontend/e2e/search.spec.ts`.
  **Live evidence 2026-12-08:** the input read `Вуліца Дзекабрыстаў 18, |` —
  the Mapbox suffix `Minsk 220069, Belarus` is clipped with no ellipsis.
  Keep the exact coordinates; keep a typed/selected origin's full label.
  Assert in e2e at 390 px: the automatic origin value has no `Minsk`/`Belarus`
  suffix, the input ends with an ellipsis when it overflows (or fits), and
  focus reveals the full value. Do not delete or weaken any test.
