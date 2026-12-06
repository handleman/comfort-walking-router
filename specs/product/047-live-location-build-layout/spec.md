# 047 Live Location, Build and Drawer Layout — Spec

Status: approved from the 2026-12-06 live session (iPhone 13, Firefox).

## What / Why

The first real mobile session exposed four defects that the fixture suite did
not:

0. **A live route with `weather: null` freezes the whole UI (P0).** The API
   declares `weather: dict | None`, and the Minsk route really returns `null`.
   The frontend declared `weather: Weather` and read
   `route?.weather.cloudCover`, which throws a `TypeError`. The exception
   aborts Svelte's flush on every later update, so the route card appears but
   Edit, Apply, Build, the drawer handle and every other tap silently do
   nothing. This is why “Apply preference doesn’t work” looked like a
   preferences bug.
1. **“My location” is a map-pick trigger.** The blue dot in the origin row has
   `aria-label="Pick start on map"`; tapping it arms a crosshair and does not
   recenter or update the origin. The user expects it to use the current GPS
   position.
2. **A typed destination leaves Build route dead.** If the walker types a
   destination but does not choose a suggestion, `endCoords` is null; the Build
   button is disabled but still looks active, and `handleBuildRoute` returns
   silently when coordinates are missing. The map-pick → Build path works, so
   the failure is the unselected text state, not the button handler.
3. **The preferences drawer collides with the search card.** The 604 px
   preferences state starts under the taller 044 “Searching in …” card; the
   “Walk your way” header is hidden and the subtitle appears outside the sheet.
   The top card’s z-index is above the drawer.

The live origin label can also be an adjacent address because it is the first
reverse-geocode result; later, better fixes never update it once
`originPrefilled` is set.

## Scope

- Origin control: the blue dot becomes **Use my location** (recenter + set the
  origin from the latest fix), with a separate small **Pick start on map**
  control retained.
- Origin prefill: while the origin is auto (not manually typed/selected/picked),
  a better fix may refresh the reverse-geocoded label and coordinates; a manual
  origin is never overwritten. Routing always uses the fix coordinates, even if
  the label is approximate.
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
- Layout: in the preferences state, the top search card must not cover the
  drawer header. Prefer hiding/compacting the card while editing, close the
  suggestion dropdown, and respect the mobile safe-area/bottom browser bar so
  Apply/Build remain tappable.
- Tests: extend the mobile e2e with a typed-destination Build path, a
  current-location click, an Apply build, a null-weather regression, and a
  390×844 prefs-overlap screenshot/visual check.

## Non-goals

- Guaranteeing the reverse geocoder’s street number is the exact doorway; the
  routing coordinates are the GPS fix.
- Reworking the map-pick builder or the 046 extra-time/alternative logic.
- A new provider or geocoder.

## Acceptance Criteria

- [ ] AC-1: **Use my location.** Tapping the blue “My location” control
  recenters on the current GPS fix and sets the origin to that fix (label +
  coordinates). A separate “Pick start on map” control still arms a start map
  pick. Auto-prefill refreshes on better fixes until the walker manually
  chooses an origin; manual origins are never overwritten.
- [ ] AC-2: **Build and Apply are never silent no-ops.** With destination text
  but no selected suggestion, Build resolves the text (or shows
  “Choose a destination from the list”); with a map-picked destination it
  builds. Apply re-plans the current pair (resolving typed text the same way)
  and returns to the preview; it never silently keeps the old route. The
  button’s enabled/disabled state is visually clear, the overlay appears on
  tap, and exactly one `/route` request fires.
- [ ] AC-3: **Preferences layout.** At 390×844 the preferences state shows its
  “Walk your way” header without the search card covering it; suggestions are
  closed; Apply is above the browser bottom bar and tappable. The preview and
  desktop layouts are unchanged.
- [ ] AC-4: **Tests and visual.** Mobile e2e covers geolocation + My location,
  typed destination + Build, map-pick + Build, the prefs header and the Apply
  tap; a 90% visual region includes the prefs header. Desktop gates stay green.
- [ ] AC-5: **Verification.** pytest/ruff/mypy, frontend check/lint/unit,
  `make e2e`, strict acceptance and a live mobile re-test pass.
- [ ] AC-6: **No-weather route stays interactive.** A `/route` response with
  `weather: null` renders the route, shows no fabricated temperature, raises no
  page error, and leaves the drawer handle, Edit and Apply working.
