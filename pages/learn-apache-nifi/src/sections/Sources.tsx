import { Section } from '../ui/Section'

const NIFI = 'https://nifi.apache.org/nifi-docs/'

const GROUPS: { title: string; links: [string, string][] }[] = [
  {
    title: 'NiFi 2.13 documentation',
    links: [
      ['Overview', `${NIFI}overview.html`],
      [
        'User Guide: connections, back pressure, expiration, prioritizers, load balancing, provenance, replay, execution engines, versioning, parameters',
        `${NIFI}user-guide.html`,
      ],
      [
        'Administration Guide: clustering, heartbeats, offload, Kubernetes, repository properties and defaults, Python configuration',
        `${NIFI}administration-guide.html`,
      ],
      ['NiFi In Depth: repositories, pass by reference, copy on write', `${NIFI}nifi-in-depth.html`],
      ['Developer Guide: session commit before acknowledging the source', `${NIFI}developer-guide.html`],
      ['Python Developer Guide', `${NIFI}python-developer-guide.html`],
      [
        'Component docs: ListFile, FetchFile, CryptographicHashContent, JoltTransformRecord, PublishKafka, ConsumeKafka, ListSFTP, FetchSFTP, PutS3Object, registry clients',
        'https://nifi.apache.org/components/',
      ],
      [
        'Processor source (provenance events of FetchFile and JoltTransformRecord), tag rel/nifi-2.13.0',
        'https://github.com/apache/nifi/tree/rel/nifi-2.13.0',
      ],
      [
        'Stateless NiFi README: merge processors trigger the source again, Max Bin Age',
        'https://github.com/apache/nifi/blob/rel/nifi-2.13.0/nifi-stateless/nifi-stateless-assembly/README.md',
      ],
    ],
  },
  {
    title: 'NiFi releases',
    links: [
      ['Downloads: 2.13.0, 1.28 as the last 1.x minor', 'https://nifi.apache.org/download/'],
      ['Release Notes', 'https://cwiki.apache.org/confluence/display/NIFI/Release+Notes'],
      ['Migration Guidance', 'https://cwiki.apache.org/confluence/display/NIFI/Migration+Guidance'],
      [
        'Deprecated Components and Features',
        'https://cwiki.apache.org/confluence/display/NIFI/Deprecated+Components+and+Features',
      ],
      ['NiFi Registry deprecation notice', 'https://nifi.apache.org/projects/registry/'],
    ],
  },
  {
    title: 'Other tools',
    links: [
      ['Kafka Connect user guide (Kafka 4.4)', 'https://kafka.apache.org/44/kafka-connect/user-guide/'],
      ['Kafka 4.4 topic configuration: retention.ms', 'https://kafka.apache.org/44/configuration/topic-configs/'],
      [
        'Kafka 4.4 consumer configuration: auto.offset.reset when an offset no longer exists',
        'https://kafka.apache.org/44/configuration/consumer-configs/',
      ],
      ['Apache Iceberg Kafka Connect sink', 'https://iceberg.apache.org/docs/latest/kafka-connect/'],
      [
        'Airflow 3.4 documentation and XComs',
        'https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/xcoms.html',
      ],
      [
        'Airbyte core concepts and sync modes',
        'https://docs.airbyte.com/platform/using-airbyte/core-concepts/sync-modes/',
      ],
      [
        'Flink CDC introduction',
        'https://nightlies.apache.org/flink/flink-cdc-docs-stable/docs/get-started/introduction/',
      ],
      ['Debezium architecture', 'https://debezium.io/documentation/reference/stable/architecture.html'],
      [
        'Debezium exactly-once support (at least once by default)',
        'https://debezium.io/documentation/reference/stable/configuration/eos.html',
      ],
      [
        'Debezium PostgreSQL connector: replication slots and WAL',
        'https://debezium.io/documentation/reference/stable/connectors/postgresql.html',
      ],
      [
        'Debezium MySQL connector: purged binlog and new snapshot',
        'https://debezium.io/documentation/reference/stable/connectors/mysql.html',
      ],
      ['AWS Glue and job bookmarks', 'https://docs.aws.amazon.com/glue/latest/dg/monitor-continuations.html'],
    ],
  },
  {
    title: 'Context',
    links: [
      [
        'MHRA, GxP data integrity guidance and definitions (2018)',
        'https://www.gov.uk/government/publications/guidance-on-gxp-data-integrity',
      ],
      [
        'FDA, Data Integrity and Compliance With Drug CGMP, Q&A (2018)',
        'https://www.fda.gov/regulatory-information/search-fda-guidance-documents/data-integrity-and-compliance-drug-cgmp-questions-and-answers',
      ],
      [
        'Dehghani, Data Mesh Principles and Logical Architecture (2020)',
        'https://martinfowler.com/articles/data-mesh-principles.html',
      ],
      [
        'Armbrust et al., Lakehouse, CIDR 2021 (authors from Databricks)',
        'https://www.cidrdb.org/cidr2021/papers/cidr2021_paper17.pdf',
      ],
      ['ISA-95', 'https://www.isa.org/standards-and-publications/isa-standards/isa-95-standard'],
    ],
  },
]

export function Sources() {
  return (
    <Section id="sources">
      <p>
        Versions covered: NiFi 2.13.0 (26 November 2026), Kafka 4.4.0, Airflow 3.4.1, Flink CDC 3.7.0; Debezium, Airbyte
        and AWS Glue as documented in December 2026. All NiFi links point to the 2.x documentation; the older paths
        under <code>/docs/nifi-docs/</code> still serve the 1.x guides.
      </p>
      <p>
        Where the page simplifies: the models “Site 14’s collector” and “The central cluster and the SFTP drop zone” say
        what they leave out under “Where this model simplifies”. The architecture recommendation in{' '}
        <a href="#choosing">Choosing a tool, and where NiFi sits</a> is this page’s view, not a sourced fact. Event
        timestamps, uuids and the hash in the examples are made up; the attribute names, event types, relationships and
        defaults are NiFi’s.
      </p>
      {GROUPS.map((g) => (
        <div key={g.title} className="source-group">
          <h3>{g.title}</h3>
          <ul>
            {g.links.map(([label, href]) => (
              <li key={href + label}>
                <a href={href}>{label}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Section>
  )
}
