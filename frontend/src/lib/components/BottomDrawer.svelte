<script lang="ts">
  // Mobile results sheet ("Your kind of walk", spec 041 T4 / AC-3): the fixed
  // 360px bottom sheet holding the mobile walk result. Collapsed on first
  // load; it auto-opens as soon as a route exists and stays toggleable through
  // the 32x4 handle. It owns the sheet chrome — the 20/600 title, the Walking
  // pill, the brand-tint preferences summary and the shared <RouteCard /> —
  // and never renders the desktop-only <ControlsContent />.
  import { createEventDispatcher, onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import RouteCard from './RouteCard.svelte'
  import { stop, walkMode } from '../walkMode'
  import type { ComfortProfileSegment } from '../map/comfortBands'
  import {
    EXTRA_WALKING_TIME_STOPS,
    createPreferenceDraft,
    extraWalkingMinutes,
    type ExtraWalkingMinutes,
    type PreferenceValues,
    type ShadePreference,
  } from '../preferenceDraft'

  // Walking view (051 T1): when navigation is active or the walk has arrived
  // the sheet switches from the 360px results chrome to a content-height
  // walking summary (route summary + Stop walk/Save) so the map keeps the
  // viewport space above the sheet.
  let walking = false
  $: walking = $walkMode.active || $walkMode.arrived
  // 051 T2 (AC-3): walking has its own expanded state so the handle can give
  // the compact sheet breathing room without reopening the planning chrome.
  let walkExpanded = false
  $: if (!walking) walkExpanded = false

  // Structural subset of App.svelte's Route: everything the shared RouteCard
  // renders. App's full Route satisfies it.
  interface SheetRoute {
    name: string
    duration_s: number
    distance_m: number
    applied_preference: string
    preference_source: 'auto' | 'manual'
    weather: { temperature: number } | null
    comfort_profile: ComfortProfileSegment[] | null
    attribution?: string
    explanation: string[]
    fastest_duration_s?: number | null
    fastest_distance_m?: number | null
  }

  export let route: SheetRoute | null = null
  /** Comfort profile segments; empty until a route with profile data exists. */
  export let segments: ComfortProfileSegment[] = []
  /** `Quieter` meta only shows when the walk avoids busy roads. */
  export let avoidTraffic = false
  export let suggestionAttribution = ''
  /** Brand-tint summary of the preferences this walk was planned with. */
  export let preferenceSummary = 'More shade · Quieter streets'
  /** Controlled expansion: App owns it so a map pick can open the builder. */
  export let open = false
  /**
   * Set by App while a map-picked destination is still building its route:
   * auto-open is parked so the builder state (not a stale route) is shown.
   */
  export let suppressAutoOpen = false
  /** Inline error slot of the no-route builder. */
  export let error = ''
  /** 043 T1 (AC-1): false without a database — hide every Saved control. */
  export let savedAvailable = true
  /** Apply builds only with both endpoints; the no-route builder just saves. */
  export let canBuild = true
  /** Map-picked destination shown in the no-route builder. */
  export let destinationLabel = ''
  /** True while App is building the route for the picked destination. */
  export let building = false
  /** The two states share this drawer; preferences is not a second dialog. */
  export let mode: 'preview' | 'preferences' = 'preview'
  export let preference: ShadePreference = 'balanced'
  export let maxExtraMinutes: ExtraWalkingMinutes = 0
  export let weather: { temperature: number; cloudCover: number } | null = null

  const dispatch = createEventDispatcher<{
    edit: null
    close: null
    /** Apply owns the complete draft, so persistence and routing commit once. */
    apply: PreferenceValues
    /** Current text of the destination field inside preferences. */
    destinationinput: string
    start: null
    save: null
    saved: null
    build: null
  }>()

  // A separate draft is essential: clicks only change the controls until Apply.
  // Reopen, X, Escape and the handle all reset it from the committed values.
  let draft = createPreferenceDraft({ preference, avoidTraffic, maxExtraMinutes })
  let previousMode = mode
  $: if (mode !== previousMode) {
    previousMode = mode
    draft = createPreferenceDraft({ preference, avoidTraffic, maxExtraMinutes })
  }

  // Keep a height transition measurable even before the browser has painted
  // the next state; reduced-motion still removes the transition entirely.
  let prefersReducedMotion = false
  $: stateTransition = { duration: prefersReducedMotion ? 0 : 220 }

  onMount(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => (prefersReducedMotion = query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  })

  function closePreferences(): void {
    mode = 'preview'
    open = true
    dispatch('close')
  }

  function updateDestination(event: Event): void {
    // Assign before dispatching so every listener reads the edited endpoint,
    // including listeners that synchronously begin Build/Apply resolution.
    destinationLabel = (event.currentTarget as HTMLInputElement).value
    dispatch('destinationinput', destinationLabel)
  }

  function handleDestinationKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault()
      dispatch('build')
    }
  }

  function applyPreferences(): void {
    // App switches back only after a successful build (or immediately when
    // there is no route). Keeping this mode here preserves failures + error.
    dispatch('apply', createPreferenceDraft(draft))
  }

  function selectShade(value: ShadePreference): void {
    draft = { ...draft, preference: value }
  }

  function toggleQuieter(): void {
    draft = { ...draft, avoidTraffic: !draft.avoidTraffic }
  }

  function setExtraTime(event: Event): void {
    const stopIndex = Number((event.currentTarget as HTMLInputElement).value)
    const minutes = EXTRA_WALKING_TIME_STOPS[stopIndex]
    if (minutes === undefined) return
    draft = { ...draft, maxExtraMinutes: extraWalkingMinutes(minutes) }
  }

  // Auto-open once a walk result exists, unless App parked it for a build;
  // the handle still collapses it.
  $: if (route && !suppressAutoOpen) open = true

  function toggle() {
    if (mode === 'preferences') {
      closePreferences()
      return
    }
    // Auto-open may stay latched off after Build/Apply, but the handle is an
    // explicit request to inspect the preview. Clear the latch here rather
    // than making every later route silently reopen the drawer.
    if (!open && suppressAutoOpen) suppressAutoOpen = false
    open = !open
  }

  function toggleWalkExpanded(): void {
    walkExpanded = !walkExpanded
  }

  function toggleHandle(): void {
    if (walking) {
      toggleWalkExpanded()
      return
    }
    toggle()
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && mode === 'preferences') {
      event.preventDefault()
      event.stopPropagation()
      closePreferences()
    }
  }

  // Material Design glyphs kept inline: the sheet only needs these two.
  // Material 'arrow_upward': the design's Start walk glyph (not the walker).
  const ARROW_PATH = 'M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z'
  const WALK_PATH =
    'M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7z'
  const SAVE_PATH =
    'M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z'
  const CLOSE_PATH =
    'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z'
  const CHECK_PATH = 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z'
  const SUN_PATH =
    'M6.76 4.84l-1.8-1.79-1.41 1.41 1.79 1.79 1.42-1.41zM4 10.5H1v2h3v-2zm9-9.95h-2V3.5h2V.55zm7.45 3.91l-1.41-1.41-1.79 1.79 1.41 1.41 1.79-1.79zm-3.21 13.7l1.79 1.8 1.41-1.41-1.8-1.79-1.4 1.4zM20 10.5v2h3v-2h-3zm-8-5c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6zm-1 16.95h2V19.5h-2v2.95zm-7.45-3.91l1.41 1.41 1.79-1.8-1.41-1.41-1.79 1.8z'
  const PARK_PATH = 'M17 12h2L12 2 5.05 12H7l-3.9 6h6.92v4h4v-4h6.9L17 12z'
  const CLOUD_PATH =
    'M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM19 18H6c-2.21 0-4-1.79-4-4s1.79-4 4-4h.71C7.37 7.69 9.48 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3s-1.34 3-3 3z'
