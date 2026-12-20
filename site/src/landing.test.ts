import assert from "node:assert/strict";
import { test } from "node:test";
import { renderLanding } from "./landing.ts";
import { parseMeta } from "./metadata.ts";

const validMeta = { title: "T", summary: "S", audience: "A" };

// The target as a literal, so a wrong HUB_URL fails here.
const HUB = "https://rupprechter.ch/learnings/";

function assertIncludes(html: string, fragment: string): void {
  assert.ok(html.includes(fragment), `missing ${fragment} in:\n${html}`);
}

test("forwards with location.replace", () => {
  assertIncludes(renderLanding(), `location.replace("${HUB}");`);
});

test("forwards with a meta refresh when scripts are off", () => {
  assertIncludes(renderLanding(), `<noscript><meta http-equiv="refresh" content="0; url=${HUB}" /></noscript>`);
});

test("declares the target as canonical", () => {
  assertIncludes(renderLanding(), `<link rel="canonical" href="${HUB}" />`);
});

test("links the target in the page body", () => {
  assertIncludes(renderLanding(), `<p>Moved to <a href="${HUB}">rupprechter.ch/learnings</a></p>`);
});

test("links the site favicon relative to the root page", () => {
  assertIncludes(renderLanding(), `<link rel="icon" type="image/svg+xml" href="./favicon.svg" />`);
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
