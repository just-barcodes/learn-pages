import assert from "node:assert/strict";
import { test } from "node:test";
import { injectHead, renderDraftsIndex, renderDraftStub } from "./html.ts";
import type { Preview } from "./previews.ts";

const NOINDEX = /<meta name="robots" content="noindex, nofollow" \/>/;

const preview: Preview = {
  prNumber: 42,
  prUrl: "https://github.com/just-barcodes/learn-pages/pull/42",
  headSha: "abcdef0123456789abcdef0123456789abcdef01",
  slug: "learn-x",
  target: "learn-x-pr42",
  title: "X <y>",
  kind: "changed",
  status: "ok",
};

test("injects tags before </head> in any letter case", () => {
  assert.equal(injectHead("<head></head>", ["<x/>"]), "<head><x/>\n</head>");
  assert.equal(injectHead("<HEAD></HEAD>", ["<x/>"]), "<HEAD><x/>\n</HEAD>");
});

test("refuses a document without </head>", () => {
  assert.throws(() => injectHead("<html></html>", ["<x/>"]), /no <\/head>/);
});

test("the stub forwards to the live page by relative URL and is noindex", () => {
  const html = renderDraftStub("learn-cors");
  assert.match(html, NOINDEX);
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\.\.\/\.\.\/learn-cors\/" \/>/);
  assert.match(html, /<a href="\.\.\/\.\.\/learn-cors\/">/);
});

test("the index lists title, slug, kind, pull request, head sha and a cache-busting link", () => {
  const html = renderDraftsIndex([preview]);
  assert.match(html, NOINDEX);
  assert.match(html, /<td>X &lt;y&gt;<\/td>/);
  assert.match(html, /<code>learn-x<\/code>/);
  assert.match(html, /<td>changed<\/td>/);
  assert.match(html, /<a href="https:\/\/github.com\/just-barcodes\/learn-pages\/pull\/42">#42<\/a>/);
  assert.match(html, /<code>abcdef0<\/code>/);
  assert.match(html, /<a href="\.\/learn-x-pr42\/\?v=abcdef0">learn-x-pr42\/<\/a>/);
});

test("the index marks a broken preview and links nothing for it", () => {
  const html = renderDraftsIndex([{ ...preview, status: "broken" }]);
  assert.match(html, /not available/);
  assert.doesNotMatch(html, /\?v=/);
});

test("the index says so when there are no previews", () => {
  const html = renderDraftsIndex([]);
  assert.match(html, /No open previews/);
  assert.doesNotMatch(html, /<table>/);
});

test("the index shows a warning, escaped, above the list", () => {
  const html = renderDraftsIndex([preview], "URLs <moved>");
  assert.match(html, /<p role="alert"><strong>Warning:<\/strong> URLs &lt;moved&gt;<\/p>\n    <table>/);
  assert.doesNotMatch(renderDraftsIndex([preview]), /Warning/);
});

test("the index does not claim there are no previews when it shows a warning", () => {
  const html = renderDraftsIndex([], "Nothing could be read.");
  assert.match(html, /Nothing could be read\./);
  assert.doesNotMatch(html, /No open previews/);
});
