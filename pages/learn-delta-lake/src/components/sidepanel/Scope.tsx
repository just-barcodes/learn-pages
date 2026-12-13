import { BASE_PROTOCOL, DV_PROTOCOL } from "../../domain/schema";
import { sources } from "../../sources";
import { ExternalLink } from "../ExternalLink";

/** What the explorer models, what it leaves out, and where it simplifies. */
export function Scope() {
  return (
    <div className="panel-card scope">
      <div className="panel-card__head">Scope</div>
      <p>
        Models the transaction log of a table at protocol reader {BASE_PROTOCOL.minReader} / writer{" "}
        {BASE_PROTOCOL.minWriter}. Turning on a table feature (deletion vectors, column mapping or
        type widening) moves it to reader {DV_PROTOCOL.minReader} / writer {DV_PROTOCOL.minWriter}.
        It covers commits, add and remove actions, schema changes and checkpoints, with one writer
        at a time. Left out:
      </p>
      <ul>
        <li>
          <ExternalLink href={sources.liquidClustering}>Liquid clustering</ExternalLink>
        </li>
        <li>
          <ExternalLink href={sources.changeDataFeed}>Change data feed</ExternalLink>
        </li>
        <li>
          <ExternalLink href={sources.uniform}>UniForm</ExternalLink> (reading the table as Iceberg)
        </li>
        <li>
          Conflicts between{" "}
          <ExternalLink href={sources.concurrencyControl}>concurrent writers</ExternalLink>
        </li>
        <li>
          The full table of{" "}
          <ExternalLink href={sources.featuresByProtocolVersion}>
            features by protocol version
          </ExternalLink>
        </li>
      </ul>
      <p>
        The inspector links the protocol section for each item and marks what it simplifies, such as
        scaled-down file sizes.
      </p>
    </div>
  );
}
