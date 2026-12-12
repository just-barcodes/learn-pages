import { join } from "node:path";

export const repoRoot = join(import.meta.dirname, "..", "..");
export const pagesDir = join(repoRoot, "pages");
/** Output of the site build: the landing page only. */
export const siteDist = join(repoRoot, "site", "dist");
/** Assembled output that gets deployed: landing page plus every page in its folder. */
export const rootDist = join(repoRoot, "dist");
/** Output of the preview build: report.json plus pages/<slug>/ for each working page. */
export const previewsDist = join(repoRoot, "previews-dist");
