import { describe, expect, it } from 'vitest'
import { matchesPreset } from './usePresetConfig'

describe('matchesPreset', () => {
  const config = { mode: 'choreography', failure: 'courier' }

  it('matches when every field the preset sets has that value, whatever the other fields hold', () => {
    expect(matchesPreset({ failure: 'courier' }, config)).toBe(true)
  })

  it('does not match when one field the preset sets differs', () => {
    expect(matchesPreset({ failure: 'charge' }, config)).toBe(false)
  })

  it('matches everything when the preset sets nothing', () => {
    expect(matchesPreset({}, config)).toBe(true)
  })
})
