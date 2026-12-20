import { Section } from '../ui/Section'
import { TableFrame } from '../ui/TableFrame'

export function OneFlow() {
  return (
    <Section id="one-flow">
      <p>
        Twenty sites should run the same collector, not twenty copies of it. NiFi’s unit for that is the{' '}
        <strong>process group</strong>: a set of processors and connections with input and output ports, which can be
        nested, reused and versioned as one piece. The site collector is one process group; every site runs the same
        version of it.
      </p>
      <TableFrame label="What is the same at every site and what differs">
        <table className="ref-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Scope</span>
              </th>
              <th scope="col">What</th>
              <th scope="col">Where it lives</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Same everywhere</th>
              <td>
                Processors, connections and their routing; back pressure and expiration settings; properties that
                reference parameters, such as{' '}
                <code>
                  #{'{'}lims.export.dir{'}'}
                </code>
                ; the controller services the processors share: a database connection pool (DBCPConnectionPool) for the
                LIMS database, CSV and JSON record readers and writers, a Kafka3ConnectionService.
              </td>
              <td>The versioned process group</td>
            </tr>
            <tr>
              <th scope="row">Differs per site</th>
              <td>
                <code>site.id</code>, export folders, the LIMS database URL, the historian endpoint, the site’s Jolt
                spec as a parameter value.
              </td>
              <td>The site’s parameter context</td>
            </tr>
            <tr>
              <th scope="row">Secret per site</th>
              <td>Database and Kafka credentials.</td>
              <td>
                Sensitive parameters, fetched by a parameter provider from HashiCorp Vault, AWS Secrets Manager or
                Kubernetes secrets
              </td>
            </tr>
            <tr>
              <th scope="row">Same everywhere, but set per instance</th>
              <td>
                Provenance retention and <code>nifi.provenance.repository.indexed.attributes</code>; repository sizes;
                reporting tasks such as a provenance export; the flow registry client (the connection to Git or NiFi
                Registry); the parameter provider.
              </td>
              <td>
                Each instance’s <code>nifi.properties</code> and its Controller Settings (instance-wide, unlike the
                controller services inside the group), not the versioned group
              </td>
            </tr>
          </tbody>
        </table>
      </TableFrame>
      <p>
        A <strong>parameter context</strong> is a named set of parameters bound to a process group; properties reference
        them as{' '}
        <code>
          #{'{'}name{'}'}
        </code>
        . Expression Language,{' '}
        <code>
          ${'{'}site.id{'}'}
        </code>
        , reads a FlowFile attribute instead. Sensitive properties can reference only sensitive parameters. Changing a
        parameter stops and restarts the components that use it. Because parameter values are meant to differ per
        environment, binding a site’s context is not a local change to the versioned flow.
      </p>
      <p>
        A <strong>controller service</strong> is configured once and shared by the processors of its group and the
        groups inside it: the connection pool, the record readers and writers, the Kafka connection. It has to be
        enabled before the processors that use it can start.
      </p>
      <p>
        Field names are where the sites really differ: site 14’s LIMS calls the result column <code>RESULT_VAL</code>,
        site 3’s calls it <code>value</code>. That difference is data, not flow. Each site’s parameter context gives
        JoltTransformRecord its own Jolt spec, a JSON description of how to rename and reshape the fields (or gives
        LookupRecord its own mapping table), and the flow stays identical. How the process group and the per-instance
        settings reach the twenty sites is in <a href="#versioning">Versioning flows</a>.
      </p>
    </Section>
  )
}
