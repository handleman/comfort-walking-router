# 047 Live Location, Build and Drawer Layout — Plan

0. **No-weather hotfix (done).** Declare `Route.weather` nullable, guard the
   condition/temperature, the BottomDrawer/ComfortPanel props, save and the
   route-card metas, and add `weather-missing.spec.ts` so a `weather: null`
   response cannot throw during a Svelte update.
1. **Automatic origin.** Keep the blue marker as the start map-pick. Move the
   reverse-geocode pre-fill out of the one-shot `!didCenterOnUser` branch:
   track `originAuto`, the last fix and the last label, update coordinates on
   every fix, and refresh the label on ~25 m / ~15 s. Lock it in
   `handleStartChosen`, the start map pick and `swapEndpoints`; re-arm it from
   the retry banner. A text edit that no longer matches the auto label also
   locks it.
2. **Build resolution.** In `handleBuildRoute`, if `endCoords` is null but
   `end` is non-empty, geocode `end` (same endpoint as the combobox) and use the
   first result; if none, set `error` and keep the drawer open. Do the same in
   the prefs Apply path, and for a missing start. Add a visible disabled/hint
   state when no buildable endpoint exists.
3. **Single request.** Guard `planRoute` with an in-flight key so a geocode +
   Build/Apply and the auto-plan reactive statement cannot issue two POSTs for
   the same pair; keep `lastPlannedKey`.
4. **Layout.** Hide the mobile TopSearchCard while the preferences state is
   open and bump `searchCloseToken` so no dropdown survives; cap the drawer at
   the dynamic viewport and add safe-area bottom padding so “Walk your way”
   and Apply stay visible/tappable. Capture 390×844 screenshots.
5. **Focus.** `select()` the input value on focus in SearchInput; add an e2e in
   `search.spec.ts` that fills both fields, focuses each one and asserts the
   selection covers the old value.
6. **Tests.** Extend `geolocation.spec.ts` (auto refresh + manual lock),
   `build-route.spec.ts`/`preferences.spec.ts` (typed Build + Apply) and
   `search.spec.ts` (focus select); update the 046 visual baseline if the
   header shifts; run the full gates and a live mobile re-test.

## Risks

- Hiding the top card in preferences is a design deviation; the alternative is
  a shorter drawer below the card. The 390×844 visual check decides.
- Reverse geocoding is approximate and ranking can pick a same-named street;
  the label must not block routing.
- Typed-text geocoding adds a request; cache/dedupe it with the combobox.
