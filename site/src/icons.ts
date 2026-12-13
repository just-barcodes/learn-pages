import { readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { filesUnder } from "./hashed.ts";

/** Value of an attribute in one tag, quoted or not, or undefined if absent. */
function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag);
  return match === null ? undefined : (match[1] ?? match[2] ?? match[3]);
}

/** href of every <link> whose rel has the token "icon", in document order. */
export function iconHrefs(html: string): string[] {
  return [...html.matchAll(/<link\b[^>]*>/gi)]
    .map(([tag]) => tag)
    .filter((tag) => (attribute(tag, "rel") ?? "").toLowerCase().split(/\s+/).includes("icon"))
    .map((tag) => attribute(tag, "href") ?? "");
}

/** Whether href, relative to htmlFile, names a regular file under dir. */
function resolvesToFile(dir: string, htmlFile: string, href: string): boolean {
  const hrefPath = href.split(/[?#]/)[0];
  if (hrefPath === "" || /^([a-z][a-z0-9+.-]*:|\/)/i.test(hrefPath)) return false;
  const target = posix.normalize(posix.join(posix.dirname(htmlFile), hrefPath));
  if (target.startsWith("../")) return false;
  try {
    return statSync(join(dir, target)).isFile();
  } catch {
    return false;
  }
}

/**
 * HTML files under dir without an icon link, and every icon link that does not resolve to a
 * file under dir, relative to its HTML file. Paths are reported relative to dir.
 */
export function iconProblems(dir: string): string[] {
  return filesUnder(dir)
    .filter((file) => file.endsWith(".html"))
    .flatMap((htmlFile) => {
      const hrefs = iconHrefs(readFileSync(join(dir, htmlFile), "utf8"));
      if (hrefs.length === 0) return [`${htmlFile} has no <link rel="icon">`];
      return hrefs
        .filter((href) => !resolvesToFile(dir, htmlFile, href))
        .map((href) => `${htmlFile} links icon ${JSON.stringify(href)}, which is not a file in the output`);
    });
}
