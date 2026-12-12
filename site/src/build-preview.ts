// Builds a preview of every page this pull request adds or changes. Runs in the Preview
// workflow on the pull request head, with a read-only token, in a run apart from Deploy.
// Writes previews-dist/report.json and previews-dist/pages/<slug>/ for each working page.
// Deploy downloads this as untrusted data. Needs BASE_SHA and HEAD_SHA.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cacheProblems } from "./hashed.ts";
import { readPage } from "./metadata.ts";
import { pagesDir, previewsDist, repoRoot } from "./paths.ts";
import {
  ARTIFACT_PAGES_DIR,
  previewableSlugs,
  previewStatus,
  REPORT_FILE,
  type BuildReport,
  type BuildReportPage,
} from "./previews.ts";

const COMMAND_TIMEOUT_MS = 10 * 60 * 1000;

function tryRun(cmd: string, args: string[]): boolean {
  try {
    execFileSync(cmd, args, { cwd: repoRoot, stdio: "inherit", timeout: COMMAND_TIMEOUT_MS });
    return true;
  } catch {
    return false;
  }
}

/** The page's title, or null if its page.json is not valid. */
function readTitle(slug: string): string | null {
  try {
    return readPage(pagesDir, slug).title;
  } catch {
    return null;
  }
}

function buildPage(slug: string, installSucceeded: boolean): BuildReportPage {
  const builtDir = join(pagesDir, slug, "dist");
  const buildSucceeded = installSucceeded && tryRun("pnpm", ["--filter", `./pages/${slug}`, "run", "build"]);
  const hasIndex = buildSucceeded && existsSync(join(builtDir, "index.html"));
  const problems = hasIndex ? cacheProblems(builtDir) : [];
  const title = readTitle(slug);
  const status = previewStatus({
    installSucceeded,
    buildSucceeded,
    hasIndex,
    cacheProblems: problems,
    hasValidPageJson: title !== null,
  });
  if (status === "ok") cpSync(builtDir, join(previewsDist, ARTIFACT_PAGES_DIR, slug), { recursive: true });
  console.log(`preview: ${slug} (${status})`);
  for (const problem of problems) console.log(`  ${problem}`);
  return { slug, title: title ?? slug, status };
}

const baseSha = process.env.BASE_SHA;
const headSha = process.env.HEAD_SHA;
if (!baseSha || !headSha) throw new Error("BASE_SHA and HEAD_SHA must be set");

const files = execFileSync("git", ["diff", "--name-only", `${baseSha}...${headSha}`], {
  cwd: repoRoot,
  encoding: "utf8",
}).split("\n");
const slugs = previewableSlugs(files, (slug) => existsSync(join(pagesDir, slug, "page.json")));
rmSync(previewsDist, { recursive: true, force: true });
mkdirSync(previewsDist, { recursive: true });
const installSucceeded = slugs.length > 0 && tryRun("pnpm", ["install", "--frozen-lockfile"]);
const report: BuildReport = { headSha, pages: slugs.map((slug) => buildPage(slug, installSucceeded)) };
writeFileSync(join(previewsDist, REPORT_FILE), `${JSON.stringify(report, null, 2)}\n`);
