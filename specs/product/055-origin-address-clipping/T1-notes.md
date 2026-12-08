# 055 T1 notes — the exact test assertion

The product change is correct. The new test must **not** require the text to
fit: an ellipsis exists because the text overflows. Replace the failing
predicate block (the one that resolves `fitsRow` and then expects
`fitsRow: true`) with this read:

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

Keep the focus assertion that reveals the full value. Do not delete, skip or
rename any test; the total `expect(` count must not drop. `overflowed` may be
true or false — do not assert it is false.
