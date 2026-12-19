import { RerouteSaga } from '../sim/RerouteSaga'
import { Ext } from './Link'
import { DataTable } from '../Table'

const STEPS = [
  ['Cancel the route', 'Routing', 'Restore the route'],
  ['Assign a courier', 'Couriers', 'Release the courier'],
  ['Charge the fee', 'Billing', 'Refund, which this flow never needs: the step after it is retried, not undone.'],
  [
    'Notify the customer',
    'Notifications',
    'None: a sent SMS cannot be unsent, so the step is retried until it succeeds.',
  ],
] as const

export function Saga() {
  return (
    <>
      <p>
        A reroute touches four services, each with its own database: Routing cancels the current route, Couriers books a
        courier for the new address, Billing charges a fee, Notifications tells the customer. There is no transaction
        across four databases. A <Ext href="https://microservices.io/patterns/data/saga.html">saga</Ext> runs them as
        four local transactions and gives each step that can be undone a compensating action.
      </p>
      <DataTable
        caption="The four steps and how each is undone"
        columns={['Step', 'Service', 'Compensation']}
        rows={STEPS.map(([step, service, compensation]) => ({
          key: step,
          header: step,
          cells: [service, compensation],
        }))}
      />
      <p>
        The order is a design decision. Steps that can be undone come first, the step after which the saga commits to
        finishing (the fee) comes next, and steps that cannot be undone come last and are retried. Put the notification
        first and a failed charge would leave a customer with a confirmation for a reroute that never happened.
      </p>
      <p>
        Sagas have no isolation: while one runs, others see its intermediate state. The parcel service therefore sets{' '}
        <code>REROUTE_PENDING</code>, a semantic lock that tells a courier app scanning the parcel, or a second reroute
        request, that a change is in progress.
      </p>

      <p>
        Three rules hold whether the saga is choreographed or orchestrated (
        <Ext href="https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction">
          Azure: compensating transaction
        </Ext>
        ). Every handler, compensations included, must be idempotent, because its message arrives at least once. A step
        that never answers needs a timeout that counts as a failure, or the parcel stays <code>REROUTE_PENDING</code>. A
        compensation can fail too: retry it, and if retries run out, dead-letter it and alert a person, because the saga
        cannot finish on its own.
      </p>

      <h3 id="coordination">Choreography or orchestration</h3>
      <dl className="terms">
        <div>
          <dt>Choreography</dt>
          <dd>
            Each service reacts to the previous service’s event and publishes its own. No service knows the whole flow,
            so adding a step means changing who subscribes to what, and the flow is visible only as the sum of
            subscriptions.
          </dd>
        </div>
        <div>
          <dt>Orchestration</dt>
          <dd>
            One coordinator, here a saga inside the parcel service, sends commands and waits for replies, recording its
            progress in one place (
            <Ext href="https://www.enterpriseintegrationpatterns.com/patterns/messaging/ProcessManager.html">
              process manager
            </Ext>
            ). The flow reads top to bottom in one file; the coordinator is a dependency every step talks to.
          </dd>
        </div>
      </dl>
      <RerouteSaga prediction="No courier is free for the new address. Which steps must be undone, who sends the undo messages, and what does the parcel status show in the meantime?" />
      <p>
        Compare which messages each service handles in the two modes, then imagine adding a customs check between the
        courier and the fee. Orchestrated, you change the saga and add the new service. Choreographed, Billing must
        listen to the customs result instead of <code>CourierAssigned</code>, and Couriers must learn the new customs
        failure event, so that it frees the courier and starts the compensation chain. Choreography suits short flows
        that rarely change and whose steps belong to different teams; orchestration suits flows with several failure
        paths that someone must be able to read and change. A workflow engine (Temporal, AWS Step Functions) is an
        orchestrator you do not write yourself.
      </p>
    </>
  )
}
