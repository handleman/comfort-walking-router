export const EXTRA_WALKING_TIME_STOPS = [0, 5, 10, 15] as const

export type ShadePreference = 'hot' | 'cloudy' | 'balanced'
export type ExtraWalkingMinutes = (typeof EXTRA_WALKING_TIME_STOPS)[number]

/** The committed values and the drawer draft have the same shape, but are
 * deliberately separate objects: editing a draft never mutates applied prefs. */
export interface PreferenceValues {
  preference: ShadePreference
  avoidTraffic: boolean
  maxExtraMinutes: ExtraWalkingMinutes
}

export function createPreferenceDraft(applied: PreferenceValues): PreferenceValues {
  return { ...applied }
}

export function updatePreferenceDraft(
  draft: PreferenceValues,
  patch: Partial<PreferenceValues>,
): PreferenceValues {
  return { ...draft, ...patch }
}

/** Native range input supplies strings; only the four specified stops are valid. */
export function extraWalkingMinutes(value: number | string): ExtraWalkingMinutes {
  const numeric = Number(value)
  const stop = EXTRA_WALKING_TIME_STOPS.find((candidate) => candidate === numeric)
  if (stop === undefined) throw new RangeError(`Unsupported extra walking time: ${value}`)
  return stop
}
