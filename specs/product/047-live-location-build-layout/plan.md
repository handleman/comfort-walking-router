# 047 Live Location, Build and Drawer Layout — Plan

0. **No-weather hotfix (done).** Declare `Route.weather` nullable, guard the
   condition/temperature, the BottomDrawer/ComfortPanel props, save and the
   route-card metas, and add `weather-missing.spec.ts` so a `weather: null`
   response cannot throw during a Svelte update.
1. **Origin control.** Add a `locate` event to `TopSearchCard`; the blue marker
   dispatches it and gets `aria-label="Use my location"`. Add a small
   `Pick start on map` button (map-pin icon) in the origin row that dispatches
   the existing `pick` event. App handles `locate` by recentering and forcing
   the next fix to replace the origin.
2. **Origin prefill.** Track the last fix and whether the origin is auto or
   manual. `onLocationFound` updates an auto origin while no manual origin
   exists; a typed/selected/map-picked start sets `originManual` and locks it.
   Store the exact `[lat,lng]` for routing independent of the label.
3. **Build resolution.** In `handleBuildRoute`, if `endCoords` is null but
   `end` is non-empty, geocode `end` (same endpoint as the combobox) and use the
   first result; if none, set `error` and keep the drawer open. If
   `startCoords` is null, do the same for `start` or show “Choose a start”.
   Add a visible disabled/hint state when no buildable endpoint exists.
4. **Single request.** Guard `planRoute` with an in-flight key so a geocode +
   Build and the auto-plan reactive statement cannot issue two POSTs for the
   same pair; keep `lastPlannedKey`.
5. **Layout.** Measure/hide the top search card while `mode === 'preferences'`
   (or move the drawer below it), close the suggestion dropdown when opening
   preferences, and add safe-area bottom padding to the drawer so Apply/Build
   stay above the mobile browser bar. Capture 390×844 screenshots.
6. **Tests.** Extend `frontend/e2e/preferences.spec.ts`/`build-route.spec.ts`
   with the live paths; update the 046 visual baseline if the header shifts;
   run the full gates and a live mobile re-test.

## Risks

- Hiding the top card in preferences is a design deviation; the alternative is
  a shorter drawer below the card. The 390×844 visual check decides.
- Reverse geocoding is approximate; the label must not block routing.
- Typed-text geocoding adds a request; cache/dedupe it with the combobox.
