# 047 Live Location, Build and Drawer Layout — Spec

Status: approved from the 2026-12-06 live session (iPhone 13, Firefox).

## What / Why

The live session exposed these defects (the fixture suite missed all of them):

0. **A live route with `weather: null` freezes the whole UI (P0, fixed).** The
   API declares `weather: dict | None`, and the Minsk route really returns
   `null`. The frontend read `route?.weather.cloudCover`, which throws a
   `TypeError`; the exception aborts Svelte's flush, so Edit, Apply, Build and
   the drawer handle silently do nothing after any route. T0 fixed this and
   added `frontend/e2e/weather-missing.spec.ts`.
1. **The origin label freezes on the first fix.** `onLocationFound` only
   reverse-geocodes inside `if (!didCenterOnUser)`. Later, better fixes move
   the marker but never the input, so the walker sees an old or adjacent
   address even though the coordinates are current. The input should default
   to the current location’s address and keep following it while the origin is
   automatic.
2. **A typed destination leaves Build route dead.** If the walker types a
   destination but does not choose a suggestion, `endCoords` is null; the Build
   button is disabled but still looks active, and `handleBuildRoute` returns
   silently when coordinates are missing. The map-pick → Build path works, so
   the failure is the unselected text state, not the button handler. Apply has
   the same silent branch.
3. **The preferences drawer collides with the search card.** On a real iPhone
   the visual viewport is shorter than 844 px; the 604 px preferences sheet
   starts under the taller 044 “Searching in …” card, hiding the “Walk your
   way” header and pushing the subtitle outside the sheet. Suggestions can
   also overlay the header.
4. **Focusing a location input appends to the old address.** Tapping a filled
   origin/destination puts the caret at the tap point, so typing produces a
   mixed string instead of a new address.

The blue origin dot stays the **Pick start on map** trigger (operator decision,
2026-12-06). The fix is the automatic origin, not a second locate button.

## Scope

- Origin: the blue marker remains **Pick start on map**. The origin is
  automatic by default: the current fix sets the coordinates immediately and
  the reverse-geocoded label refreshes on meaningful movement (about 25 m or
  15 s) and on first load. A typed suggestion, map pick or swap locks the
  origin and is never overwritten. The retry banner can re-arm the automatic
  origin.
- Build: if the destination text has no selected/map-picked coordinates, Build
  resolves the typed text (top geocode result) or shows a clear inline error;
  never a silent return. The button’s disabled state must be visually obvious.
- Apply: Apply commits the staged draft and re-plans the current endpoint pair.
  With typed-but-unselected text it resolves the same way as Build; it never
  closes the sheet and leaves the old route without explaining why.
- Weather: a route whose `weather` is `null` renders without a temperature chip
  or weather card and keeps the sheet interactive; no `TypeError` may escape a
  Svelte update.
- Build must start the full-screen 042 overlay immediately and issue exactly
  one `/route` request; selecting a suggestion must not duplicate the request.
- Layout: while the preferences state is open, the search card must not cover
  the drawer header. Hide or compact the card, close the suggestion dropdown,
  and respect the mobile safe-area/bottom browser bar so Apply/Build remain
  tappable. The preview and desktop layouts stay unchanged.
- Focus: focusing either location input selects its whole value so the next
  keystroke replaces the old address.
- Tests: extend the mobile e2e with the automatic origin refresh, a manual
  origin lock, a typed-destination Build, an Apply build, the focus-select
  behaviour, the null-weather regression and a 390×844 prefs-overlap
  screenshot/visual check.

## Non-goals

- Guaranteeing the reverse geocoder’s street number is the exact doorway; the
  routing coordinates are the GPS fix.
- Finding the “right” same-named street: Mapbox ranking decides; the suggestion
  labels show the city/district.
- Reworking the map-pick builder or the 046 extra-time/alternative logic.
- A new provider or geocoder.

## Acceptance Criteria

- [ ] AC-1: **Automatic origin.** With location allowed and no manual origin,
  the origin input defaults to the current location’s reverse-geocoded address
  and refreshes as the fix improves; routing always uses the exact fix
  coordinates. A typed/selected/map-picked origin (and a swap) locks the
  origin, and later fixes never overwrite it. The blue marker still arms
  **Pick start on map**; the retry banner can re-arm the automatic origin.
- [ ] AC-2: **Build and Apply are never silent no-ops.** With destination text
  but no selected suggestion, Build resolves the text (or shows
  “Choose a destination from the list”); with a map-picked destination it
  builds. Apply re-plans the current pair (resolving typed text the same way)
  and returns to the preview; it never silently keeps the old route. The
  button’s enabled/disabled state is visually clear, the overlay appears on
  tap, and exactly one `/route` request fires.
- [ ] AC-3: **Preferences layout.** At 390×844 the preferences state shows its
  “Walk your way” header without the search card or a suggestion dropdown
  covering it; Apply is above the browser bottom bar and tappable. The preview
  and desktop layouts are unchanged.
- [ ] AC-4: **Tests and visual.** Mobile e2e covers the automatic origin, the
  manual lock, typed destination + Build, Apply, focus-select, map-pick +
  Build, the prefs header and the Apply tap; a 90% visual region includes the
  prefs header. Desktop gates stay green.
- [ ] AC-5: **Verification.** pytest/ruff/mypy, frontend check/lint/unit,
  `make e2e`, strict acceptance and a live mobile re-test pass.
- [ ] AC-6: **No-weather route stays interactive.** A `/route` response with
  `weather: null` renders the route, shows no fabricated temperature, raises no
  page error, and leaves the drawer handle, Edit and Apply working.
- [ ] AC-7: **Focus replaces the address.** Focusing a filled origin or
  destination input selects its whole value, so typing starts a new address
  instead of appending to the old one.
