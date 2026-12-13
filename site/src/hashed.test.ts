import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { cacheProblems, isCacheSafe, localReferences } from "./hashed.ts";

test("reports unhashed files, and HTML references to unhashed files or absolute paths", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hashed-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "data"));
  writeFileSync(join(dir, "data", "tables.json"), "{}");
  writeFileSync(
    join(dir, "index.html"),
    `<img src="./photo.png?v=1"><link href="/assets/index-DCXZfL1q.css"><script src="./assets/index-DCXZfL1q.js">`,
  );
  assert.deepEqual(cacheProblems(dir).sort(), [
    "data/tables.json is not content-hashed",
    "index.html references ./photo.png, which is not content-hashed",
    "index.html references /assets/index-DCXZfL1q.css by absolute path; use a relative path",
  ]);
});

test("reads src, href, poster and every srcset candidate", () => {
  const html = `<video poster="./p.png"></video><img srcset="./a-DCXZfL1q.png 1x, ./b.png 2x" src="./c.png">`;
  assert.deepEqual(localReferences(html), ["./p.png", "./a-DCXZfL1q.png", "./b.png", "./c.png"]);
});

test("reads unquoted attribute values", () => {
  assert.deepEqual(localReferences(`<img src=./photo.png><link rel=icon href=/favicon.svg>`), [
    "./photo.png",
    "/favicon.svg",
  ]);
});

test("allows references to pages and folders", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hashed-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    join(dir, "index.html"),
    `<a href="./other/"></a><a href="about.html"></a><a href=".."></a><a href="."></a>`,
  );
  assert.deepEqual(cacheProblems(dir), []);
});

test("reports a symlink", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hashed-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  symlinkSync("/etc/passwd", join(dir, "x-DCXZfL1q.js"));
  assert.deepEqual(cacheProblems(dir), ["x-DCXZfL1q.js is not a regular file"]);
});

test("ignores external, data and fragment references", () => {
  const html = `<a href="#x"> <img src="data:image/png;base64,AA"> <a href="//cdn.dev/x"> <a href="https://x.dev/a.png">`;
  assert.deepEqual(localReferences(html), []);
});

test("treats Vite-hashed names and favicons as cache-safe", () => {
  for (const name of ["index-DCXZfL1q.js", "assets/x-AbCd_-12.css", "favicon.svg"]) {
    assert.ok(isCacheSafe(name), name);
  }
});

test("treats other names as unsafe", () => {
  for (const name of ["tables.json", "app-1234567.js", "app-123456789.js", "logo.png"]) {
    assert.ok(!isCacheSafe(name), name);
  }
});

test("known limits, to tighten when needed: the check is on the name only", () => {
  // A dash plus 8 characters passes; a source map after the hash does not.
  assert.ok(isCacheSafe("photo-original.png"));
  assert.ok(!isCacheSafe("index-DCXZfL1q.js.map"));
});
