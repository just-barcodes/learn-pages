// Interaction A: the scan channel. Partitions and consumers are drawn as sorting chutes; every
// delivered scan is a label card with the fields the chosen broker type shows.
import { ChannelControls } from './ChannelControls'
import { Interaction, VerdictLines } from './Frame'
import { headersFor } from './headers'
import { parcelClass, scanLabel } from './scanLabel'
import { plural, showsOrderWarning, SIMPLIFIES, type ChannelPresetId } from './channel'
import { useChannel, type ChannelState } from './useChannel'

function Chutes({ state }: { state: ChannelState }) {
  const { config, result } = state
  return (
    <div className="chutes-board">
      {result.partitionLogs.length > 0 && (
        <section className="chutes" aria-label="Partitions of the scans topic">
          {result.partitionLogs.map((p) => (
            <div key={p.index} className="chute">
              <h4>
                scans-{p.index} <span>{p.entries.length}</span>
              </h4>
              <ol>
                {p.entries.map((e) => (
                  <li key={e.seq} className={parcelClass(e.seq)}>
                    <span className="offset">{e.offset}</span> {scanLabel(e.seq)}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      )}
      <section className="chutes chutes--consumers" aria-label="Consumers">
        {result.lanes.map((lane) => (
          <div key={lane.id} className={`chute chute--${lane.role}`}>
            <h4>
              {lane.label}{' '}
              <span>{result.idleLaneIds.includes(lane.id) ? 'idle' : plural(lane.deliveries.length, 'scan')}</span>
            </h4>
            {lane.note && <p className="chute-note">{lane.note}</p>}
            <ol>
              {lane.deliveries.map((d) => (
                <li key={d.seq} className={`label-card ${parcelClass(d.seq)} is-${d.status}`}>
                  <strong>{scanLabel(d.seq)}</strong>
                  {d.status !== 'ok' && <em>{d.status}</em>}
                  {showsOrderWarning(result, lane, d) && <em>order not guaranteed</em>}
                  <dl>
                    {headersFor(config, d).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>
    </div>
  )
}

/** The scan channel, starting from a preset, with the prediction the reader makes first. */
export function ScanChannel({ preset, prediction }: { preset: ChannelPresetId; prediction: string }) {
  const state = useChannel(preset)
  return (
    <Interaction label="Scan channel" prediction={prediction} simplifies={SIMPLIFIES}>
      <p className="setup">
        Twelve <code>ParcelScanned</code> events, four per parcel, published interleaved. A card reads{' '}
        <code>P-4711 #2 ZRH</code>: parcel, its scan number, depot. The notification service runs as one or more
        instances; the data team reads the same scans for its reports.
      </p>
      <ChannelControls state={state} />
      <VerdictLines lines={state.result.verdictLines} />
      <Chutes state={state} />
    </Interaction>
  )
}
