import { describe, expect, it } from 'vitest'

import {
  EXTRA_WALKING_TIME_STOPS,
  createPreferenceDraft,
  extraWalkingMinutes,
  updatePreferenceDraft,
  type PreferenceValues,
} from './preferenceDraft'

const applied: PreferenceValues = {
  preference: 'balanced',
  avoidTraffic: false,
  maxExtraMinutes: 0,
}

describe('mobile preference draft', () => {
  it('stages shade, quieter streets and extra time without mutating applied values', () => {
    const draft = createPreferenceDraft(applied)
    const changed = updatePreferenceDraft(draft, {
      preference: 'hot',
      avoidTraffic: true,
      maxExtraMinutes: 10,
    })

    expect(changed).toEqual({ preference: 'hot', avoidTraffic: true, maxExtraMinutes: 10 })
    expect(applied).toEqual({ preference: 'balanced', avoidTraffic: false, maxExtraMinutes: 0 })
    expect(draft).not.toBe(changed)
  })

  it('discards a draft by recreating it from the last committed values', () => {
    const changed = updatePreferenceDraft(createPreferenceDraft(applied), {
      preference: 'cloudy',
      avoidTraffic: true,
      maxExtraMinutes: 15,
    })
    const discarded = createPreferenceDraft(applied)

    expect(discarded).toEqual(applied)
    expect(discarded).not.toEqual(changed)
  })

  it('supports both shade directions and all four native slider stops', () => {
    expect(updatePreferenceDraft(applied, { preference: 'hot' }).preference).toBe('hot')
    expect(updatePreferenceDraft(applied, { preference: 'cloudy' }).preference).toBe('cloudy')
    expect(EXTRA_WALKING_TIME_STOPS).toEqual([0, 5, 10, 15])
    expect(EXTRA_WALKING_TIME_STOPS.map((minutes) => extraWalkingMinutes(minutes))).toEqual([
      0, 5, 10, 15,
    ])
    expect(() => extraWalkingMinutes(7)).toThrow(RangeError)
  })
})
