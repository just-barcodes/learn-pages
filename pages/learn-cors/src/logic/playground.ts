// The header playground's decision logic, kept apart from the component so it can be unit tested.

export type Method = 'GET' | 'PUT' | 'DELETE'
export type Acao = 'none' | 'origin' | 'wildcard'

export interface PgState {
  method: Method
  creds: boolean
  acao: Acao
  acam: boolean
  acah: boolean
  acac: boolean
}

export interface Verdict {
  allowed: boolean
  title: string
  tag: string
  reason: string
  wire: string
}

export const ORIGIN = 'https://app.example.com'

export const INITIAL: PgState = { method: 'GET', creds: false, acao: 'origin', acam: false, acah: false, acac: false }

/** Mirror of the browser's CORS decision for the demo's fixed origin pair. */
export function computeVerdict(p: PgState): Verdict {
  const preflight = p.method !== 'GET'
  const sent: string[] = []
  if (p.acao === 'origin') sent.push(`Access-Control-Allow-Origin: ${ORIGIN}`)
  else if (p.acao === 'wildcard') sent.push('Access-Control-Allow-Origin: *')
  if (p.acam) sent.push('Access-Control-Allow-Methods: GET, PUT, DELETE')
  if (p.acah) sent.push('Access-Control-Allow-Headers: authorization, content-type')
  if (p.acac) sent.push('Access-Control-Allow-Credentials: true')

  const acaoCheck = (stage: string): { ok: boolean; reason?: string } => {
    if (p.acao === 'none')
      return {
        ok: false,
        reason: `The ${stage} response has no Access-Control-Allow-Origin header, so the browser refuses to expose it.`,
      }
    if (p.creds && p.acao === 'wildcard')
      return {
        ok: false,
        reason: `With credentials, Access-Control-Allow-Origin may not be "*". It must echo the exact origin (${ORIGIN}).`,
      }
    return { ok: true }
  }

  let blocked: string | null = null
  if (preflight) {
    const a = acaoCheck('preflight')
    if (!a.ok) blocked = a.reason!
    else if (!p.acam)
      blocked = `Access-Control-Allow-Methods is missing (or does not list ${p.method}), so the preflight fails and the real ${p.method} is never sent.`
    else if (!p.acah)
      blocked =
        'The request carries an Authorization header, but Access-Control-Allow-Headers does not list it, the preflight fails.'
    else if (p.creds && !p.acac)
      blocked = 'Credentials are included, but the preflight response lacks Access-Control-Allow-Credentials: true.'
  } else {
    const a = acaoCheck('')
    if (!a.ok) blocked = a.reason!
    else if (p.creds && !p.acac)
      blocked =
        'Credentials are included, but the response lacks Access-Control-Allow-Credentials: true, so the browser blocks it.'
  }

  const wireLines = [
    `${preflight ? 'OPTIONS then ' : ''}${p.method} /data   Origin: ${ORIGIN}${p.creds ? '   (with cookies)' : ''}`,
    'server responds:',
    ...(sent.length ? sent : ['(no Access-Control-* headers)']),
  ]

  if (blocked) {
    return {
      allowed: false,
      title: 'Blocked by CORS',
      tag: preflight ? 'preflight failed' : 'response rejected',
      reason: blocked,
      wire: wireLines.join('\n'),
    }
  }
  return {
    allowed: true,
    title: 'Response is readable',
    tag: preflight ? 'preflight passed → request sent' : 'simple request',
    reason:
      'All required headers are present and consistent, so the browser resolves the fetch and your JavaScript can read the body.' +
      (preflight ? ` The preflight passed, then the real ${p.method} completed.` : ''),
    wire: wireLines.join('\n'),
  }
}
