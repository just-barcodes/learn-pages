import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assignTargets,
  changedSlugs,
  eligiblePullRequests,
  fitsBudget,
  MAX_PREVIEW_BYTES,
  markBroken,
  newestArtifact,
  parseBuildReport,
  parsePreviews,
  planPreviews,
  previewableSlugs,
  previewStatus,
  type BuildSteps,
  type Preview,
  type PreviewArtifact,
  type PullRequest,
} from "./previews.ts";

test("finds the page folders a diff touches", () => {
  const files = [
    "pages/learn-cors/src/App.tsx",
    "pages/learn-cors/page.json",
    "pages/learn-new/index.html",
    "site/src/build.ts",
    "pages/README.md",
    "pnpm-lock.yaml",
    "",
  ];
  assert.deepEqual(changedSlugs(files), ["learn-cors", "learn-new"]);
});

const SHA = "0123456789abcdef0123456789abcdef01234567";

const pr = (number: number, fields: Partial<PullRequest> = {}): PullRequest => ({
  number,
  url: `https://github.com/o/r/pull/${number}`,
  headRefOid: SHA,
  isCrossRepository: false,
  author: { login: "sam" },
  ...fields,
});

const report = { headSha: SHA, pages: [{ slug: "learn-a", title: "A", status: "ok" as const }] };

const makePreview = (fields: Partial<Preview>): Preview => ({
  prNumber: 3,
  prUrl: "https://github.com/o/r/pull/3",
  headSha: SHA,
  slug: "learn-a",
  target: "learn-a",
  title: "A",
  kind: "new",
  status: "ok",
  ...fields,
});

test("previews only same-repository pull requests not opened by Dependabot", () => {
  const kept = eligiblePullRequests([
    pr(1),
    pr(2, { isCrossRepository: true }),
    pr(3, { author: { login: "app/dependabot" } }),
    pr(4, { author: null }),
    pr(5, { author: { login: "dependabot[bot]" } }),
    pr(6, { author: { login: "dependabot" } }),
  ]);
  assert.deepEqual(
    kept.map((p) => p.number),
    [1, 4],
  );
});

test("gives each slug its own folder when no two pull requests share one", () => {
  const targets = assignTargets(
    [
      { prNumber: 4, slugs: ["learn-a"] },
      { prNumber: 9, slugs: ["learn-b", "learn-c"] },
    ],
    [],
  );
  assert.deepEqual(Object.fromEntries(targets), {
    "4:learn-a": "learn-a",
    "9:learn-b": "learn-b",
    "9:learn-c": "learn-c",
  });
});

test("sends later pull requests on a shared slug to <slug>-pr<N>", () => {
  const targets = assignTargets(
    [
      { prNumber: 12, slugs: ["learn-a"] },
      { prNumber: 7, slugs: ["learn-a"] },
      { prNumber: 15, slugs: ["learn-a"] },
    ],
    [],
  );
  assert.equal(targets.get("7:learn-a"), "learn-a");
  assert.equal(targets.get("12:learn-a"), "learn-a-pr12");
  assert.equal(targets.get("15:learn-a"), "learn-a-pr15");
});

test("keeps a preview's folder while its pull request stays open", () => {
  // #7 had learn-a and has closed; #12 keeps learn-a-pr12 instead of moving to learn-a.
  const previous = [
    { prNumber: 7, slug: "learn-a", target: "learn-a" },
    { prNumber: 12, slug: "learn-a", target: "learn-a-pr12" },
  ];
  const targets = assignTargets([{ prNumber: 12, slugs: ["learn-a"] }], previous);
  assert.equal(targets.get("12:learn-a"), "learn-a-pr12");
});

test("a deployed preview keeps its folder even against an earlier pull request", () => {
  // #12 holds learn-a; #7 starts touching learn-a later and gets learn-a-pr7.
  const previous = [{ prNumber: 12, slug: "learn-a", target: "learn-a" }];
  const targets = assignTargets(
    [
      { prNumber: 7, slugs: ["learn-a"] },
      { prNumber: 12, slugs: ["learn-a"] },
    ],
    previous,
  );
  assert.equal(targets.get("12:learn-a"), "learn-a");
  assert.equal(targets.get("7:learn-a"), "learn-a-pr7");
});

test("a new pull request gets a slug that a closed preview freed", () => {
  const previous = [{ prNumber: 7, slug: "learn-a", target: "learn-a" }];
  const targets = assignTargets([{ prNumber: 20, slugs: ["learn-a"] }], previous);
  assert.equal(targets.get("20:learn-a"), "learn-a");
});

test("a new pull request takes the plain slug when its holder sits at <slug>-pr<N>", () => {
  const previous = [{ prNumber: 12, slug: "learn-a", target: "learn-a-pr12" }];
  const targets = assignTargets(
    [
      { prNumber: 12, slugs: ["learn-a"] },
      { prNumber: 20, slugs: ["learn-a"] },
    ],
    previous,
  );
  assert.equal(targets.get("12:learn-a"), "learn-a-pr12");
  assert.equal(targets.get("20:learn-a"), "learn-a");
});

