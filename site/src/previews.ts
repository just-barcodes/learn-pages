// Pure logic for previews of open pull requests: which pull requests and pages get one, where
// under drafts/ each is served, and whether a build counts as working.

/** One preview as listed in drafts/index.html and drafts/previews.json. */
export interface Preview {
  prNumber: number;
  prUrl: string;
  /** Full commit sha of the pull request head the preview was built from. */
  headSha: string;
  slug: string;
  /** Folder under drafts/: the slug, or `<slug>-pr<N>` when an earlier pull request has the slug. */
  target: string;
  title: string;
  kind: "new" | "changed";
  status: "ok" | "broken";
  /**
   * When GitHub created the artifact of this build, as an ISO 8601 UTC time. Absent in records
   * written before the field existed.
   */
  builtAt?: string;
}

/** A pull request as `gh pr list --json number,url,headRefOid,isCrossRepository,author` prints it. */
export interface PullRequest {
  number: number;
  url: string;
  headRefOid: string;
  isCrossRepository: boolean;
  author: { login: string } | null;
}

/** Pages one pull request adds or changes. */
export interface PullRequestPages {
  prNumber: number;
  slugs: string[];
}

/** Top-level folder of the deployed site that holds previews. No page may use it as its name. */
export const DRAFTS_DIR = "drafts";
export const PREVIEW_LABEL = "preview";
/** Name of the Preview workflow's artifact, and the files in it. */
export const PREVIEW_ARTIFACT = "preview";
export const REPORT_FILE = "report.json";
/** Record of the deployed previews and their folders, in drafts/. */
export const PREVIEWS_FILE = "previews.json";
/** Folder in the artifact with one built page per slug. */
export const ARTIFACT_PAGES_DIR = "pages";
// The same rule is in the job conditions of .github/workflows/preview.yml.
// gh prints bot logins as app/<name> (checked with `gh pr list --json author` on this
// repository); the Actions event payload uses <name>[bot]. Accept every spelling.
const DEPENDABOT_LOGINS = new Set(["app/dependabot", "dependabot[bot]", "dependabot"]);
const SHORT_SHA_LENGTH = 7;

/** Pull requests that get previews: from this repository, not from Dependabot. */
export function eligiblePullRequests(pullRequests: PullRequest[]): PullRequest[] {
  return pullRequests.filter(
    (pr) => !pr.isCrossRepository && !DEPENDABOT_LOGINS.has(pr.author?.login ?? ""),
  );
}

