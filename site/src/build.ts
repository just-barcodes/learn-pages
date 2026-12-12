// Generates the landing page from every pages/<name>/page.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderLanding } from "./landing.ts";
import { readPages } from "./metadata.ts";
import { pagesDir, siteDist } from "./paths.ts";

const pages = readPages(pagesDir);
mkdirSync(siteDist, { recursive: true });
writeFileSync(join(siteDist, "index.html"), renderLanding(pages));
console.log(`site: landing page lists ${pages.length} page(s)`);
