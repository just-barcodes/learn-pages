import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { filesUnder } from "./hashed.ts";
import { addPreviews, assemble } from "./output.ts";
import type { Preview } from "./previews.ts";

const LIVE_SHA = "0123456789abcdef0123456789abcdef01234567";
const PR_SHA = "fedcba9876543210fedcba9876543210fedcba98";
const HASHED_JS = "index-DCXZfL1q.js";
const PAGE_HTML = `<!doctype html>
<html>
  <head>
    <link rel="icon" href="./favicon.svg" />
    <script type="module" src="./assets/${HASHED_JS}"></script>
  </head>
  <body></body>
</html>
`;
const LIVE_SLUGS = new Set(["learn-live", "learn-other"]);
const NOINDEX = /<meta name="robots" content="noindex, nofollow" \/>/;
const marker = (sha: string) => `<meta name="build" content="${sha}" />`;

function makePreview(fields: Partial<Preview>): Preview {
  return {
    prNumber: 5,
    prUrl: "https://github.com/o/r/pull/5",
    headSha: PR_SHA,
    slug: "learn-live",
    target: "learn-live",
    title: "Changed",
    kind: "changed",
    status: "ok",
    ...fields,
  };
}

function writeFile(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function writeBuiltPage(dir: string): void {
  writeFile(join(dir, "index.html"), PAGE_HTML);
  writeFile(join(dir, "assets", HASHED_JS), "");
  writeFile(join(dir, "favicon.svg"), "<svg/>");
}

/** A temp repository with two built live pages, assembled into dist/. Removed after the test. */
function assembledSite(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "learn-pages-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pagesDir = join(root, "pages");
  for (const slug of ["learn-live", "learn-other"]) writeBuiltPage(join(pagesDir, slug, "dist"));
  writeFile(
    join(root, "site-dist", "index.html"),
    `<html><head><link rel="icon" href="./favicon.svg"></head><body></body></html>`,
  );
  writeFile(join(root, "site-dist", "favicon.svg"), "<svg/>");
  const rootDist = join(root, "dist");
  const options = {
    pages: ["learn-live", "learn-other"].map((slug) => ({ slug, title: slug, summary: "S", audience: "A" })),
    pagesDir,
    siteDist: join(root, "site-dist"),
    rootDist,
    liveSha: LIVE_SHA,
  };
  const previewsDir = join(root, "previews-dist");
  return {
    options,
    rootDist,
    previewsDir,
    read: (...parts: string[]) => readFileSync(join(rootDist, ...parts), "utf8"),
    exists: (...parts: string[]) => existsSync(join(rootDist, ...parts)),
    /** Run addPreviews with a built folder for every preview whose status is ok. */
    addPreviews: (previews: Preview[], warning?: string) => {
      const entries = previews.map((preview) => {
        if (preview.status !== "ok") return { preview };
        const dir = join(previewsDir, String(preview.prNumber), preview.slug);
        writeBuiltPage(dir);
        return { preview, builtDir: dir };
      });
      return addPreviews({ rootDist, entries, liveSlugs: LIVE_SLUGS, liveSha: LIVE_SHA, warning });
    },
  };
}

test("serves live pages at <slug>/ with hashed assets and without noindex", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  assert.ok(site.exists("learn-live", "assets", HASHED_JS));
  assert.doesNotMatch(site.read("learn-live", "index.html"), NOINDEX);
  assert.doesNotMatch(site.read("index.html"), NOINDEX);
});

test("disallows drafts/ in robots.txt", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  assert.match(site.read("robots.txt"), /^Disallow: \/drafts\/$/m);
});

