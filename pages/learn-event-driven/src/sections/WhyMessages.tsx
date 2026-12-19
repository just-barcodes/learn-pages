import { DataTable } from '../Table'
import { FlowPath } from './FlowPath'
import { Link } from './Link'

const RECEIVERS = ['Notifications', 'Billing', 'ETA'] as const
const DOWN_RECEIVER = 'Billing'

const APPROACHES = [
  {
    id: 'direct',
    name: 'Direct calls',
    senderAction: 'calls each receiver over HTTP and waits',
    outcome: 'The courier app gets an error for a parcel that was delivered.',
  },
  {
    id: 'broker',
    name: 'Through a broker',
    senderAction: 'sends one message; the broker stores it',
    outcome: 'The parcel service is done once the broker has the message. Billing reads it when it is back.',
  },
] as const

const COUPLING_KINDS = [
  [
    'Time: both must be up at once',
    'Yes. A slow or down receiver slows the sender or makes its call fail.',
    'Not between sender and consumers, if the broker stores the message until consumers are back. Both still need the broker when they talk to it.',
  ],
  [
    'Knowledge: the sender knows its receivers',
    'Yes. A new receiver means changing the sender.',
    'Not for events: a new consumer subscribes and the sender does not change. A command still goes to the one service that handles it.',
  ],
  [
    'Data: both agree on names, fields and meaning',
    'Yes, through the API.',
    'Yes, through the message. Rename a field and its consumers break.',
  ],
] as const

const BUSINESS_PROBLEMS = [
  [
    'Where is my parcel?',
    'Customers call customer service because tracking lags behind the scans. Each scan should appear in tracking within a minute.',
  ],
  [
    'Duplicate or out-of-order notifications',
    'A customer gets two “delivered” texts, or an “out for delivery” text after the “delivered” one.',
  ],
  ['Billing disputes', 'A delivery is invoiced twice, or not at all. Each delivery must be billed exactly once.'],
  ['Peak season', 'Scanning at the depots must never stop at peak, even when a service reading the scans is slow.'],
] as const

/** Each problem, with the parts of the page (route, link label) that cover it. */
const ENGINEERING_PROBLEMS: [string, [string, string][]][] = [
  [
    'If the parcel service calls Notifications, Billing and ETA directly, it must know them all, and one slow or failed service holds up recording scans and deliveries.',
    [['why-messages/direct-calls', 'Calling each other directly']],
  ],
  [
    'When about ten teams exchange messages, they disagree on what a message means and how much state it should carry.',
    [
      ['meaning', 'Events, commands and documents'],
      ['four-patterns', 'Four things called event-driven'],
    ],
  ],
  [
    'Notifications, ETA, Billing and the data team each read the same scans at their own pace, and the data team also wants last week’s scans.',
    [['channels', 'Queues, logs and pub/sub']],
  ],
  [
    'The scanner team wants to change the fields of a scan message, but the teams reading it deploy independently.',
    [['schemas', 'Changing an event’s shape']],
  ],
  [
    'A later scan is handled before an earlier one, so the arrival estimate goes wrong and texts arrive out of order.',
    [['ordering', 'Ordering and partitions']],
  ],
  [
    'A scan or a delivery update is lost or handled twice when a process crashes.',
    [['delivery', 'Lost and duplicate messages']],
  ],
  [
    'A scan that fails on every attempt blocks the scans behind it, and a slow service cannot keep up during peak season.',
    [['failures', 'Poison messages and overload']],
  ],
  [
    'A reroute touches four services, each with its own database, and can fail halfway through.',
    [['saga', 'Reroute as a saga']],
  ],
  [
    'The analytics warehouse needs every change to the parcel service’s shipments table, not only the messages services publish.',
    [['cdc', 'Streaming data out of a database']],
  ],
  [
    'Incoming scans, reroute requests and each parcel’s full history have different needs, so no single broker or event store fits all three.',
    [['choosing', 'Choosing for the parcel system']],
  ],
]

