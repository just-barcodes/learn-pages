import { Section } from '../ui/Section'
import { TableFrame } from '../ui/TableFrame'

const ROWS: [string, string, string][] = [
  ['Java', 'Java 8 or 11 (later releases also ran on 17)', 'Java 21 required'],
  ['Sharing flows', 'XML templates', 'JSON flow definitions and registry clients; templates removed'],
  ['Variables', 'Variable Registry', 'Parameter contexts; Variable Registry removed'],
  [
    'Scheduling',
    'Timer, CRON, event driven',
    'Timer and CRON (event driven removed); virtual-thread scheduling added in 2.13',
  ],
  ['Execution', 'One engine', 'Traditional or stateless, per process group'],
  ['Kafka', 'Processors per Kafka client version', 'ConsumeKafka and PublishKafka with Kafka3ConnectionService'],
  ['Clustering', 'ZooKeeper', 'ZooKeeper, or Kubernetes Leases and ConfigMap state'],
  ['Versioning', 'NiFi Registry', 'Git registry clients; NiFi Registry deprecated'],
  ['Repository encryption', 'Built in', 'Removed; encrypt the disks or volumes'],
  [
    'Extension API',
    'Released with the framework',
    'nifi-api released on its own, with its own version numbers: nifi-api 2.17.0 (December 2026) is not NiFi 2.17',
  ],
  ['Python processors', 'None', 'Beta, disabled by default'],
]

export function Nifi2() {
  return (
    <Section id="nifi-2">
      <p>
        NiFi 2.0 came out in November 2024; 2.13.0 is the current release. NiFi 1.28 is the last 1.x minor release, with
        critical fixes only in exceptional cases. Upgrading from 1.x requires at least 1.27.0 first. Minor releases can
        rename properties (2.7.0 renamed many), so pin versions and test upgrades.
      </p>
      <TableFrame label="NiFi 1.x and 2.x">
        <table className="ref-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Area</span>
              </th>
              <th scope="col">1.x</th>
              <th scope="col">2.x</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([what, one, two]) => (
              <tr key={what}>
                <th scope="row">{what}</th>
                <td>{one}</td>
                <td>{two}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <h3>Python processors</h3>
      <p>
        NiFi 2 runs processors written in Python. Each runs in a separate Python process that talks to the JVM over a
        local socket through Py4J, so every call into Java is serialized; NiFi creates a virtual environment per
        processor type and installs its declared dependencies. A processor extends FlowFileTransform, RecordTransform or
        FlowFileSource. NiFi 2.13 ships the feature disabled, and its Administration Guide still calls it beta and says
        it “should not be used in production”; it needs Python 3.10, 3.11 or 3.12. For a production rollout, write the
        mapping with the built-in record processors.
      </p>
      <p>
        <strong>Connectors</strong>, added in 2.9 and still experimental, package a whole flow behind a configuration
        form. They have nothing to do with Kafka Connect connectors.
      </p>
    </Section>
  )
}