/** Page folders touched by a list of changed file paths (`pages/<slug>/...`). Sorted, unique. */
export function changedSlugs(files: string[]): string[] {
  const slugs = files
    .map((file) => /^pages\/([^/]+)\//.exec(file)?.[1])
    .filter((slug): slug is string => slug !== undefined);
  return [...new Set(slugs)].sort();
}

/**
 * Pages of a diff that get a preview: a safe folder name with a page.json. A deleted page, or a
 * folder that is not a page, gets none.
 */
export function previewableSlugs(files: string[], hasPageJson: (slug: string) => boolean): string[] {
  return changedSlugs(files).filter((slug) => isSafeFolder(slug) && hasPageJson(slug));
}

// Unpacked sizes. They keep the deployed site well within the Pages size limit.
export const MAX_PREVIEW_BYTES = 100 * 1024 * 1024;
export const MAX_TOTAL_PREVIEW_BYTES = 500 * 1024 * 1024;

/** Whether a preview of this size fits, given what is left of the total for all previews. */
export function fitsBudget(bytes: number, remainingBytes: number): boolean {
  return bytes <= Math.min(MAX_PREVIEW_BYTES, remainingBytes);
}

export function shortSha(sha: string): string {
  return sha.slice(0, SHORT_SHA_LENGTH);
}

export function previewKey(prNumber: number, slug: string): string {
  return `${prNumber}:${slug}`;
}

/**
 * Assign each (pull request, slug) a folder under drafts/. A pair that already had a folder
 * in the previous deployment keeps it, so a preview URL stays stable while its pull request is
 * open. A new pair gets the slug, or `<slug>-pr<N>` when the slug is taken. Pull requests are
 * handled in number order, so the earlier one wins a tie. A folder never takes the name of
 * another live page, whose stub is there. Keyed by previewKey.
 */
export function assignTargets(
  pullRequestPages: PullRequestPages[],
  previous: Pick<Preview, "prNumber" | "slug" | "target">[],
  liveSlugs: Set<string> = new Set(),
): Map<string, string> {
  const wanted = new Set(
    pullRequestPages.flatMap(({ prNumber, slugs }) => slugs.map((slug) => previewKey(prNumber, slug))),
  );
  const targets = new Map<string, string>();
  const taken = new Set<string>();
  const isFree = (target: string, slug: string) =>
    !taken.has(target) && (target === slug || !liveSlugs.has(target));
  for (const { prNumber, slug, target } of previous) {
    const key = previewKey(prNumber, slug);
    if (wanted.has(key) && isFree(target, slug) && !targets.has(key)) {
      targets.set(key, target);
      taken.add(target);
    }
  }
  const ordered = [...pullRequestPages].sort((a, b) => a.prNumber - b.prNumber);
  for (const { prNumber, slugs } of ordered) {
    for (const slug of slugs) {
      const key = previewKey(prNumber, slug);
      if (targets.has(key)) continue;
      // A page may itself be named like `<slug>-pr<N>`, so count up until a name is free.
      let target = isFree(slug, slug) ? slug : `${slug}-pr${prNumber}`;
      for (let n = 2; !isFree(target, slug); n++) target = `${slug}-pr${prNumber}-${n}`;
      targets.set(key, target);
      taken.add(target);
    }
  }
  return targets;
}

/** Outcome of each step of one preview build, in order. A step that did not run is false. */
export interface BuildSteps {
  installSucceeded: boolean;
  buildSucceeded: boolean;
  hasIndex: boolean;
  cacheProblems: string[];
  hasValidPageJson: boolean;
}

/** A preview works only if every step passed. */
export function previewStatus(steps: BuildSteps): Preview["status"] {
  const ok =
    steps.installSucceeded &&
    steps.buildSucceeded &&
    steps.hasIndex &&
    steps.cacheProblems.length === 0 &&
    steps.hasValidPageJson;
  return ok ? "ok" : "broken";
}

// No dots, so a folder never collides with drafts/index.html or drafts/previews.json.
const SAFE_FOLDER = /^[a-z0-9][a-z0-9_-]*$/i;

const FULL_SHA = /^[0-9a-f]{40}$/;

// The form GitHub's REST API uses for created_at, for example 2026-12-13T14:05:22Z (checked with
// `gh api repos/{owner}/{repo}/actions/artifacts?name=preview` on this repository).
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Whether a value is a valid UTC time in the form GitHub's REST API returns. */
function isUtcTimestamp(value: unknown): value is string {
  return typeof value === "string" && UTC_TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value));
}

/** Whether a name can be a folder under drafts/. */
export function isSafeFolder(name: string): boolean {
  return SAFE_FOLDER.test(name);
}

function isPreview(value: unknown): value is Preview {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.prNumber === "number" &&
    typeof v.prUrl === "string" &&
    v.prUrl.startsWith("https://github.com/") &&
    typeof v.headSha === "string" &&
    FULL_SHA.test(v.headSha) &&
    typeof v.slug === "string" &&
    isSafeFolder(v.slug) &&
    typeof v.target === "string" &&
    isSafeFolder(v.target) &&
    typeof v.title === "string" &&
    (v.kind === "new" || v.kind === "changed") &&
    (v.status === "ok" || v.status === "broken")
  );
}

export function markBroken(preview: Preview): Preview {
  return { ...preview, status: "broken" };
}

/**
 * Previews from a parsed previews.json, the record of which folder each preview owns. Throws if
 * any entry does not validate. Deploy then gives every preview a new folder, so changing the
 * Preview fields needs a record that the next deploy can still read, or preview URLs move.
 * builtAt is only shown, so an invalid one is dropped instead of failing the entry.
 */
export function parsePreviews(data: unknown): Preview[] {
  if (!Array.isArray(data)) throw new Error(`${PREVIEWS_FILE} is not a list`);
  const invalidIndex = data.findIndex((entry) => !isPreview(entry));
  if (invalidIndex !== -1) throw new Error(`${PREVIEWS_FILE}: entry ${invalidIndex} is not a valid preview`);
  return (data as Preview[]).map(({ builtAt, ...preview }) =>
    isUtcTimestamp(builtAt) ? { ...preview, builtAt } : preview,
  );
}

