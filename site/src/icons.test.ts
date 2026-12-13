import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { iconHrefs, iconProblems } from "./icons.ts";

function siteWith(t: TestContext, files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "learn-pages-icons-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

const page = (head: string) => `<html><head>${head}</head><body></body></html>`;

test("finds icon links by rel token, with any quoting", () => {
  const html = page(
    `<link rel="stylesheet" href="a.css"><link rel="shortcut icon" href='./a.ico'><link href=./b.svg rel=icon>`,
  );
  assert.deepEqual(iconHrefs(html), ["./a.ico", "./b.svg"]);
});

test("ignores other rel values that contain icon", () => {
  const html = page(`<link rel="apple-touch-icon" href="./a.png"><link rel=stylesheet href=./icon.css>`);
  assert.deepEqual(iconHrefs(html), []);
});

test("accepts icon links that resolve relative to each HTML file", (t) => {
  const dir = siteWith(t, {
    "index.html": page(`<link rel="icon" href="./favicon.svg">`),
    "favicon.svg": "<svg/>",
    "learn-x/index.html": page(`<link rel="icon" href="./assets/favicon-AbCd1234.svg?v=1">`),
    "learn-x/assets/favicon-AbCd1234.svg": "<svg/>",
    "drafts/learn-x/index.html": page(`<link rel="icon" href="../../favicon.svg">`),
  });
  assert.deepEqual(iconProblems(dir), []);
});

test("reports a missing link and a link to a missing file", (t) => {
  const dir = siteWith(t, {
    "index.html": page(""),
    "a/index.html": page(`<link rel="icon" href="./favicon.svg">`),
    "b/index.html": page(`<link rel="icon" href="./assets">`),
    "b/assets/x.svg": "<svg/>",
  });
  assert.deepEqual(iconProblems(dir).sort(), [
    'a/index.html links icon "./favicon.svg", which is not a file in the output',
    'b/index.html links icon "./assets", which is not a file in the output',
    'index.html has no <link rel="icon">',
  ]);
});

test("rejects absolute, external and escaping links even when the file exists", (t) => {
  // The site is site/; favicon.svg exists at every place these links could resolve to.
  const root = siteWith(t, {
    "favicon.svg": "<svg/>",
    "site/favicon.svg": "<svg/>",
    "site/a/favicon.svg": "<svg/>",
    "site/a/index.html": page(`<link rel="icon" href="/favicon.svg">`),
    "site/b/index.html": page(`<link rel="icon" href="../../favicon.svg">`),
    "site/c/index.html": page(`<link rel="icon" href="https://example.com/favicon.svg">`),
    "site/c/https:/example.com/favicon.svg": "<svg/>",
  });
  assert.deepEqual(iconProblems(join(root, "site")).sort(), [
    'a/index.html links icon "/favicon.svg", which is not a file in the output',
    'b/index.html links icon "../../favicon.svg", which is not a file in the output',
    'c/index.html links icon "https://example.com/favicon.svg", which is not a file in the output',
  ]);
});
