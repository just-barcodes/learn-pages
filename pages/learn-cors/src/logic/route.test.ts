import { describe, expect, it } from 'vitest'
import { navItems } from '../data/cors'
import { sectionFromHash } from './route'

describe('sectionFromHash', () => {
  it('returns the section a known hash names', () => {
    expect(sectionFromHash('#flow')).toBe('flow')
    expect(sectionFromHash('gotchas')).toBe('gotchas')
  })

  it('falls back to the first section for an empty or unknown hash', () => {
    expect(sectionFromHash('')).toBe(navItems[0].id)
    expect(sectionFromHash('#nope')).toBe(navItems[0].id)
  })

  it.each(navItems.map((n) => n.id))('accepts the nav item id %s', (id) => {
    expect(sectionFromHash(`#${id}`)).toBe(id)
  })
})
