import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readPages } from "./metadata.ts";
import { faviconSource, pagesDir } from "./paths.ts";

// Each page ships its own copy so it works alone (vite dev, previews); site/favicon.svg is the source.
test("every page ships the site favicon unchanged", () => {
  const source = readFileSync(faviconSource, "utf8");
  for (const { slug } of readPages(pagesDir)) {
    assert.equal(readFileSync(join(pagesDir, slug, "public", "favicon.svg"), "utf8"), source, `pages/${slug}`);
  }
});
