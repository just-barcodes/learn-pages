// Assembles the deployable output: landing page at the root, each built page in its folder.
// Run after every workspace has been built.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { readPages } from "./metadata.ts";
import { pagesDir, rootDist, siteDist } from "./paths.ts";

rmSync(rootDist, { recursive: true, force: true });
mkdirSync(rootDist, { recursive: true });
cpSync(siteDist, rootDist, { recursive: true });

for (const { slug } of readPages(pagesDir)) {
  const built = join(pagesDir, slug, "dist");
  if (!existsSync(join(built, "index.html"))) {
    throw new Error(`pages/${slug}/dist/index.html is missing; build the page first`);
  }
  cpSync(built, join(rootDist, slug), { recursive: true });
  console.log(`assemble: /${slug}/`);
}