export function WhyMessages() {
  return (
    <>
      <h3 id="scenario">The parcel company</h3>
      <p>
        The running example is a parcel company with 20 depots, such as ZRH and BRN, and 2,000 couriers. It handles
        about 500,000 parcels a day. Each parcel is scanned about eight times between pickup and delivery, so the system
        takes about 4 million scans a day, and three times that in December.
      </p>
      <p>
        It is rebuilding its parcel tracking. Depot scanners and the courier app report every scan, and the parcel
        service records each parcel’s state and its delivery. Other services act on those reports: Notifications texts
        the customer, ETA keeps an arrival estimate, Billing invoices each delivery, and the data team copies scans and
        parcel records into an analytics warehouse. Customer service can reroute a parcel to a new address, which
        involves Routing, Couriers, Billing and Notifications. About ten teams own these services, and each deploys on
        its own schedule.
      </p>
      <p>The business wants to fix these problems:</p>
      <dl className="terms">
        {BUSINESS_PROBLEMS.map(([problem, detail]) => (
          <div key={problem}>
            <dt>{problem}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
      <p>Fixing those problems, and running the system across about ten teams, raises these engineering problems:</p>
      <DataTable
        caption="Engineering problems and where the page covers them"
        columns={['Problem', 'Covered in']}
        rows={ENGINEERING_PROBLEMS.map(([problem, sections]) => ({
          key: problem,
          header: problem,
          cells: [
            sections.map(([to, label], i) => (
              <span key={to}>
                {i > 0 && '; '}
                <Link to={to}>{label}</Link>
              </span>
            )),
          ],
        }))}
      />

      <h3 id="direct-calls">Calling each other directly</h3>
      <p>
        When a courier marks parcel P-4711 delivered, the parcel service could call Notifications, Billing and ETA over
        HTTP and wait for each answer. Then all three must be up at once: if Billing is down, recording the parcel as
        delivered fails. A slow receiver holds up the parcel service and can tie up its workers, so the parcel service’s
        own callers, such as the courier app, start failing too (cascading failure). And the parcel service must know
        every receiver, so adding the data team means changing it.
      </p>

      <figure className="board-figure" aria-labelledby="approaches-caption">
        <figcaption id="approaches-caption">The same delivery with Billing down</figcaption>
        {APPROACHES.map((a) => (
          <section key={a.id} className="flow" aria-label={a.name}>
            <p className="flow-name">{a.name}</p>
            <FlowPath
              sender="Parcel service"
              label={<span>{a.senderAction}</span>}
              receivers={RECEIVERS}
              downReceiver={DOWN_RECEIVER}
            />
            <p className="flow-outcome">{a.outcome}</p>
          </section>
        ))}
      </figure>

      <h3 id="messages">Messages and brokers</h3>
      <p>
        A message is a named record, such as <code>ParcelDelivered {'{ parcelId: "P-4711" }'}</code>. A service
        publishes it to a broker, which works like a post office between services: it accepts the message and passes it
        on to the services that read it (the consumers; in the direct-call example they were the receivers), usually
        holding it while they are busy or away. A queue gives each message to one consumer and deletes it once that
        consumer acknowledges it (tells the broker it has handled it); publish/subscribe (pub/sub) gives every
        subscriber its own copy; a log keeps messages even after they are read, up to a time or size limit, so each
        service that reads it keeps its own position and reads at its own pace (
        <Link to="channels">Queues, logs and pub/sub</Link>).
      </p>
      <p>
        Most messages on this page are events or commands (<Link to="meaning">Events, commands and documents</Link> adds
        a third kind, the document). A query is listed for contrast:
      </p>
      <dl className="terms">
        <div>
          <dt>Event</dt>
          <dd>
            Something happened: <code>ParcelDelivered</code>. Any number of services may react; the sender does not know
            them.
          </dd>
        </div>
        <div>
          <dt>Command</dt>
          <dd>
            Do this: <code>RerouteParcel</code>. One receiving service (the handler) takes it and may refuse.
          </dd>
        </div>
        <div>
          <dt>Query</dt>
          <dd>
            Tell me: “Where is P-4711?” The asker waits for the answer, so a direct call usually fits better than a
            broker.
          </dd>
        </div>
      </dl>
      <p id="two-kinds">
        Log brokers such as Kafka and Amazon Kinesis also carry another kind of traffic, data streams: row changes
        copied out of a database, clicks or sensor readings moved in bulk to analytics. Most of this page is about
        business events and commands between services. One chapter,{' '}
        <Link to="cdc">Streaming data out of a database</Link>, covers row changes: how they reach a warehouse and how
        they differ from business events.
      </p>

      <h3 id="coupling">What messaging loosens, and what it does not</h3>
      <p>Coupling is what one service must know or assume about another to keep working.</p>
      <DataTable
        caption="Coupling between the parcel service and its receivers"
        className="coupling"
        columns={['Kind of coupling', 'Direct calls', 'Through a broker']}
        rows={COUPLING_KINDS.map(([kind, direct, broker]) => ({ key: kind, header: kind, cells: [direct, broker] }))}
      />
      <p>
        The message’s shape (its schema) stays a contract between teams (
        <Link to="schemas">Changing an event’s shape</Link>), and the broker becomes a shared dependency for every
        service.
      </p>

      <h3 id="trade-offs">What you take on</h3>
      <p>Adding a broker brings its own costs, which most of the rest of the page covers:</p>
      <ul>
        <li>
          <strong>Eventual consistency.</strong> Billing learns of the delivery later than the parcel service (
          <Link to="four-patterns">Four things called event-driven</Link>).
        </li>
        <li>
          <strong>Duplicates and loss.</strong> If the parcel service crashes after saving the parcel as delivered in
          its database but before publishing the message, the message can be lost. If a consumer crashes after handling
          a message but before acknowledging it, the broker delivers it again and it is handled twice (
          <Link to="delivery">Lost and duplicate messages</Link>).
        </li>
        <li>
          <strong>Ordering.</strong> A later scan can be handled before an earlier one (
          <Link to="ordering">Ordering and partitions</Link>).
        </li>
        <li>
          <strong>Failures show up elsewhere.</strong> A poison message (one that fails on every attempt) or a consumer
          that cannot keep up no longer makes the sender’s call fail. Instead, unread messages pile up, and a poison
          message is set aside for inspection (as a dead letter) or, on an ordered channel, blocks the ones behind it.
          Under overload the broker may slow down, block or refuse the sender, so the sender can still see a failure (
          <Link to="failures">Poison messages and overload</Link>).
        </li>
        <li>
          <strong>Failures in multi-step work.</strong> A reroute touches four services (Routing, Couriers, Billing and
          Notifications), each with its own database. No single transaction covers them, whether they call each other or
          send messages. With direct calls, a failure halfway through can still be reported to the caller. Through a
          broker the steps run after the request has returned, so a failure is handled with further messages: earlier
          steps are undone (compensated), or later ones are retried until they succeed (
          <Link to="saga">Reroute as a saga</Link>).
        </li>
        <li>
          <strong>Harder debugging.</strong> A direct call returns its error to the caller while the request is still
          open. Through a broker the sender does not wait for a consumer, so an error there does not come back as the
          answer to its call; at most it arrives later as another message. Tag each message with a correlation id, a
          value shared by every message of one request or flow, to trace what caused what. The parcel id alone is not
          enough: every scan of that parcel carries it.
        </li>
      </ul>

      <h3 id="questions-ahead">Three questions for the rest of the page</h3>
      <p>
        The rest of the page sorts messaging decisions into three questions: what a message means, how services use it,
        and what the broker does with it. Next, <Link to="three-questions">One parcel, three questions</Link> traces
        them on two flows of the parcel system.
      </p>
    </>
  )
}
