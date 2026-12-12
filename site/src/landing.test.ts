import assert from "node:assert/strict";
import { test } from "node:test";
import { renderLanding } from "./landing.ts";
import { parseMeta, type PageMeta } from "./metadata.ts";

const page: PageMeta = {
  slug: "learn-example",
  title: "Example <b>",
  summary: "Shows a & b.",
  audience: "Developers",
  status: "live",
};

test("lists each page with a relative link and escaped text", () => {
  const html = renderLanding([page]);
  assert.match(html, /<a href="\.\/learn-example\/">Example &lt;b&gt;<\/a>/);
  assert.match(html, /Shows a &amp; b\./);
  assert.match(html, /For: Developers/);
  assert.doesNotMatch(html, /class="status"/);
});

test("marks draft pages", () => {
  const html = renderLanding([{ ...page, status: "draft" }]);
  assert.match(html, /<span class="status">draft<\/span>/);
});

test("rejects metadata with a missing field or an unknown status", () => {
  const valid = { title: "T", summary: "S", audience: "A", status: "live" };
  assert.equal(parseMeta("x", valid).slug, "x");
  assert.throws(() => parseMeta("x", { ...valid, summary: "" }), /"summary"/);
  assert.throws(() => parseMeta("x", { ...valid, status: "done" }), /"status"/);
});
