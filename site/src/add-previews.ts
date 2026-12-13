// Adds previews of open pull requests labeled `preview` to the live site in dist/. Runs in the
// Deploy workflow, which runs no pull request code. Each preview's pages come from the artifact
// of a Preview workflow run for the pull request head and are treated as untrusted data.
// Needs GH_TOKEN (actions: read, pull requests: read), GH_REPO and SITE_URL.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDeployedPreviews } from "./deployed.ts";
import { filesUnder } from "./hashed.ts";
import { readPages } from "./metadata.ts";
import { addPreviews } from "./output.ts";
import { pagesDir, repoRoot, rootDist } from "./paths.ts";
import {
  ARTIFACT_PAGES_DIR,
  eligiblePullRequests,
  fitsBudget,
  MAX_TOTAL_PREVIEW_BYTES,
  newestArtifact,
  parseBuildReport,
  planPreviews,
  PREVIEW_ARTIFACT,
  PREVIEW_LABEL,
  REPORT_FILE,
  type BuildReport,
  type Preview,
  type PreviewArtifact,
  type PullRequest,
  type PullRequestBuild,
} from "./previews.ts";
import { currentCommit } from "./sha.ts";

// Reaching this many means the list may be cut off, so it counts as unknown.
const PULL_REQUEST_LIST_LIMIT = 100;
const ARTIFACTS_PAGE_SIZE = 100;
const GH_TIMEOUT_MS = 3 * 60 * 1000;
const GH_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
// From the start of this script. No download starts unless a whole gh timeout still fits, so
// this script ends within it and the live deploy finishes within the Deploy job's timeout.
const DEADLINE_MS = 8 * 60 * 1000;
const startedAt = Date.now();
const FOLDER_RECORD_WARNING =
  "The record of preview folders could not be read, so previews were given new folders and their URLs may have moved. " +
  "A pull request without a usable build is not listed until it builds again.";
const NOTHING_READ_WARNING =
  "Neither the record of preview folders nor the list of pull requests could be read, so no previews are shown.";

interface Download {
  report: BuildReport;
  artifactDir: string;
  bytes: number;
}

interface DownloadedBuild extends PullRequestBuild {
  artifactDir?: string;
}

function gh(args: string[]): string {
  return execFileSync("gh", args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    timeout: GH_TIMEOUT_MS,
    maxBuffer: GH_MAX_OUTPUT_BYTES,
  });
}

/** Text from an artifact, safe to log: one line, so it cannot start a workflow command. */
function loggable(text: string): string {
  return JSON.stringify(text);
}

/** Open preview pull requests, or null if the list cannot be read in full. */
function openPreviewPullRequests(): PullRequest[] | null {
  try {
    const listed = JSON.parse(
      gh([
        "pr",
        "list",
        "--state",
        "open",
        "--label",
        PREVIEW_LABEL,
        "--limit",
        String(PULL_REQUEST_LIST_LIMIT),
        "--json",
        "number,url,headRefOid,isCrossRepository,author",
      ]),
    ) as PullRequest[];
    if (listed.length >= PULL_REQUEST_LIST_LIMIT) throw new Error(`${listed.length} or more pull requests`);
    return eligiblePullRequests(listed);
  } catch (error) {
    console.log(`add-previews: cannot list the pull requests: ${String(error)}`);
    return null;
  }
}

function previewArtifacts(): PreviewArtifact[] {
  const lines = gh([
    "api",
    "--paginate",
    "--jq",
    ".artifacts[] | @json",
    `repos/{owner}/{repo}/actions/artifacts?name=${PREVIEW_ARTIFACT}&per_page=${ARTIFACTS_PAGE_SIZE}`,
  ]);
  return lines
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as PreviewArtifact);
}

function bytesUnder(dir: string): number {
  return filesUnder(dir).reduce((sum, file) => sum + statSync(join(dir, file)).size, 0);
}

/** The pull request head's newest preview build, if it is usable and fits in remainingBytes. */
function downloadBuild(pr: PullRequest, artifact: PreviewArtifact, remainingBytes: number): Download | null {
  const artifactDir = mkdtempSync(join(tmpdir(), `preview-${pr.number}-`));
  try {
    gh(["run", "download", String(artifact.workflow_run?.id), "--name", PREVIEW_ARTIFACT, "--dir", artifactDir]);
    const bytes = bytesUnder(artifactDir);
    if (!fitsBudget(bytes, remainingBytes)) throw new Error(`${bytes} bytes is too large`);
    const report = parseBuildReport(JSON.parse(readFileSync(join(artifactDir, REPORT_FILE), "utf8")), pr.headRefOid);
    if (report === null) throw new Error(`${REPORT_FILE} is not valid for this head`);
    return { report, artifactDir, bytes };
  } catch (error) {
    console.log(`add-previews: #${pr.number}: unusable artifact: ${loggable(String(error))}`);
    rmSync(artifactDir, { recursive: true, force: true });
    return null;
  }
}

/** Each pull request with its build. A failure for one pull request only leaves it unbuilt. */
function downloadBuilds(pullRequests: PullRequest[]): DownloadedBuild[] {
  let artifacts: PreviewArtifact[] = [];
  try {
    artifacts = previewArtifacts();
  } catch (error) {
    console.log(`add-previews: cannot list the artifacts: ${String(error)}`);
  }
  let remainingBytes = MAX_TOTAL_PREVIEW_BYTES;
  return pullRequests.map((pr) => {
    const artifact = newestArtifact(artifacts, pr.headRefOid);
    if (artifact === undefined) return { pr, report: null };
    if (Date.now() + GH_TIMEOUT_MS > startedAt + DEADLINE_MS) {
      console.log(`add-previews: #${pr.number}: out of time for downloads`);
      return { pr, report: null };
    }
    const download = downloadBuild(pr, artifact, remainingBytes);
    if (download === null) return { pr, report: null };
    remainingBytes -= download.bytes;
    return { pr, report: download.report, builtAt: artifact.created_at, artifactDir: download.artifactDir };
  });
}

async function main(): Promise<void> {
  const siteUrl = process.env.SITE_URL;
  if (!siteUrl) throw new Error("SITE_URL is not set");
  const liveSlugs = new Set(readPages(pagesDir).map((page) => page.slug));
  const liveSha = currentCommit();
  const pullRequests = openPreviewPullRequests();
  if (pullRequests?.length === 0) return;
  let previous: Preview[] = [];
  let warning: string | undefined;
  try {
    previous = await fetchDeployedPreviews(siteUrl);
  } catch (error) {
    // The live site still deploys. Previews get folders as if none existed, so URLs may move.
    warning = pullRequests === null ? NOTHING_READ_WARNING : FOLDER_RECORD_WARNING;
    console.log(`::warning::add-previews: ${warning} ${loggable(String(error))}`);
  }
  const builds = pullRequests === null ? null : downloadBuilds(pullRequests);
  const artifactDirs = new Map((builds ?? []).map((build) => [build.pr.number, build.artifactDir]));
  const entries = planPreviews(builds, previous, liveSlugs).map((preview) => {
    const artifactDir = artifactDirs.get(preview.prNumber);
    return {
      preview,
      builtDir: artifactDir === undefined ? undefined : join(artifactDir, ARTIFACT_PAGES_DIR, preview.slug),
    };
  });
  logPreviews(addPreviews({ rootDist, entries, liveSlugs, liveSha, warning }));
}

function logPreviews(previews: Preview[]): void {
  for (const p of previews) console.log(`preview: #${p.prNumber} ${p.slug} -> ${p.target}/ (${p.status})`);
}

await main();