</script>

<svelte:window on:keydown={onKeydown} />

<div
  class="bottom-drawer"
  class:open
  class:walking
  class:walk-expanded={walking && walkExpanded}
  class:preferences={mode === 'preferences'}
  data-open={open}
  data-mode={mode}
  data-walking={walking}
  data-walk-expanded={walking && walkExpanded}
  data-testid="drawer"
  style:height={mode === 'preferences' ? '604px' : walking ? 'auto' : '360px'}
>
  <button
    type="button"
    class="grab-handle"
    data-testid="drawer-handle"
    aria-expanded={walking ? walkExpanded : open}
    aria-controls="bottom-drawer-body"
    aria-label={mode === 'preferences'
      ? 'Close preferences'
      : walking
        ? walkExpanded
          ? 'Collapse walk results'
          : 'Expand walk results'
        : open
          ? 'Collapse walk results'
          : 'Expand walk results'}
    on:click={toggleHandle}
  >
    <span class="handle-bar" aria-hidden="true"></span>
  </button>

  <div
    class="drawer-body"
    id="bottom-drawer-body"
    role="region"
    aria-label={walking
      ? 'Walk in progress'
      : mode === 'preferences'
        ? 'Walk your way'
        : 'Your kind of walk'}
    data-mode={mode}
  >
    {#if mode === 'preferences'}
      <section
        class="drawer-state preferences-state"
        data-testid="prefs-sheet"
        aria-labelledby="prefs-title"
        in:fade={stateTransition}
        out:fade={stateTransition}
      >
        <div class="prefs-head">
          <div class="prefs-titles">
            <h2 class="prefs-title" id="prefs-title">Walk your way</h2>
            <p class="prefs-subtitle">Find the route that feels good.</p>
          </div>
          <button
            type="button"
            class="prefs-close"
            data-testid="prefs-close"
            aria-label="Close preferences"
            on:click={closePreferences}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
              ><path d={CLOSE_PATH} /></svg
            >
          </button>
        </div>

        <div class="prefs-body">
          <label class="prefs-destination">
            <span>Destination</span>
            <input
              type="text"
              placeholder="e.g. Englischer Garten"
              aria-label="Destination"
              value={destinationLabel}
              on:input={updateDestination}
              on:keydown={handleDestinationKeydown}
            />
          </label>
          {#if weather}
            <div class="weather-card" role="status" aria-label="Weather advice">
              <span class="weather-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d={SUN_PATH} /></svg>
              </span>
              <div class="weather-copy">
                <p class="weather-title">
                  {weather.cloudCover >= 70 ? 'Overcast' : 'Sunny'}, {Math.round(
                    weather.temperature,
                  )}°C
                </p>
                <p class="weather-sub">
                  {weather.cloudCover >= 70
                    ? 'A brighter route can feel better.'
                    : 'A shady route can feel cooler.'}
                </p>
              </div>
            </div>
          {/if}

          <div class="shade-heading">
            <p class="shade-title">Sun &amp; shade</p>
            <p class="shade-hint">Your preference</p>
          </div>
          <div class="shade-segment" role="group" aria-label="Sun and shade preference">
            <button
              type="button"
              class="shade-option"
              class:active={draft.preference === 'hot'}
              data-testid="shade-more"
              aria-pressed={draft.preference === 'hot'}
              on:click={() => selectShade('hot')}
            >
              <span class="shade-icon" aria-hidden="true"
                ><svg viewBox="0 0 24 24" fill="currentColor"><path d={PARK_PATH} /></svg></span
              >
              <span class="shade-label">More shade</span>
            </button>
            <button
              type="button"
              class="shade-option"
              class:active={draft.preference === 'balanced'}
              data-testid="shade-balanced"
              aria-pressed={draft.preference === 'balanced'}
              on:click={() => selectShade('balanced')}
            >
              <span class="shade-icon" aria-hidden="true"
                ><svg viewBox="0 0 24 24" fill="currentColor"><path d={CLOUD_PATH} /></svg></span
              >
              <span class="shade-label">Balanced</span>
            </button>
            <button
              type="button"
              class="shade-option"
              class:active={draft.preference === 'cloudy'}
              data-testid="shade-more-sun"
              aria-pressed={draft.preference === 'cloudy'}
              on:click={() => selectShade('cloudy')}
            >
              <span class="shade-icon" aria-hidden="true"
                ><svg viewBox="0 0 24 24" fill="currentColor"><path d={SUN_PATH} /></svg></span
              >
              <span class="shade-label">More sun</span>
            </button>
          </div>
          <p class="shade-helper">Prefer tree cover and shaded streets.</p>

          <button
            type="button"
            class="quieter-row"
            class:active={draft.avoidTraffic}
            data-testid="quieter-toggle"
            role="switch"
            aria-checked={draft.avoidTraffic}
            on:click={toggleQuieter}
          >
            <span class="quieter-copy">
              <span class="quieter-title">Quieter streets</span>
              <span class="quieter-sub">Stay farther from noisy, busy roads.</span>
            </span>
            <span class="quieter-switch" aria-hidden="true"></span>
          </button>

          <div class="extra-time">
            <div class="extra-time-heading">
              <label for="extra-walking-time">Extra walking time</label>
              <output for="extra-walking-time" data-testid="extra-time-value">
                {draft.maxExtraMinutes === 0 ? 'No detour' : `Up to ${draft.maxExtraMinutes} min`}
              </output>
            </div>
            <input
              id="extra-walking-time"
              data-testid="extra-time-slider"
              type="range"
              min="0"
              max="3"
              step="1"
              value={EXTRA_WALKING_TIME_STOPS.indexOf(draft.maxExtraMinutes)}
              aria-valuetext={draft.maxExtraMinutes === 0
                ? 'No detour'
                : `Up to ${draft.maxExtraMinutes} minutes`}
              on:input={setExtraTime}
            />
            <div class="extra-time-stops" aria-hidden="true">
              <span>No detour</span><span>15 min</span>
            </div>
          </div>

          {#if error}
            <p class="preferences-error" role="alert" data-testid="preferences-error">{error}</p>
          {/if}

          <button
            type="button"
            class="prefs-apply"
            data-testid="prefs-apply"
            disabled={building}
            on:click={applyPreferences}
          >
            <span class="prefs-apply-icon" aria-hidden="true"
              ><svg viewBox="0 0 24 24" fill="currentColor"><path d={CHECK_PATH} /></svg></span
            >
            <span class="prefs-apply-label">Apply preferences</span>
          </button>
        </div>
      </section>
    {:else}
      <div class="drawer-state preview-state" class:walking data-testid="walk-sheet">
        {#if !walking}
          <div class="sheet-head">
            <h2 class="sheet-title">Your kind of walk</h2>
            <span class="walk-pill">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d={WALK_PATH} />
              </svg>
              Walking
            </span>
            {#if savedAvailable}
              <button
                type="button"
                class="sheet-saved"
                data-testid="saved-walks-mobile"
                on:click={() => dispatch('saved')}
              >
                Saved
              </button>
            {/if}
          </div>

          <div class="prefs-row">
            <span class="prefs-text">{preferenceSummary}</span>
            <button
              type="button"
              class="prefs-edit"
              data-testid="prefs-edit"
              on:click={() => dispatch('edit')}>Edit</button
            >
          </div>
        {/if}

        <RouteCard {route} profile={segments} {avoidTraffic} {suggestionAttribution} compact />

        {#if route?.fastest_duration_s != null && route.duration_s > route.fastest_duration_s + 1}
          <p class="fastest-route" data-testid="fastest-route">
            <span>Fastest route · {Math.round(route.fastest_duration_s / 60)} min</span>
            {#if route.fastest_distance_m != null}
              <span>{(route.fastest_distance_m / 1000).toFixed(1)} km</span>
            {/if}
          </p>
        {/if}

        {#if route}
          <div class="sheet-cta">
            {#if $walkMode.active || $walkMode.arrived}
              <button
                type="button"
                class="walk-stop"
                data-testid="stop-walk"
                aria-label="Stop walk mode"
                on:click={() => stop()}
              >
                <span>Stop walk</span>
              </button>
            {:else}
              <button
                type="button"
                class="walk-start"
                data-testid="start-walk"
                aria-label="Start walk mode"
                on:click={() => dispatch('start')}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d={ARROW_PATH} />
                </svg>
                <span>Start walk</span>
              </button>
            {/if}
            {#if savedAvailable}
              <button
                type="button"
                class="save-route"
                data-testid="save-route"
                aria-label="Save route"
                on:click={() => dispatch('save')}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d={SAVE_PATH} />
                </svg>
              </button>
            {/if}
          </div>
        {:else}
          <!-- No-route builder (042 T1): a map-picked destination has no walk yet,
           so the sheet shows where you are going, the preferences the walk
           will use and the one action that builds it. -->
          <div class="builder" data-testid="route-builder">
            {#if destinationLabel}
              <p class="builder-destination">{destinationLabel}</p>
            {/if}
            <button
              type="button"
              class="build-route"
              data-testid="build-route"
              disabled={!canBuild || building}
              on:click={() => dispatch('build')}
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d={WALK_PATH} />
              </svg>
              <span>{building ? 'Finding your walk…' : 'Build route'}</span>
            </button>
            {#if error}
              <p class="builder-error" role="alert" data-testid="build-error">{error}</p>
            {/if}
          </div>
        {/if}

        <slot />
      </div>
    {/if}
  </div>
</div>

<style>
  /* Fixed 360px sheet pinned to the bottom of the viewport. The collapsed
     state is a downward translation so only the handle band stays visible
     while the sheet keeps its 360px geometry. */
  .bottom-drawer {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 360px;
    background: var(--cwr-surface, #fff);
    border-radius: 18px 18px 0 0;
    box-shadow: var(--cwr-shadow-card);
    transform: translateY(calc(100% - 24px));
    transition:
      transform 250ms ease,
      height 220ms ease;
  }

  .bottom-drawer.preferences {
    max-height: calc(100dvh - 24px);
    padding-bottom: env(safe-area-inset-bottom);
  }

  /* Keep the normal 604px design height while treating safe-area padding as
     part of it, rather than letting the inset push Apply below the viewport. */
  .bottom-drawer.preferences.open {
    height: min(604px, calc(100dvh - 24px)) !important;
  }

  .bottom-drawer.open {
    transform: translateY(0);
  }

  .grab-handle {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 24px;
    padding: 0;
    background: transparent;
    border: none;
    cursor: pointer;
  }

  .grab-handle:focus-visible {
    outline: 2px solid var(--cwr-brand);
    outline-offset: -2px;
  }

  /* Visible affordance: the 32x4 grab bar. */
  .handle-bar {
    display: block;
    width: 32px;
    height: 4px;
    border-radius: 2px;
    background: var(--cwr-line-strong, #d5dbd7);
  }

  .drawer-body {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    overflow-y: auto;
    padding: 0 16px 4px;
  }

  .bottom-drawer.walking {
    height: auto;
    max-height: 30dvh;
  }

  /* 051 T2 (AC-3): expanded still shows only the compact walk content, but
     the drawer may grow to give the summary/controls breathing room. */
  .bottom-drawer.walking.walk-expanded {
    min-height: 60dvh;
    max-height: 60dvh;
  }

  .bottom-drawer.walking.walk-expanded .drawer-body {
    flex: 1 1 auto;
  }

  .bottom-drawer.walking .drawer-body {
    flex: 0 0 auto;
    overflow-y: auto;
  }

  .bottom-drawer.walking .drawer-state {
    flex: 0 0 auto;
  }

  .bottom-drawer.walking.walk-expanded .drawer-state {
    flex: 1 1 auto;
  }

  .drawer-state {
    box-sizing: border-box;
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    width: 100%;
  }

  .preferences-state {
    overflow-y: auto;
  }

  .prefs-destination {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--cwr-ink, #1b2d24);
    font-size: 12px;
    font-weight: 600;
  }

  .prefs-destination input {
    box-sizing: border-box;
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--cwr-line, #d5dbd7);
    border-radius: 10px;
    background: var(--cwr-surface, #fff);
    color: inherit;
    font: inherit;
    font-size: 14px;
    font-weight: 400;
  }

  .preferences-state .prefs-body {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    gap: 16px;
    margin-top: 18px;
    /* Give the Apply button a tappable gap from the scrollport edge. The
       preferences sheet itself owns the device safe-area inset. */
    padding-bottom: 12px;
  }

  .prefs-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .prefs-titles {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .prefs-title {
    margin: 0;
    color: #1b2d24;
    font-size: 23px;
    font-weight: 600;
    line-height: 1.2;
  }

  .prefs-subtitle {
    margin: 0;
    color: #5c6b62;
    font-size: 13px;
    line-height: 1.35;
  }

  .prefs-close {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: #f1f5ee;
    color: #1b2d24;
    cursor: pointer;
  }

  .prefs-close svg {
    width: 20px;
    height: 20px;
  }

  .weather-card {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    height: 60px;
    padding: 0 14px;
    border-radius: 12px;
    background: var(--cwr-sun-bg);
  }

  .weather-icon {
    display: inline-flex;
    flex: none;
    color: #6e5428;
  }

  .weather-icon svg {
    width: 28px;
    height: 28px;
  }

  .weather-copy {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  .weather-title,
  .weather-sub,
  .shade-title,
  .shade-hint,
  .shade-helper {
    margin: 0;
  }

  .weather-title {
    color: #6e5428;
    font-size: 14px;
    font-weight: 600;
  }

  .weather-sub,
  .shade-helper {
    color: #738078;
    font-size: 12px;
    line-height: 1.3;
  }

  .shade-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .shade-title {
    font-size: 14px;
    font-weight: 600;
  }

  .shade-hint {
    color: #738078;
    font-size: 11px;
  }

  .shade-segment {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    width: 100%;
    height: 64px;
    padding: 4px;
    border-radius: 12px;
    background: #f1f5ee;
  }

  .shade-option {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    height: 56px;
    padding: 0;
    border: none;
    border-radius: 9px;
    background: transparent;
    color: #5c6b62;
    font-family: inherit;
    cursor: pointer;
  }

  .shade-option.active {
    background: #fff;
    color: var(--cwr-brand, #17765c);
    box-shadow: inset 0 0 0 1.5px var(--cwr-brand, #17765c);
  }

  .shade-icon,
  .prefs-apply-icon {
    display: inline-flex;
  }

  .shade-icon svg {
    width: 20px;
    height: 20px;
  }

  .shade-label {
    font-size: 11px;
    font-weight: 600;
  }

  .quieter-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 4px 0;
    border: none;
    background: transparent;
    color: var(--cwr-ink, #1b2d24);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }

  .quieter-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .quieter-title {
    font-size: 14px;
    font-weight: 600;
  }

  .quieter-sub {
    color: #738078;
    font-size: 12px;
  }

  .quieter-switch {
    position: relative;
    flex: none;
    width: 44px;
    height: 26px;
    border-radius: 13px;
    background: #dbe3d6;
  }

  .quieter-switch::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
  }

  .quieter-row.active .quieter-switch {
    background: var(--cwr-brand, #2f7d4f);
  }

  .quieter-row.active .quieter-switch::after {
    transform: translateX(18px);
  }

  .extra-time {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .extra-time-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    color: var(--cwr-ink, #1b2d24);
    font-size: 14px;
    font-weight: 600;
  }

  .extra-time-heading output {
    color: var(--cwr-brand, #17765c);
    font-size: 12px;
  }

  .extra-time input {
    width: 100%;
    margin: 0;
    accent-color: var(--cwr-brand, #17765c);
    cursor: pointer;
  }

  .extra-time-stops {
    display: flex;
    justify-content: space-between;
    color: #738078;
    font-size: 11px;
  }

  .preferences-error {
    margin: 0;
    color: #a53232;
    font-size: 12px;
  }

  .prefs-apply {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    height: 52px;
    margin-top: auto;
    padding: 0 20px;
    border: none;
    border-radius: 999px;
    background: var(--cwr-brand, #17765c);
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }

  .prefs-apply-icon svg {
    width: 20px;
    height: 20px;
  }

  .prefs-apply:disabled {
    cursor: wait;
    opacity: 0.7;
  }

  .prefs-close:focus-visible,
  .shade-option:focus-visible,
  .quieter-row:focus-visible,
  .extra-time input:focus-visible,
  .prefs-apply:focus-visible {
    outline: 2px solid #2f7d4f;
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .bottom-drawer {
      transition: none;
    }

    .quieter-switch,
    .quieter-switch::after {
      transition: none;
    }
  }
  /* The shared RouteCard renders its duration at 25/600 inside the sheet.
     :global() because the card is a child component. */
  :global(.route-card .duration) {
    font-size: 25px;
    font-weight: 600;
  }

  .sheet-saved {
    border: none;
    background: transparent;
    color: var(--cwr-brand, #17765c);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }

  .sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 0 10px;
  }

  .sheet-title {
    margin: 0;
    color: var(--cwr-ink, #12211b);
    font-size: 20px;
    font-weight: 600;
    line-height: 1.25;
  }

  .walk-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--cwr-surface-muted, #eef2ec);
    color: var(--cwr-ink-muted, #4a5568);
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
  }

  .walk-pill svg {
    width: 14px;
    height: 14px;
  }

  .fastest-route {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin: 8px 2px 10px;
    color: #63756a;
    font-size: 12px;
    line-height: 1.3;
  }

  .fastest-route span:first-child {
    font-weight: 600;
  }

  .prefs-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 0 0 12px;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--cwr-brand-tint, #e7f2ec);
  }

  .prefs-text {
    color: var(--cwr-brand, #17765c);
    font-size: 12px;
    font-weight: 500;
  }

  .prefs-edit {
    padding: 0;
    border: none;
    background: none;
    color: var(--cwr-brand, #17765c);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }

  .bottom-drawer.walking .sheet-cta {
    margin-top: 12px;
    padding-top: 0;
  }

  .bottom-drawer.walking .route-card {
    margin-bottom: 0;
  }

  /* No-route builder: pinned to the same bottom slot the route-state CTA
     occupies via `.sheet-cta { margin-top: auto }`. */
  .builder {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: auto;
    padding-top: 12px;
  }

  .builder-destination {
    margin: 0;
    color: var(--cwr-ink, #12211b);
    font-size: 14px;
    font-weight: 600;
  }

  .builder-error {
    margin: 0;
    color: var(--cwr-error, #b3261e);
    font-size: 12px;
    font-weight: 500;
    line-height: 1.4;
  }

  .sheet-cta {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: auto;
    padding-top: 12px;
  }

  .walk-start,
  .walk-stop {
    display: inline-flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 0;
    height: 48px;
    padding: 0 20px;
    border: none;
    border-radius: 999px;
    background: var(--cwr-brand, #17765c);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
  }

  .walk-start svg,
  .walk-stop svg {
    width: 20px;
    height: 20px;
  }

  .build-route {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    height: 52px;
    border: none;
    border-radius: 999px;
    background: var(--cwr-brand, #17765c);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
  }

  .build-route svg {
    width: 20px;
    height: 20px;
  }

  .build-route:disabled {
    opacity: 0.45;
    background: var(--cwr-muted, #63756a);
    cursor: not-allowed;
  }

  .save-route {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 1px solid var(--cwr-line-strong, #d5dbd7);
    border-radius: 24px;
    background: #fff;
    color: var(--cwr-brand, #17765c);
    cursor: pointer;
  }

  .save-route svg {
    width: 20px;
    height: 20px;
  }
</style>
