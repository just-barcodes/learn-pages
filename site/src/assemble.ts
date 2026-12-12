// Assembles the live site into dist/. Run after every workspace has been built.
// The deploy workflow then runs add-previews.ts to add previews of open pull requests.
import { readPages } from "./metadata.ts";
import { assemble } from "./output.ts";
import { pagesDir, rootDist, siteDist } from "./paths.ts";
import { currentCommit } from "./sha.ts";

const pages = readPages(pagesDir);
assemble({ pages, pagesDir, siteDist, rootDist, liveSha: currentCommit() });
for (const { slug } of pages) console.log(`assemble: /${slug}/`);
