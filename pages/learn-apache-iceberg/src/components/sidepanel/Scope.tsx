import { TABLE_FORMAT_VERSION } from "../../domain/specs";
import { sources } from "../../sources";
import { ExternalLink } from "../ExternalLink";

/** What the explorer models, what it leaves out, and where it simplifies. */
export function Scope() {
  return (
    <div className="panel-card scope">
      <div className="panel-card__head">Scope</div>
      <p>
        Models format version {TABLE_FORMAT_VERSION}: metadata files, snapshots, manifests, data
        files and position delete files. Left out:
      </p>
      <ul>
        <li>
          Catalogs, including the{" "}
          <ExternalLink href={sources.restCatalog}>REST catalog</ExternalLink>
        </li>
        <li>
          <ExternalLink href={sources.equalityDeletes}>Equality delete files</ExternalLink>, the
          other kind of row-level delete
        </li>
        <li>
          v3 <ExternalLink href={sources.deletionVectors}>deletion vectors</ExternalLink> (which
          replace position delete files) and v3{" "}
          <ExternalLink href={sources.rowLineage}>row lineage</ExternalLink>
        </li>
        <li>
          Engine specifics (see{" "}
          <ExternalLink href={sources.engines}>multi-engine support</ExternalLink>)
        </li>
      </ul>
      <p>
        The inspector links the spec section for each file and marks what it simplifies, such as
        scaled-down file sizes.
      </p>
    </div>
  );
}
