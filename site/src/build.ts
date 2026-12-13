// Generates the landing page from every pages/<name>/page.json and copies the favicon next to it.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderLanding } from "./landing.ts";
import { readPages } from "./metadata.ts";
import { faviconSource, pagesDir, siteDist } from "./paths.ts";

const pages = readPages(pagesDir);
mkdirSync(siteDist, { recursive: true });
writeFileSync(join(siteDist, "index.html"), renderLanding(pages));
// At the site root too, where browsers look for it by default.
copyFileSync(faviconSource, join(siteDist, "favicon.svg"));
console.log(`site: landing page lists ${pages.length} page(s)`);