/** What the Preview workflow reports for one pull request head, in report.json of its artifact. */
export interface BuildReport {
  headSha: string;
  pages: BuildReportPage[];
}

export interface BuildReportPage {
  slug: string;
  title: string;
  status: "ok" | "broken";
}

/**
 * Validate a report.json from a preview artifact. The artifact is written by pull request code,
 * so anything unexpected yields null: wrong head sha, unsafe or repeated slug, wrong field types.
 * Changing this format breaks the artifacts of open preview pull requests until they rebuild.
 */
export function parseBuildReport(data: unknown, expectedHeadSha: string): BuildReport | null {
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  if (record.headSha !== expectedHeadSha || !Array.isArray(record.pages)) return null;
  const pages = record.pages.filter(
    (page): page is BuildReportPage =>
      typeof page === "object" &&
      page !== null &&
      typeof page.slug === "string" &&
      isSafeFolder(page.slug) &&
      typeof page.title === "string" &&
      (page.status === "ok" || page.status === "broken"),
  );
  if (pages.length !== record.pages.length) return null;
  if (new Set(pages.map((page) => page.slug)).size !== pages.length) return null;
  return { headSha: expectedHeadSha, pages };
}

/** One open preview pull request and its validated build, or null if it has no usable build. */
export interface PullRequestBuild {
  pr: PullRequest;
  report: BuildReport | null;
  /** The artifact's created_at, as the GitHub REST API returns it. Not yet validated. */
  builtAt?: string;
}

/**
 * The previews to list for the open preview pull requests. A pull request with a build gets one
 * preview per page in its report: `changed` if the page is live, `new` otherwise. A pull request
 * without a usable build keeps its previews from the previous deployment, marked broken, so their
 * folder names stay reserved. Previews of pull requests that are no longer open are dropped.
 * A new preview carries its artifact's build time only if that is valid, so a bad value never
 * makes previews.json unreadable; a kept preview keeps its previous build time.
 * Builds are null when the open pull requests are unknown: then every previous preview stays,
 * marked broken.
 */
export function planPreviews(
  builds: PullRequestBuild[] | null,
  previous: Preview[],
  liveSlugs: Set<string>,
): Preview[] {
  if (builds === null) return previous.map(markBroken);
  const reported = builds.flatMap(({ pr, report, builtAt }) => (report === null ? [] : [{ pr, report, builtAt }]));
  const unbuilt = builds
    .filter(({ report }) => report === null)
    .flatMap(({ pr }) => previous.filter((p) => p.prNumber === pr.number).map(markBroken));
  const targets = assignTargets(
    [
      ...reported.map(({ pr, report }) => ({ prNumber: pr.number, slugs: report.pages.map((p) => p.slug) })),
      ...unbuilt.map((p) => ({ prNumber: p.prNumber, slugs: [p.slug] })),
    ],
    previous,
    liveSlugs,
  );
  const planned = reported.flatMap(({ pr, report, builtAt }) =>
    report.pages.map((page): Preview => {
      const target = targets.get(previewKey(pr.number, page.slug));
      if (target === undefined) throw new Error(`no folder for #${pr.number} ${page.slug}`);
      return {
        prNumber: pr.number,
        prUrl: pr.url,
        headSha: pr.headRefOid,
        slug: page.slug,
        target,
        title: page.title,
        kind: liveSlugs.has(page.slug) ? "changed" : "new",
        status: page.status,
        ...(isUtcTimestamp(builtAt) ? { builtAt } : {}),
      };
    }),
  );
  return [...planned, ...unbuilt];
}

/** A preview artifact as the GitHub REST API lists it. */
export interface PreviewArtifact {
  expired: boolean;
  size_in_bytes: number;
  created_at: string;
  workflow_run?: { id: number; head_sha: string; repository_id: number; head_repository_id: number } | null;
}

/**
 * The newest unexpired artifact built for this head sha from a branch of this repository.
 * Artifacts of fork runs are never used.
 */
export function newestArtifact(artifacts: PreviewArtifact[], headSha: string): PreviewArtifact | undefined {
  return artifacts
    .filter(
      (a) =>
        !a.expired &&
        a.workflow_run != null &&
        a.workflow_run.head_sha === headSha &&
        a.workflow_run.head_repository_id === a.workflow_run.repository_id,
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
}