test("without previews, every live slug has a stub under drafts/ and the index is empty", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  assert.match(site.read("drafts", "learn-live", "index.html"), /url=\.\.\/\.\.\/learn-live\//);
  assert.match(site.read("drafts", "learn-other", "index.html"), /url=\.\.\/\.\.\/learn-other\//);
  assert.match(site.read("drafts", "index.html"), /No open previews/);
  assert.deepEqual(JSON.parse(site.read("drafts", "previews.json")), []);
});

test("refuses a live page that was not built", (t) => {
  const site = assembledSite(t);
  rmSync(join(site.options.pagesDir, "learn-live", "dist", "index.html"));
  assert.throws(() => assemble(site.options), /pages\/learn-live\/dist\/index\.html is missing/);
});

test("refuses a live page with a file that is not content-hashed", (t) => {
  const site = assembledSite(t);
  writeFile(join(site.options.pagesDir, "learn-live", "dist", "data", "tables.json"), "{}");
  assert.throws(() => assemble(site.options), /data\/tables\.json is not content-hashed/);
});

test("refuses a live page whose icon link does not resolve", (t) => {
  const site = assembledSite(t);
  rmSync(join(site.options.pagesDir, "learn-live", "dist", "favicon.svg"));
  assert.throws(
    () => assemble(site.options),
    /pages\/learn-live\/dist:\n {2}index\.html links icon "\.\/favicon\.svg"/,
  );
});

test("refuses a live page whose icon link leaves its own folder", (t) => {
  const site = assembledSite(t);
  const index = join(site.options.pagesDir, "learn-live", "dist", "index.html");
  writeFile(index, PAGE_HTML.replace("./favicon.svg", "../favicon.svg"));
  writeFile(join(site.options.pagesDir, "learn-live", "favicon.svg"), "<svg/>");
  assert.throws(
    () => assemble(site.options),
    /pages\/learn-live\/dist:\n {2}index\.html links icon "\.\.\/favicon\.svg"/,
  );
});

test("refuses a site whose root favicon is missing, which the landing page and drafts/ link", (t) => {
  const site = assembledSite(t);
  rmSync(join(site.options.siteDist, "favicon.svg"));
  assert.throws(
    () => assemble(site.options),
    (error: Error) => {
      assert.match(error.message, /^dist:\n/);
      assert.match(error.message, /^ {2}index\.html links icon "\.\/favicon\.svg"/m);
      assert.match(error.message, /^ {2}drafts\/index\.html links icon "\.\.\/favicon\.svg"/m);
      assert.match(error.message, /^ {2}drafts\/learn-live\/index\.html links icon "\.\.\/\.\.\/favicon\.svg"/m);
      return true;
    },
  );
});

test("serves a new page's preview at drafts/<target>/ with noindex and the pull request sha", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  const preview = makePreview({ slug: "learn-new", target: "learn-new", kind: "new" });
  site.addPreviews([preview]);
  const html = site.read("drafts", "learn-new", "index.html");
  assert.match(html, NOINDEX);
  assert.ok(html.includes(marker(PR_SHA)));
  assert.ok(!html.includes(marker(LIVE_SHA)));
  assert.ok(!site.exists("learn-new"), "a preview is never served at the root");
  assert.deepEqual(JSON.parse(site.read("drafts", "previews.json")), [preview]);
  assert.match(site.read("drafts", "index.html"), /\.\/learn-new\/\?v=fedcba9/);
});

test("a warning is shown in the drafts index and the previews are still served", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  site.addPreviews([makePreview({})], "Folders moved.");
  assert.match(site.read("drafts", "index.html"), /<strong>Warning:<\/strong> Folders moved\./);
  assert.ok(site.read("drafts", "learn-live", "index.html").includes(marker(PR_SHA)));
});

test("a preview of a live page replaces its stub; other live pages keep theirs", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  site.addPreviews([makePreview({})]);
  const html = site.read("drafts", "learn-live", "index.html");
  assert.doesNotMatch(html, /http-equiv="refresh"/);
  assert.match(html, NOINDEX);
  assert.ok(html.includes(marker(PR_SHA)));
  assert.match(site.read("drafts", "learn-other", "index.html"), /http-equiv="refresh"/);
});

test("a broken preview is listed but not served, and a live slug keeps its stub", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  site.addPreviews([
    makePreview({ status: "broken" }),
    makePreview({ slug: "learn-new", target: "learn-new", status: "broken" }),
  ]);
  assert.match(site.read("drafts", "learn-live", "index.html"), /http-equiv="refresh"/);
  assert.ok(!site.exists("drafts", "learn-new"));
  assert.equal(site.read("drafts", "index.html").split("not available").length - 1, 2);
});

test("a preview without a built folder is listed as broken", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  const preview = makePreview({ slug: "learn-new", target: "learn-new" });
  addPreviews({ rootDist: site.rootDist, entries: [{ preview }], liveSlugs: LIVE_SLUGS, liveSha: LIVE_SHA });
  assert.ok(!site.exists("drafts", "learn-new"));
  assert.equal(JSON.parse(site.read("drafts", "previews.json"))[0].status, "broken");
});

