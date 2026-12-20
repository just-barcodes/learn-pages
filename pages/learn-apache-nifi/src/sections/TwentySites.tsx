import { Section } from '../ui/Section'

export function TwentySites() {
  return (
    <Section id="twenty-sites">
      <p>
        A pharmaceutical company runs twenty production sites. Each site has the same kinds of data in different
        systems, formats and field names: batch records (how each batch was made) in the <dfn>MES</dfn>
        (manufacturing execution system), quality results in the <dfn>LIMS</dfn> (laboratory information management
        system; these results decide whether a batch may be released), sensor time series in a process historian, stock
        in the ERP, and files that site systems drop into folders. Deviations are recorded centrally, in a
        quality-management system that the company rents as a SaaS service. The company wants all of it in one place for
        cross-site quality trending and supply planning. The links from the sites to the centre are sometimes slow or
        down.
      </p>
      <p>
        The design this page follows: a NiFi at each site collects the data, hashes it, maps it to a common model (one
        shared schema for all sites), keeps it on local disk while the link is down and publishes it to central Kafka; a
        central NiFi cluster reads those topics and writes the raw files that come through Kafka and the standardized
        tables to a lakehouse (tables in open formats on object storage). Files too large for a Kafka message go from
        the site NiFi straight to object storage. The ERP databases are read not by the site NiFi but by Debezium
        (change data capture connectors on Kafka Connect), over the WAN into the ERP change topics in Kafka (see{' '}
        <a href="#choosing">Choosing a tool, and where NiFi sits</a>). Each section uses one part of it.
      </p>
      <p>
        A common first description of NiFi is “it connects any source to any target and tracks the metadata”. The first
        half holds: the 2.13.0 component docs list about 290 processors for files, SFTP, databases, HTTP, Kafka, MQTT
        and cloud stores, so many integrations need no code. The second half is narrower than it sounds. NiFi tracks two
        things: attributes on each FlowFile, and a provenance log of what that NiFi instance did to each FlowFile. It is
        not a metadata catalog, its provenance does not record your table schemas, and it sees nothing outside its own
        flow.
      </p>
    </Section>
  )
}
