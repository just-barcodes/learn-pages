import { describe, expect, it } from 'vitest'
import { computeVerdict, INITIAL, ORIGIN } from './playground'
import type { PgState } from './playground'

const stateWith = (patch: Partial<PgState>): PgState => ({ ...INITIAL, ...patch })

/** Every header on, so a preflighted request with credentials passes. */
const ALL_HEADERS: Partial<PgState> = { acao: 'origin', acam: true, acah: true, acac: true }

describe('computeVerdict: simple GET', () => {
  it('allows the initial state: GET with an exact Allow-Origin', () => {
    const v = computeVerdict(INITIAL)
    expect(v.allowed).toBe(true)
    expect(v.tag).toBe('simple request')
    expect(v.wire).toContain(`Access-Control-Allow-Origin: ${ORIGIN}`)
    expect(v.wire).not.toContain('OPTIONS')
  })

  it('allows a wildcard Allow-Origin without credentials', () => {
    const v = computeVerdict(stateWith({ acao: 'wildcard' }))
    expect(v.allowed).toBe(true)
    expect(v.wire).toContain('Access-Control-Allow-Origin: *')
  })

  it('blocks when Allow-Origin is missing', () => {
    const v = computeVerdict(stateWith({ acao: 'none' }))
    expect(v.allowed).toBe(false)
    expect(v.tag).toBe('response rejected')
    expect(v.reason).toContain('no Access-Control-Allow-Origin')
    expect(v.wire).toContain('(no Access-Control-* headers)')
  })

  it('is not affected by Allow-Methods or Allow-Headers', () => {
    const v = computeVerdict(stateWith({ acam: true, acah: true }))
    expect(v.allowed).toBe(true)
    expect(v.tag).toBe('simple request')
  })
})

describe('computeVerdict: credentials', () => {
  it('blocks a wildcard Allow-Origin, even with Allow-Credentials', () => {
    const v = computeVerdict(stateWith({ creds: true, acao: 'wildcard', acac: true }))
    expect(v.allowed).toBe(false)
    expect(v.reason).toContain('may not be "*"')
  })

  it('blocks a credentialed GET without Allow-Credentials', () => {
    const v = computeVerdict(stateWith({ creds: true }))
    expect(v.allowed).toBe(false)
    expect(v.reason).toContain('Access-Control-Allow-Credentials: true')
  })

  it('reports a wildcard Allow-Origin before a missing Allow-Credentials', () => {
    const v = computeVerdict(stateWith({ creds: true, acao: 'wildcard', acac: false }))
    expect(v.reason).toContain('may not be "*"')
  })

  it('reports a missing Allow-Origin before a missing Allow-Credentials', () => {
    const v = computeVerdict(stateWith({ creds: true, acao: 'none', acac: false }))
    expect(v.reason).toContain('no Access-Control-Allow-Origin')
  })

  it('allows a credentialed GET with exact origin and Allow-Credentials', () => {
    const v = computeVerdict(stateWith({ creds: true, acac: true }))
    expect(v.allowed).toBe(true)
    expect(v.wire).toContain('(with cookies)')
  })
})

describe.each(['PUT', 'DELETE'] as const)('computeVerdict: preflighted %s', (method) => {
  it('passes with every header set', () => {
    const v = computeVerdict(stateWith({ method, creds: true, ...ALL_HEADERS }))
    expect(v.allowed).toBe(true)
    expect(v.tag).toBe('preflight passed → request sent')
    expect(v.reason).toContain(`the real ${method} completed`)
    expect(v.wire).toContain(`OPTIONS then ${method} /data`)
  })

  it('fails the preflight without Allow-Origin', () => {
    const v = computeVerdict(stateWith({ method, ...ALL_HEADERS, acao: 'none' }))
    expect(v.allowed).toBe(false)
    expect(v.tag).toBe('preflight failed')
    expect(v.reason).toContain('preflight response has no Access-Control-Allow-Origin')
  })

  it('fails a credentialed preflight with a wildcard Allow-Origin', () => {
    const v = computeVerdict(stateWith({ method, creds: true, ...ALL_HEADERS, acao: 'wildcard' }))
    expect(v.allowed).toBe(false)
    expect(v.tag).toBe('preflight failed')
    expect(v.reason).toContain('may not be "*"')
  })

  it('reports a missing Allow-Origin before a missing Allow-Methods', () => {
    const v = computeVerdict(stateWith({ method, ...ALL_HEADERS, acao: 'none', acam: false }))
    expect(v.reason).toContain('preflight response has no Access-Control-Allow-Origin')
  })

  it('reports a credentialed wildcard Allow-Origin before a missing Allow-Methods', () => {
    const v = computeVerdict(
      stateWith({ method, creds: true, acao: 'wildcard', acam: false, acah: false, acac: false }),
    )
    expect(v.reason).toContain('may not be "*"')
  })

  it('reports a missing Allow-Methods before a missing Allow-Headers', () => {
    const v = computeVerdict(stateWith({ method, ...ALL_HEADERS, acam: false, acah: false }))
    expect(v.reason).toContain('Access-Control-Allow-Methods is missing')
  })

  it('reports a missing Allow-Headers before a missing Allow-Credentials', () => {
    const v = computeVerdict(stateWith({ method, creds: true, ...ALL_HEADERS, acah: false, acac: false }))
    expect(v.reason).toContain('Access-Control-Allow-Headers does not list it')
  })

  it('fails the preflight without Allow-Methods', () => {
    const v = computeVerdict(stateWith({ method, ...ALL_HEADERS, acam: false }))
    expect(v.allowed).toBe(false)
    expect(v.reason).toContain(`real ${method} is never sent`)
  })

  it('fails the preflight without Allow-Headers', () => {
    const v = computeVerdict(stateWith({ method, ...ALL_HEADERS, acah: false }))
    expect(v.allowed).toBe(false)
    expect(v.reason).toContain('Access-Control-Allow-Headers does not list it')
  })

  it('fails a credentialed preflight without Allow-Credentials', () => {
    const v = computeVerdict(stateWith({ method, creds: true, ...ALL_HEADERS, acac: false }))
    expect(v.allowed).toBe(false)
    expect(v.reason).toContain('preflight response lacks Access-Control-Allow-Credentials')
  })

  it('passes without credentials and without Allow-Credentials', () => {
    expect(computeVerdict(stateWith({ method, ...ALL_HEADERS, acac: false })).allowed).toBe(true)
  })
})

describe('computeVerdict: wire summary', () => {
  it('lists the response headers in a fixed order', () => {
    const v = computeVerdict(stateWith({ method: 'PUT', creds: true, ...ALL_HEADERS }))
    expect(v.wire.split('\n')).toEqual([
      `OPTIONS then PUT /data   Origin: ${ORIGIN}   (with cookies)`,
      'server responds:',
      `Access-Control-Allow-Origin: ${ORIGIN}`,
      'Access-Control-Allow-Methods: GET, PUT, DELETE',
      'Access-Control-Allow-Headers: authorization, content-type',
      'Access-Control-Allow-Credentials: true',
    ])
  })
})
