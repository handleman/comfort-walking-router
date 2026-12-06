<script lang="ts">
  /**
   * Search combobox (spec 014-walk-guidance-ux, task T7, AC-4):
   * role="combobox" text input bound to `query` with a role="listbox"
   * popup of role="option" items fed by the debounced fetchSuggestions
   * client. Arrow keys move the active option, Enter selects, Esc closes,
   * and mouse/touch clicks select directly. The chosen suggestion is
   * exposed via the bindable `selected` prop.
   */
  import { createEventDispatcher } from 'svelte'
  import { AUTOMATIC_ORIGIN_LABEL, createSuggestionFetcher } from '../search/suggestions'
  import type { Suggestion } from '../search/suggestions'

  const dispatch = createEventDispatcher<{ edit: void }>()

  /** Base URL for the geocode/suggest endpoint. */
  export let baseUrl = ''

  /** Non-query label supplied by the host for an automatic origin. */
  export let autoLabel = ''

  /** Placeholder text for the combobox input. */
  export let placeholder = 'Search destination'

  /** Whether the input is required for native form validation. */
  export let required = false

  /** Stable test id rendered as `data-testid` on the component root. */
  export let testId = ''

  /** Currently selected suggestion; bind to read the user's choice. */
  export let selected: Suggestion | null = null

  /** Current query text; bindable so the host form stays in sync. */
  export let query = ''

  /** Increment to close the popup from the host (a map pick / build). */
  export let closeToken = 0

  /** Geocoding scope from the user's location (044). */
  export let country = ''
  export let bbox: [number, number, number, number] | null = null
  let suggestions: Suggestion[] = []
  let open = false
  let focused = false
  let activeIndex = -1
  let suppressSearch = false
  let listEl: HTMLUListElement | null = null

  let fetchSuggestions: (q: string) => Promise<Suggestion[]> = createSuggestionFetcher(baseUrl, {
    country,
    bbox,
  })
  $: fetchSuggestions = createSuggestionFetcher(baseUrl, { country, bbox })
  let lastCloseToken = closeToken
  $: if (closeToken !== lastCloseToken) {
    lastCloseToken = closeToken
    open = false
    activeIndex = -1
  }

  $: if (focused && suggestions.length > 0) open = true

  $: void runSearch(query)

  async function runSearch(q: string): Promise<void> {
    if (suppressSearch) {
      suppressSearch = false
      return
    }
    // The automatic-origin label is not a real query; the fetcher also skips
    // it, but guard here too so the sentinel never opens or dispatches.
    if (
      q.trim() === AUTOMATIC_ORIGIN_LABEL ||
      (autoLabel.trim() !== '' && q.trim() === autoLabel.trim())
    ) {
      suggestions = []
      open = false
      activeIndex = -1
      return
    }
    const results = await fetchSuggestions(q)
    suggestions = results
    activeIndex = -1
    open = focused && results.length > 0
  }

  function select(suggestion: Suggestion): void {
    if (query !== suggestion.label) suppressSearch = true
    selected = suggestion
    query = suggestion.label
    open = false
    activeIndex = -1
  }

  function move(delta: number): void {
    if (suggestions.length === 0) return
    activeIndex = (activeIndex + delta + suggestions.length) % suggestions.length
    scrollActiveIntoView()
  }

  function scrollActiveIntoView(): void {
    if (!listEl || activeIndex < 0) return
    const el = listEl.children[activeIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest' })
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      move(-1)
    } else if (event.key === 'Enter') {
      if (activeIndex >= 0 && activeIndex < suggestions.length) {
        event.preventDefault()
        select(suggestions[activeIndex])
      }
    } else if (event.key === 'Escape') {
      open = false
      activeIndex = -1
    }
  }

  function onFocus(event: FocusEvent): void {
    const input = event.currentTarget
    focused = true
    if (suggestions.length > 0 && query.trim() !== AUTOMATIC_ORIGIN_LABEL) open = true
    if (!(input instanceof HTMLInputElement)) return
    // Let the focus-triggering edit finish before selecting. In particular,
    // filling an input focuses it and replaces its value in the same action.
    // The automatic-origin sentinel is a placeholder label: select it on
    // focus so typing replaces the whole label in one keystroke.
    queueMicrotask(() => {
      if (document.activeElement === input) input.select()
    })
  }

  function onBlur(): void {
    focused = false
    open = false
    activeIndex = -1
  }

  /** Notify the host that the text was edited directly by the user. */
  function onInput(): void {
    dispatch('edit')
  }
</script>

<div class="search-combobox" data-testid={testId || undefined}>
  <input
    type="text"
    role="combobox"
    aria-autocomplete="list"
    aria-controls="search-suggestions"
    aria-expanded={open}
    aria-activedescendant={activeIndex >= 0 ? `search-option-${activeIndex}` : undefined}
    {placeholder}
    {required}
    bind:value={query}
    on:keydown={onKeydown}
    on:focus={onFocus}
    on:blur={onBlur}
    on:input={onInput}
  />
  {#if open}
    <!-- Prevent option presses from blurring the input before their click selects. -->
    <ul class="suggestions" id="search-suggestions" role="listbox" bind:this={listEl}>
      {#each suggestions as suggestion, i (suggestion.value + suggestion.label)}
        <li
          id={`search-option-${i}`}
          class="suggestion"
          class:active={i === activeIndex}
          role="option"
          aria-selected={i === activeIndex}
          on:mousedown|preventDefault={() => {}}
          on:touchstart|preventDefault={() => {}}
          on:click={() => select(suggestion)}
          on:touchend={() => select(suggestion)}
          on:keydown={() => {}}
        >
          {suggestion.label}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search-combobox {
    position: relative;
  }
  .suggestions {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    margin: 0;
    padding: 0;
    list-style: none;
    background: #fff;
    border: 1px solid #ccc;
    max-height: 16rem;
    overflow-y: auto;
    z-index: 10;
  }
  .suggestion {
    padding: 0.4rem 0.6rem;
    cursor: pointer;
  }
  .suggestion.active {
    background: #eef;
  }
</style>
