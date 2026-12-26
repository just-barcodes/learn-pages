import { Section } from '../ui/Section'
import { TableFrame } from '../ui/TableFrame'

export function Versioning() {
  return (
    <Section id="versioning">
      <p>
        The unit of versioning is a process group. A flow registry client stores its definition as JSON in a Git
        repository you already have. NiFi 2.13 ships GitHubFlowRegistryClient, GitLabFlowRegistryClient,
        BitbucketFlowRegistryClient, AzureDevOpsFlowRegistryClient and GiteaFlowRegistryClient (new in 2.13). Each
        site’s NiFi imports the same version and binds its own parameter context.
      </p>
      <p>
        NiFi marks a versioned group as Up to date, Locally modified, Stale (a newer version exists), Locally modified
        and stale, or Sync failure. From there you commit local changes, revert them, or change to another version.
        Changes then go through pull requests, which gives you a place for the change control that the MHRA expects for
        “middle layer software”.
      </p>
      <p>
        What differs per site lives in its parameter context: the export folder, <code>site.id</code>, the Kafka
        credentials, and the Jolt spec that maps the site’s fields to the common model, as a parameter value. Every
        site’s context has the same name, say <code>site-collector</code>, and its own values. The version stores the
        context by name, with its non-sensitive values, and each instance binds its own context of that name. On import,
        NiFi by default uses an existing context of that name (“Keep Existing Parameter Contexts”). On import and on a
        version change it merges: existing values stay, and only parameters new in the version are added, with the
        committed value (sensitive ones empty).
      </p>
      <p>
        On a new site’s first import no context of that name exists, so NiFi creates one from the version, with the
        export folder, <code>site.id</code> and Jolt spec of whichever site committed it and empty sensitive values. The
        pipeline must set the new site’s values before the group starts. Changing a parameter value does not mark the
        group as locally modified, because parameters are meant to differ per environment. Sensitive values are never
        stored in a version: set them on each instance or fetch them with a parameter provider. The catch: a changed
        Jolt spec does not travel with a new flow version either. Keep the twenty specs as files in Git, reviewed like
        the flow, and let one pipeline copy each site’s spec into its parameter and change the group’s version on each
        instance, through the REST API or the NiFi Toolkit CLI.
      </p>
      <p>
        The per-instance settings in <a href="#one-flow">One flow, twenty sites</a> are not in the group at all:
        provenance indexing and retention in <code>nifi.properties</code>, and the reporting tasks, registry client and
        parameter provider in the Controller Settings. Give every instance the same <code>nifi.properties</code> values
        from your deployment tooling (configuration management or the container image), and configure the
        controller-level components through the REST API from the same pipeline.
      </p>
      <TableFrame label="What goes into Git">
        <table className="ref-table">
          <thead>
            <tr>
              <th scope="col">Goes into Git</th>
              <th scope="col">Stays in each instance</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Processors, their properties and scheduling</td>
              <td>Sensitive parameter values: never written to a registry</td>
            </tr>
            <tr>
              <td>Connections, relationships, back pressure, expiration, prioritizers</td>
              <td>Queued FlowFiles and their content</td>
            </tr>
            <tr>
              <td>Controller services defined in the group</td>
              <td>Provenance events</td>
            </tr>
            <tr>
              <td>Parameter contexts with parameter names and non-sensitive values</td>
              <td>Component state, such as what ListFile has listed</td>
            </tr>
            <tr>
              <td>Nested versioned groups, as references</td>
              <td>Whether components are started or stopped</td>
            </tr>
          </tbody>
        </table>
      </TableFrame>
      <p>
        NiFi Registry, the separate server that used to hold flow versions, has been deprecated since a community vote
        in February 2026 and is planned for removal in NiFi 3.0, which has no date yet. New installs should use a Git
        registry client.
      </p>
    </Section>
  )
}
