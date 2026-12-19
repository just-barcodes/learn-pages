import { FlowPath } from './FlowPath'
import { Link } from './Link'

const FLOWS = [
  {
    id: 'scan',
    sender: 'Depot scanner',
    message: 'ParcelScanned',
    channel: 'scans, keyed by parcel id',
    receivers: ['Notifications', 'ETA', 'Billing', 'Data team'],
    answers: [
      ['Meaning', 'Event: a fact the scanner reports. Nobody can refuse it.'],
      ['Pattern', 'ETA builds a read model from scans; Notifications reacts to them.'],
      ['Transport', 'A log kept 30 days: every team reads at its own pace and can replay.'],
    ],
  },
  {
    id: 'reroute',
    sender: 'Customer service',
    message: 'RerouteParcel',
    channel: 'reroute requests, ordered per parcel',
    receivers: ['Parcel service'],
    answers: [
      ['Meaning', 'Command: a request the parcel service may reject.'],
      [
        'Pattern',
        'The parcel service runs a saga across Routing, Couriers, Billing and Notifications, undone step by step if one fails.',
      ],
      ['Transport', 'A queue: one handler per message, retries, a dead-letter queue.'],
    ],
  },
] as const

export function ThreeQuestions() {
  return (
    <>
      <p>
        Every message system answers the three questions named at the end of{' '}
        <Link to="why-messages/questions-ahead">Why services send messages</Link>. Here they are on two flows of the
        parcel system: depot scans, which several teams read, and a reroute request, which touches a parcel’s route,
        courier, bill and notification.
      </p>
      <figure className="board-figure" aria-labelledby="flows-caption">
        <figcaption id="flows-caption">
          Two flows through the parcel system, each answering the same three questions
        </figcaption>
        {FLOWS.map((f) => (
          <section key={f.id} className="flow" aria-label={`${f.message} flow`}>
            <FlowPath
              sender={f.sender}
              label={
                <>
                  <code>{f.message}</code>
                  <span>{f.channel}</span>
                </>
              }
              receivers={f.receivers}
            />
            <dl className="flow-answers">
              {f.answers.map(([q, a]) => (
                <div key={q}>
                  <dt>{q}</dt>
                  <dd>{a}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </figure>
      <p>Most confusion about brokers comes from mixing up these three questions.</p>
      <dl className="questions">
        <div>
          <dt>Meaning</dt>
          <dd>
            Is the message an event (a fact its publisher owns), a command (a request its handler may refuse) or a
            document (state to copy)? That is a contract between teams, not a broker setting.{' '}
            <Link to="meaning">Events, commands and documents</Link>.
          </dd>
        </div>
        <div>
          <dt>Pattern</dt>
          <dd>
            How do services use the messages: to notify, to carry state, as their own storage, or to drive a process?{' '}
            <Link to="four-patterns">Four things called event-driven</Link>, <Link to="saga">Reroute as a saga</Link>.
          </dd>
        </div>
        <div>
          <dt>Transport</dt>
          <dd>
            What does the broker do with a message: delete it once acknowledged, copy it to every subscriber (or
            subscription), or keep it in an ordered log? What order does it keep, and what happens when something fails?{' '}
            <Link to="channels">Queues, logs and pub/sub</Link> and the sections after it.
          </dd>
        </div>
      </dl>
      <p>
        Any meaning travels over any transport, and the patterns put requirements on the transport. The guide works
        through the questions with the parcel system, and the reference (<Link to="brokers">The brokers</Link>,{' '}
        <Link to="choosing">Choosing for the parcel system</Link>) reads each product as a set of answers.
      </p>
    </>
  )
}
