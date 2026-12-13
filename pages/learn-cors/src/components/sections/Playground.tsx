import { useState } from 'react'
import { computeVerdict, INITIAL } from '../../logic/playground'
import type { Method, PgState } from '../../logic/playground'
import styles from './Playground.module.css'

function Toggle({ on, danger }: { on: boolean; danger?: boolean }) {
  return (
    <span className={`${styles.switch} ${on ? styles.switchOn : ''} ${on && danger ? styles.switchDanger : ''}`}>
      <span className={styles.knob} />
    </span>
  )
}

const METHODS: Method[] = ['GET', 'PUT', 'DELETE']

export function Playground() {
  const [pg, setPg] = useState<PgState>(INITIAL)
  const set = (patch: Partial<PgState>) => setPg((prev) => ({ ...prev, ...patch }))

  const acaoDesc =
    pg.acao === 'origin'
      ? 'echoing the exact origin'
      : pg.acao === 'wildcard'
        ? 'set to "*"'
        : 'not sent, click to cycle'
  const acaoOn = pg.acao !== 'none'
  const acaoDanger = pg.creds && pg.acao === 'wildcard'

  const v = computeVerdict(pg)

  return (
    <section id="playground" className="section">
      <h2 className="h2">Toggle the headers, watch the verdict</h2>
      <p className="lead">
        A page on <code className="chip">https://app.example.com</code> calls{' '}
        <code className="chip">https://api.example.com/data</code>. Configure the request on the left and the server’s
        response headers on the right. The browser’s decision updates live.
      </p>

      <div className={styles.frame}>
        <div className={styles.cols}>
          <div className={`${styles.col} ${styles.colBordered}`}>
            <div className={styles.colLabel} data-tone="request">
              ① THE BROWSER REQUEST
            </div>
            <div className={styles.fieldLabel}>Method</div>
            <div className={styles.methods}>
              {METHODS.map((m) => (
                <button
                  key={m}
                  className={`${styles.method} ${pg.method === m ? styles.methodOn : ''}`}
                  aria-pressed={pg.method === m}
                  onClick={() => set({ method: m })}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className={styles.rows}>
              <button
                className={`${styles.row} ${pg.creds ? styles.rowOn : ''}`}
                aria-pressed={pg.creds}
                onClick={() => set({ creds: !pg.creds })}
              >
                <span className={styles.rowText}>
                  <span className={styles.rowTitle}>Include credentials</span>
                  <span className={styles.rowDesc}>send cookies / Authorization (credentials: "include")</span>
                </span>
                <Toggle on={pg.creds} />
              </button>
            </div>
          </div>

          <div className={styles.col} style={{ background: 'var(--surface-cream)' }}>
            <div className={styles.colLabel} data-tone="server">
              ② RESPONSE HEADERS THE SERVER SENDS
            </div>
            <div className={styles.rows}>
              <button
                className={`${styles.row} ${acaoOn ? styles.rowOn : ''}`}
                onClick={() =>
                  set({ acao: pg.acao === 'none' ? 'origin' : pg.acao === 'origin' ? 'wildcard' : 'none' })
                }
              >
                <span className={styles.rowText}>
                  <span className={styles.rowTitleMono}>Access-Control-Allow-Origin</span>
                  <span className={styles.rowDesc}>{acaoDesc}</span>
                </span>
                <Toggle on={acaoOn} danger={acaoDanger} />
              </button>

              <button
                className={`${styles.row} ${pg.acam ? styles.rowOn : ''}`}
                aria-pressed={pg.acam}
                onClick={() => set({ acam: !pg.acam })}
              >
                <span className={styles.rowText}>
                  <span className={styles.rowTitleMono}>Access-Control-Allow-Methods</span>
                  <span className={styles.rowDesc}>lists GET, PUT, DELETE</span>
                </span>
                <Toggle on={pg.acam} />
              </button>

              <button
                className={`${styles.row} ${pg.acah ? styles.rowOn : ''}`}
                aria-pressed={pg.acah}
                onClick={() => set({ acah: !pg.acah })}
              >
                <span className={styles.rowText}>
                  <span className={styles.rowTitleMono}>Access-Control-Allow-Headers</span>
                  <span className={styles.rowDesc}>lists authorization, content-type</span>
                </span>
                <Toggle on={pg.acah} />
              </button>

              <button
                className={`${styles.row} ${pg.acac ? styles.rowOn : ''}`}
                aria-pressed={pg.acac}
                onClick={() => set({ acac: !pg.acac })}
              >
                <span className={styles.rowText}>
                  <span className={styles.rowTitleMono}>Access-Control-Allow-Credentials</span>
                  <span className={styles.rowDesc}>set to true</span>
                </span>
                <Toggle on={pg.acac} />
              </button>
            </div>
          </div>
        </div>

        <div className={styles.verdict} style={{ background: v.allowed ? 'var(--ok)' : 'var(--danger-strong)' }}>
          <div className={styles.verdictHead} aria-live="polite">
            <span className={styles.verdictIcon}>{v.allowed ? '✓' : '✗'}</span>
            <span className={styles.verdictTitle}>{v.title}</span>
            <span className={styles.verdictTag}>{v.tag}</span>
          </div>
          <div className={styles.verdictReason}>{v.reason}</div>
          <pre className={styles.verdictWire}>{v.wire}</pre>
        </div>
      </div>
    </section>
  )
}
