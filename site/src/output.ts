import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cacheProblems, filesUnder } from "./hashed.ts";
import {
  buildMarker,
  injectHead,
  NOINDEX_META,
  renderDraftsIndex,
  renderDraftStub,
} from "./html.ts";
import { iconProblems } from "./icons.ts";
import type { PageMeta } from "./metadata.ts";
import { DRAFTS_DIR, markBroken, PREVIEWS_FILE, type Preview } from "./previews.ts";

export const ROBOTS_TXT_BODY = `User-agent: *\nDisallow: /${DRAFTS_DIR}/\n`;

export function injectIntoEveryHtmlFile(dir: string, tags: string[]): void {
  for (const file of filesUnder(dir).filter((f) => f.endsWith(".html"))) {
    const path = join(dir, file);
    writeFileSync(path, injectHead(readFileSync(path, "utf8"), tags));
  }
}

function writeHtml(path: string, html: string, tags: string[]): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, injectHead(html, tags));
}

function writeDraftsIndex(rootDist: string, previews: Preview[], liveSha: string, warning?: string): void {
  const drafts = join(rootDist, DRAFTS_DIR);
  writeHtml(join(drafts, "index.html"), renderDraftsIndex(previews, warning), [buildMarker(liveSha)]);
  writeFileSync(join(drafts, PREVIEWS_FILE), `${JSON.stringify(previews, null, 2)}\n`);
}

export interface AssembleOptions {
  pages: PageMeta[];
  pagesDir: string;
  siteDist: string;
  rootDist: string;
  /** Commit of main the live site is built from. */
  liveSha: string;
}

/**
 * Build the live site into rootDist: the landing page, robots.txt and every page at <slug>/.
 * Under drafts/: a stub forwarding to the live page for every page, and an empty index.
 * Every HTML file carries a build marker with liveSha. Throws if a page ships a file that is
 * not content-hashed, or if an HTML file has no icon link or an icon link that does not resolve
 * to a file in its page folder (for pages) or in rootDist.
 */
export function assemble({ pages, pagesDir, siteDist, rootDist, liveSha }: AssembleOptions): void {
  rmSync(rootDist, { recursive: true, force: true });
  mkdirSync(rootDist, { recursive: true });
  cpSync(siteDist, rootDist, { recursive: true });
  writeFileSync(join(rootDist, "robots.txt"), ROBOTS_TXT_BODY);
  for (const page of pages) {
    const builtDir = join(pagesDir, page.slug, "dist");
    if (!existsSync(join(builtDir, "index.html"))) {
      throw new Error(`pages/${page.slug}/dist/index.html is missing; build the page first`);
    }
    // Checked per page too, so an icon link cannot rely on a file outside the page's folder.
    const problems = [...cacheProblems(builtDir), ...iconProblems(builtDir)];
    if (problems.length > 0) {
      throw new Error(`pages/${page.slug}/dist:\n  ${problems.join("\n  ")}`);
    }
    cpSync(builtDir, join(rootDist, page.slug), { recursive: true });
  }
  injectIntoEveryHtmlFile(rootDist, [buildMarker(liveSha)]);
  for (const page of pages) writeStub(rootDist, page.slug, liveSha);
  writeDraftsIndex(rootDist, [], liveSha);
  const problems = iconProblems(rootDist);
  if (problems.length > 0) throw new Error(`dist:\n  ${problems.join("\n  ")}`);
}

export interface PreviewEntry {
  preview: Preview;
  /** Built page from the preview artifact. Absent when there is none. */
  builtDir?: string;
}

export interface AddPreviewsOptions {
  /** Live site written by assemble. */
  rootDist: string;
  entries: PreviewEntry[];
  /** Slugs of live pages, whose stub must come back if their preview fails here. */
  liveSlugs: Set<string>;
  liveSha: string;
  /** Shown at the top of the /drafts/ index. */
  warning?: string;
}

function servePreview(targetDir: string, preview: Preview, builtDir: string): void {
  if (!existsSync(join(builtDir, "index.html"))) throw new Error("no index.html");
  const problems = cacheProblems(builtDir);
  if (problems.length > 0) throw new Error(problems.join("; "));
  rmSync(targetDir, { recursive: true, force: true });
  cpSync(builtDir, targetDir, { recursive: true });
  injectIntoEveryHtmlFile(targetDir, [NOINDEX_META, buildMarker(preview.headSha)]);
}

function writeStub(rootDist: string, slug: string, liveSha: string): void {
  writeHtml(join(rootDist, DRAFTS_DIR, slug, "index.html"), renderDraftStub(slug), [buildMarker(liveSha)]);
}

/**
 * Add previews to an assembled live site. The built pages come from pull request runs, so they
 * are untrusted: each one is checked and served on its own, and any failure lists that preview
 * as broken without affecting the rest. A working preview replaces whatever is at
 * drafts/<target>/; a failed one leaves the live page's stub there. Every preview HTML file gets
 * noindex and a build marker with the pull request head sha. Only drafts/ is written.
 */
export function addPreviews({ rootDist, entries, liveSlugs, liveSha, warning }: AddPreviewsOptions): Preview[] {
  const listed = entries.map(({ preview, builtDir }): Preview => {
    if (preview.status !== "ok" || builtDir === undefined) return markBroken(preview);
    const targetDir = join(rootDist, DRAFTS_DIR, preview.target);
    try {
      servePreview(targetDir, preview, builtDir);
      return preview;
    } catch (error) {
      // JSON keeps file names from the artifact on one line, so they cannot start a workflow command.
      console.log(`preview: #${preview.prNumber} ${preview.slug} not served: ${JSON.stringify(String(error))}`);
      rmSync(targetDir, { recursive: true, force: true });
      if (liveSlugs.has(preview.target)) writeStub(rootDist, preview.target, liveSha);
      return markBroken(preview);
    }
  });
  writeDraftsIndex(rootDist, listed, liveSha, warning);
  return listed;
}
