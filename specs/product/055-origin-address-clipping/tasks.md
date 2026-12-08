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

**Resume note 2026-12-08:** the product change is right; the new test is
self-contradictory. It waits for `fitsRow: true` **and** an ellipsis, but an
ellipsis exists precisely because the text does not fit
(`scrollWidth > clientWidth`). Replace that predicate with a read that asserts
the styling and the shortened value, not that it fits:
```ts
const info = await origin.evaluate((el) => {
  const input = el as HTMLInputElement
  const style = getComputedStyle(input)
  return {
    textOverflow: style.textOverflow,
    whiteSpace: style.whiteSpace,
    value: input.value,
    overflowed: input.scrollWidth > input.clientWidth,
  }
})
expect(info.textOverflow).toBe('ellipsis')
expect(info.whiteSpace).toBe('nowrap')
expect(info.value).not.toContain('Minsk')
expect(info.value).not.toContain('Belarus')
expect(info.value.length).toBeGreaterThan(0)
```
Keep the focus assertion that reveals the full value. Do not delete or weaken
any test; the total `expect(` count must not drop.
