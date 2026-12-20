import { fmtBytes, fmtCount, fmtTime, GB, MB, PRESETS, verdict, type Link, type Prioritizer } from './flow'
import type { LinkDown } from './useLinkDown'

const LINKS: Link[] = ['up', 'slow', 'down']
const COUNTS = [1_000, 10_000, 50_000]
const SIZES = [100 * MB, GB, 10 * GB]
const EXPIRATIONS = [0, 60, 240]

/** Presets, settings and the time controls. Each direction styles them through its own `.dir-*` scope. */
export function LinkDownControls({ sim }: { sim: LinkDown }) {
  const { config, setConfig } = sim
  return (
    <div className="ctl">
      <fieldset className="ctl-group">
        <legend className="ctl-legend">Preset</legend>
        <div className="ctl-buttons">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={sim.preset === p.id} onClick={() => sim.load(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="ctl-group">
        <legend className="ctl-legend">Link to the centre</legend>
        <div className="ctl-buttons">
          {LINKS.map((l) => (
            <button
              key={l}
              type="button"
              aria-label={`Link ${l}`}
              aria-pressed={config.link === l}
              onClick={() => setConfig({ link: l })}
            >
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="ctl-fields">
        <label>
          <span>Back Pressure Object Threshold (all connections)</span>
          <select value={config.countThreshold} onChange={(e) => setConfig({ countThreshold: Number(e.target.value) })}>
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                {fmtCount(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Back Pressure Data Size Threshold (all connections)</span>
          <select value={config.sizeThreshold} onChange={(e) => setConfig({ sizeThreshold: Number(e.target.value) })}>
            {SIZES.map((n) => (
              <option key={n} value={n}>
                {fmtBytes(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>FlowFile Expiration on mapped</span>
          <select value={config.expirationMin} onChange={(e) => setConfig({ expirationMin: Number(e.target.value) })}>
            {EXPIRATIONS.map((n) => (
              <option key={n} value={n}>
                {n === 0 ? '0 sec (off)' : `${n / 60} hour${n > 60 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Prioritizer on mapped</span>
          <select
            value={config.prioritizer}
            onChange={(e) => setConfig({ prioritizer: e.target.value as Prioritizer })}
          >
            <option value="none">No prioritizer (default)</option>
            <option value="priority">PriorityAttributePrioritizer (quality results first)</option>
          </select>
        </label>
      </div>
      <fieldset className="ctl-time">
        <legend className="visually-hidden">Simulation time</legend>
        <span className="ctl-clock">
          Time <strong>{fmtTime(sim.state.t)}</strong>
        </span>
        {/* aria-disabled, not disabled, so keyboard focus stays on the button at the start of the run. */}
        <button type="button" onClick={() => sim.canBack && sim.back()} aria-disabled={!sim.canBack}>
          Undo step
        </button>
        <button type="button" onClick={() => sim.forward(1)}>
          +30 min
        </button>
        <button type="button" onClick={() => sim.forward(12)}>
          +6 h
        </button>
        <button type="button" onClick={sim.restartNifi}>
          Restart NiFi
        </button>
      </fieldset>
    </div>
  )
}

export function LinkDownVerdict({ sim, className }: { sim: LinkDown; className?: string }) {
  return (
    <p className={className} aria-live="polite">
      {sim.restarted && (
        <>NiFi restarted: every queued FlowFile was restored from the FlowFile and content repositories. </>
      )}
      {verdict(sim.state, sim.config)}
    </p>
  )
}