const working: BuildSteps = {
  installSucceeded: true,
  buildSucceeded: true,
  hasIndex: true,
  cacheProblems: [],
  hasValidPageJson: true,
};

test("a preview works when every build step passed", () => {
  assert.equal(previewStatus(working), "ok");
});

test("a preview is broken when any build step failed", () => {
  const failures: Partial<BuildSteps>[] = [
    { installSucceeded: false },
    { buildSucceeded: false },
    { hasIndex: false },
    { cacheProblems: ["data.json is not content-hashed"] },
    { hasValidPageJson: false },
  ];
  for (const failure of failures) {
    assert.equal(previewStatus({ ...working, ...failure }), "broken", JSON.stringify(failure));
  }
});

test("reads a valid previews.json", () => {
  assert.deepEqual(parsePreviews([makePreview({})]), [makePreview({})]);
});

test("reads a previews.json with and without the build time", () => {
  const withTime = makePreview({ builtAt: "2026-12-13T14:05:22Z" });
  assert.deepEqual(parsePreviews([makePreview({}), withTime]), [makePreview({}), withTime]);
});

test("keeps an entry with an invalid build time, without the build time", () => {
  const invalid = ["2026-12-13 14:05", "2026-13-45T14:05:22Z", "2026-12-13T14:05:22+01:00", "<b>", "", 0, null];
  for (const builtAt of invalid) {
    assert.deepEqual(parsePreviews([{ ...makePreview({}), builtAt }]), [makePreview({})], JSON.stringify(builtAt));
  }
});

test("refuses a previews.json with an entry of the wrong shape or with an unsafe folder", () => {
  const good = {
    prNumber: 3,
    prUrl: "https://github.com/o/r/pull/3",
    headSha: SHA,
    slug: "learn-a",
    target: "learn-a-pr3",
    title: "A",
    kind: "new",
    status: "ok",
  };
  const bad = [
    { ...good, target: "../x" },
    { ...good, target: "index.html" },
    { ...good, target: "previews.json" },
    { ...good, slug: "../x" },
    { ...good, kind: "other" },
    { ...good, status: "unknown" },
    { ...good, prNumber: "3" },
    { ...good, headSha: "<b>" },
    { ...good, prUrl: "javascript:alert(1)" },
    null,
  ];
  for (const entry of bad) {
    assert.throws(() => parsePreviews([good, entry]), /entry 1 is not a valid preview/, JSON.stringify(entry));
  }
  assert.throws(() => parsePreviews({ not: "a list" }), /is not a list/);
});

test("accepts a build report for the expected head", () => {
  assert.deepEqual(parseBuildReport(report, SHA), report);
});

test("rejects a build report for another head", () => {
  assert.equal(parseBuildReport(report, "f".repeat(40)), null);
});

test("rejects a build report with a bad page", () => {
  const badPages = [
    [{ slug: "../x", title: "A", status: "ok" }],
    [{ slug: "learn-a", title: 1, status: "ok" }],
    [{ slug: "learn-a", title: "A", status: "fine" }],
    [report.pages[0], report.pages[0]],
  ];
  for (const pages of badPages) {
    assert.equal(parseBuildReport({ ...report, pages }, SHA), null, JSON.stringify(pages));
  }
});

test("rejects a build report that is not an object with a page list", () => {
  assert.equal(parseBuildReport("nope", SHA), null);
  assert.equal(parseBuildReport({ headSha: SHA, pages: {} }, SHA), null);
});

test("marks a preview broken and keeps the rest of it", () => {
  const builtAt = "2026-12-12T09:00:00Z";
  assert.deepEqual(markBroken(makePreview({ builtAt })), makePreview({ builtAt, status: "broken" }));
});

test("plans one preview per built page: changed if the page is live, new otherwise", () => {
  const pages = [
    { slug: "learn-live", title: "Live", status: "ok" as const },
    { slug: "learn-new", title: "New", status: "broken" as const },
  ];
  const previews = planPreviews([{ pr: pr(5), report: { headSha: SHA, pages } }], [], new Set(["learn-live"]));
  assert.deepEqual(previews, [
    makePreview({
      prNumber: 5,
      prUrl: pr(5).url,
      slug: "learn-live",
      target: "learn-live",
      title: "Live",
      kind: "changed",
    }),
    makePreview({
      prNumber: 5,
      prUrl: pr(5).url,
      slug: "learn-new",
      target: "learn-new",
      title: "New",
      status: "broken",
    }),
  ]);
});

const planWithTime = (builtAt: string | undefined) => planPreviews([{ pr: pr(5), report, builtAt }], [], new Set());
const plannedFields = { prNumber: 5, prUrl: pr(5).url, target: "learn-a" };

