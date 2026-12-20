// Writes the page at the site root, which forwards to the list of learning topics, and copies the favicon next to it.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderLanding } from "./landing.ts";
import { faviconSource, siteDist } from "./paths.ts";

mkdirSync(siteDist, { recursive: true });
writeFileSync(join(siteDist, "index.html"), renderLanding());
// At the site root too, where browsers look for it by default.
copyFileSync(faviconSource, join(siteDist, "favicon.svg"));
console.log("site: root page forwards to the list of learning topics");
