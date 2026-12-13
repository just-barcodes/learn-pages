import assert from "node:assert/strict";
import { test } from "node:test";
import { renderLanding } from "./landing.ts";
import { parseMeta, type PageMeta } from "./metadata.ts";

const page: PageMeta = {
  slug: "learn-example",
  title: "Example <b>",
  summary: "Shows a & b.",
  audience: "Developers",
};
const validMeta = { title: "T", summary: "S", audience: "A" };

test("lists each page with a relative link and escaped text", () => {
  const html = renderLanding([page]);
  assert.match(html, /<a href="\.\/learn-example\/">Example &lt;b&gt;<\/a>/);
  assert.match(html, /Shows a &amp; b\./);
  assert.match(html, /For: Developers/);
});

test("links the site favicon relative to the landing page", () => {
  assert.match(renderLanding([page]), /<link rel="icon" type="image\/svg\+xml" href="\.\/favicon\.svg" \/>/);
});

test("does not link the preview index", () => {
  assert.doesNotMatch(renderLanding([page]), /drafts/);
});

test("accepts valid metadata and rejects a missing field", () => {
  assert.equal(parseMeta("x", validMeta).slug, "x");
  assert.throws(() => parseMeta("x", { ...validMeta, summary: "" }), /"summary"/);
});

test("rejects the reserved page name drafts", () => {
  assert.throws(() => parseMeta("drafts", validMeta), /reserved/);
});

test("rejects a page name that cannot be a folder under drafts/", () => {
  assert.throws(() => parseMeta("learn.v2", validMeta), /letters, digits/);
});

test("rejects the removed status field", () => {
  assert.throws(() => parseMeta("x", { ...validMeta, status: "draft" }), /"status" was removed/);
});