test("a planned preview carries the artifact's build time", () => {
  assert.deepEqual(planWithTime("2026-12-13T14:05:22Z"), [
    makePreview({ ...plannedFields, builtAt: "2026-12-13T14:05:22Z" }),
  ]);
});

test("a planned preview has no build time when the artifact has none or an invalid one", () => {
  for (const builtAt of [undefined, "not a time", "2026-12-13T14:05:22+01:00"]) {
    assert.deepEqual(planWithTime(builtAt), [makePreview(plannedFields)], String(builtAt));
  }
});

test("a pull request without a usable build keeps its deployed previews, as broken", () => {
  const held = makePreview({ prNumber: 3, target: "learn-a", builtAt: "2026-12-12T09:00:00Z" });
  const previews = planPreviews(
    [
      { pr: pr(3), report: null },
      { pr: pr(2), report },
    ],
    [held],
    new Set(),
  );
  assert.deepEqual(previews, [
    makePreview({ prNumber: 2, prUrl: pr(2).url, target: "learn-a-pr2" }),
    makePreview({ prNumber: 3, target: "learn-a", builtAt: "2026-12-12T09:00:00Z", status: "broken" }),
  ]);
});

test("keeps every deployed preview, as broken, when the open pull requests are unknown", () => {
  const held = makePreview({ prNumber: 9 });
  assert.deepEqual(planPreviews(null, [held], new Set()), [markBroken(held)]);
});

test("skips a <slug>-pr<N> folder that a page of that name already has", () => {
  // #5 has learn-a, #7 adds a page named learn-a-pr12, #12 changes learn-a.
  const targets = assignTargets(
    [
      { prNumber: 5, slugs: ["learn-a"] },
      { prNumber: 7, slugs: ["learn-a-pr12"] },
      { prNumber: 12, slugs: ["learn-a"] },
    ],
    [],
  );
  assert.equal(targets.get("7:learn-a-pr12"), "learn-a-pr12");
  assert.equal(targets.get("12:learn-a"), "learn-a-pr12-2");
});

const artifact = (id: number, fields: Partial<PreviewArtifact> = {}): PreviewArtifact => ({
  expired: false,
  size_in_bytes: 1000,
  created_at: `2026-12-0${id}T00:00:00Z`,
  workflow_run: { id, head_sha: SHA, repository_id: 1, head_repository_id: 1 },
  ...fields,
});

test("uses the newest artifact for the head", () => {
  assert.equal(newestArtifact([artifact(1), artifact(3), artifact(2)], SHA)?.workflow_run?.id, 3);
});

test("never uses an artifact of a fork run, an expired one, one without a run, or one for another head", () => {
  const unusable: Record<string, PreviewArtifact> = {
    fork: artifact(1, { workflow_run: { id: 1, head_sha: SHA, repository_id: 1, head_repository_id: 2 } }),
    expired: artifact(2, { expired: true }),
    "other head": artifact(3, {
      workflow_run: { id: 3, head_sha: "f".repeat(40), repository_id: 1, head_repository_id: 1 },
    }),
    "no run": artifact(4, { workflow_run: null }),
  };
  for (const [name, candidate] of Object.entries(unusable)) {
    assert.equal(newestArtifact([candidate], SHA), undefined, name);
  }
});

test("a preview fits up to the per-preview cap and what is left of the total", () => {
  assert.ok(fitsBudget(MAX_PREVIEW_BYTES, MAX_PREVIEW_BYTES * 10));
  assert.ok(!fitsBudget(MAX_PREVIEW_BYTES + 1, MAX_PREVIEW_BYTES * 10));
  assert.ok(fitsBudget(500, 500));
  assert.ok(!fitsBudget(501, 500));
});

test("a live page's stub is never taken by another page's preview folder", () => {
  // learn-a-pr12 is a live page; #12's preview of learn-a must not replace its stub.
  const targets = assignTargets(
    [
      { prNumber: 5, slugs: ["learn-a"] },
      { prNumber: 12, slugs: ["learn-a", "learn-a-pr12"] },
    ],
    [],
    new Set(["learn-a-pr12"]),
  );
  assert.equal(targets.get("12:learn-a-pr12"), "learn-a-pr12");
  assert.equal(targets.get("12:learn-a"), "learn-a-pr12-2");
});

test("only pages with a safe name and a page.json get a preview", () => {
  const files = ["pages/learn-a/x.ts", "pages/learn.v2/x.ts", "pages/gone/x.ts"];
  assert.deepEqual(
    previewableSlugs(files, (slug) => slug !== "gone"),
    ["learn-a"],
  );
});

test("drops the previews of pull requests that are no longer open", () => {
  const closed = makePreview({ prNumber: 9 });
  assert.deepEqual(planPreviews([{ pr: pr(3), report: null }], [closed], new Set()), []);
});