/** Add one untrusted preview of the live page learn-live from a folder the test filled. */
function addUntrustedPreview(site: ReturnType<typeof assembledSite>, fill: (dir: string) => void): Preview[] {
  const dir = join(site.previewsDir, "untrusted");
  fill(dir);
  return addPreviews({
    rootDist: site.rootDist,
    entries: [{ preview: makePreview({}), builtDir: dir }],
    liveSlugs: LIVE_SLUGS,
    liveSha: LIVE_SHA,
  });
}

const untrustedPreviews: Record<string, (dir: string) => void> = {
  "no </head>, so noindex cannot be added": (dir) => writeFile(join(dir, "index.html"), "<html>no head end</html>"),
  "no index.html": (dir) => writeFile(join(dir, "assets", HASHED_JS), ""),
  "a file that is not content-hashed": (dir) => {
    writeBuiltPage(dir);
    writeFile(join(dir, "data.json"), "{}");
  },
  "a nested page without </head>": (dir) => {
    writeBuiltPage(dir);
    writeFile(join(dir, "docs", "about.html"), "<html>no head end</html>");
  },
  "a symlink": (dir) => {
    writeBuiltPage(dir);
    symlinkSync("/etc/passwd", join(dir, "assets", "linked-DCXZfL1q.js"));
  },
};

for (const [problem, fill] of Object.entries(untrustedPreviews)) {
  test(`an untrusted preview with ${problem} is broken and the live page keeps its stub`, (t) => {
    const site = assembledSite(t);
    assemble(site.options);
    const listed = addUntrustedPreview(site, fill);
    assert.equal(listed[0].status, "broken");
    assert.match(site.read("drafts", "learn-live", "index.html"), /http-equiv="refresh"/);
    assert.deepEqual(filesUnder(join(site.rootDist, "drafts", "learn-live")), ["index.html"]);
  });
}

test("every HTML file of a preview gets noindex and the pull request sha, nested ones too", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  const listed = addUntrustedPreview(site, (dir) => {
    writeBuiltPage(dir);
    writeFile(join(dir, "docs", "about.html"), PAGE_HTML);
  });
  assert.equal(listed[0].status, "ok");
  const nested = site.read("drafts", "learn-live", "docs", "about.html");
  assert.match(nested, NOINDEX);
  assert.ok(nested.includes(marker(PR_SHA)));
});

test("a preview that cannot be served spares the other previews", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  const bad = join(site.previewsDir, "bad");
  writeFile(join(bad, "index.html"), "<html>no head end</html>");
  const good = join(site.previewsDir, "good");
  writeBuiltPage(good);
  const listed = addPreviews({
    rootDist: site.rootDist,
    entries: [
      { preview: makePreview({ slug: "learn-new", target: "learn-new" }), builtDir: bad },
      { preview: makePreview({ slug: "learn-other", target: "learn-other-pr5" }), builtDir: good },
    ],
    liveSlugs: LIVE_SLUGS,
    liveSha: LIVE_SHA,
  });
  assert.deepEqual(
    listed.map((p) => p.status),
    ["broken", "ok"],
  );
  assert.ok(!site.exists("drafts", "learn-new"));
  assert.match(site.read("drafts", "learn-other-pr5", "index.html"), NOINDEX);
});

test("writes exactly one build marker per HTML file: the pull request sha in previews, main's elsewhere", (t) => {
  const site = assembledSite(t);
  assemble(site.options);
  site.addPreviews([makePreview({ target: "learn-live-pr5" })]);
  const expected: Record<string, string> = {
    "index.html": LIVE_SHA,
    "learn-live/index.html": LIVE_SHA,
    "learn-other/index.html": LIVE_SHA,
    "drafts/index.html": LIVE_SHA,
    "drafts/learn-live/index.html": LIVE_SHA,
    "drafts/learn-other/index.html": LIVE_SHA,
    "drafts/learn-live-pr5/index.html": PR_SHA,
  };
  const htmlFiles = filesUnder(site.rootDist).filter((f) => f.endsWith(".html"));
  assert.deepEqual(htmlFiles.sort(), Object.keys(expected).sort());
  for (const [file, sha] of Object.entries(expected)) {
    const html = site.read(file);
    assert.equal(html.split('<meta name="build"').length - 1, 1, file);
    assert.ok(html.includes(marker(sha)), file);
  }
});
