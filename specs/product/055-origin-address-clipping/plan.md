# 055 Origin Address Must Not Clip — Plan

1. `App.svelte`: when writing the automatic label, keep
   `label.split(',').slice(0, 2).join(',').trim()` (fall back to the full value
   when the split yields one part). The full value is still available on focus
   if the shortened one overflows only by a little.
2. `TopSearchCard.svelte`: give the origin input the row width
   (`min-width: 0; flex: 1`), set `text-overflow: ellipsis` on the input, and
   reduce the origin font slightly so `Улица + number` fits at 390 px; keep the
   marker button icon-only and its `aria-label`.
3. `search.spec.ts`: at 390 px, assert the origin value equals the first two
   comma parts of the mocked label and the input's scrollWidth/offsetWidth does
   not exceed the row (or the computed `text-overflow` is `ellipsis`); focus →
   the full value is visible/selectable.
4. `make e2e` + `make swarm-test`, then the live phone check.
