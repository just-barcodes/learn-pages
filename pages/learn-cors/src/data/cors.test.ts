import { describe, expect, it } from 'vitest'
import { flowScenarios, navItems } from './cors'

describe('navItems', () => {
  it('has unique ids', () => {
    const ids = navItems.map((n) => n.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('flowScenarios', () => {
  it('defines at least one scenario', () => {
    expect(flowScenarios.length).toBeGreaterThan(0)
  })

  it('has unique ids', () => {
    const ids = flowScenarios.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  for (const s of flowScenarios) {
    it(`${s.id} ends on a step that matches its outcome`, () => {
      expect(s.steps.at(-1)?.marker).toBe(s.outcome)
    })

    it(`${s.id} numbers its steps 1, 2, 3, … before the end`, () => {
      const numbered = s.steps.slice(0, -1).map((step) => step.marker)
      expect(numbered).toEqual(numbered.map((_, i) => i + 1))
    })
  }
})
