import { describe, expect, it } from 'vitest'
import { navItems } from '../data/cors'
import { sectionFromHash } from './route'

describe('sectionFromHash', () => {
  it('returns the section a known hash names', () => {
    expect(sectionFromHash('#flow')).toBe('flow')
    expect(sectionFromHash('gotchas')).toBe('gotchas')
  })

  it('falls back to the first section for an empty or unknown hash', () => {
    expect(sectionFromHash('')).toBe('what')
    expect(sectionFromHash('#nope')).toBe('what')
  })

  it('accepts every nav item id', () => {
    for (const { id } of navItems) expect(sectionFromHash(`#${id}`)).toBe(id)
  })
})
