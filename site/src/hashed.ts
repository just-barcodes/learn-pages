import { readdirSync, readFileSync, type Dirent } from "node:fs";
import { join, posix, relative, sep } from "node:path";

// Vite names emitted files `<name>-<8-character hash>.<ext>`. The check is on the name only.
const HASHED_FILE_NAME = /-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$/;
const FAVICON_FILE_NAME = /^favicon\.[a-z]+$/;

/** Whether a file name may be cached for hours: content-hashed, or a favicon. */
export function isCacheSafe(path: string): boolean {
  const name = posix.basename(path);
  return HASHED_FILE_NAME.test(name) || FAVICON_FILE_NAME.test(name);
}

function entriesUnder(dir: string, keep: (entry: Dirent) => boolean): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(keep)
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"));
}

/** Every regular file under dir, as a relative path with forward slashes. */
export function filesUnder(dir: string): string[] {
  return entriesUnder(dir, (entry) => entry.isFile());
}

/**
 * Local references (src, href, poster, srcset) in an HTML document, without query string or
 * fragment. Quoted and unquoted attribute values.
 */
export function localReferences(html: string): string[] {
  return [...html.matchAll(/\s(src|href|poster|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)]
    .map(([, attribute, double, single, bare]) => [attribute, double ?? single ?? bare])
    .flatMap(([attribute, value]) =>
      attribute.toLowerCase() === "srcset"
        ? value.split(",").map((candidate) => candidate.trim().split(/\s+/)[0])
        : [value],
    )
    .map((ref) => ref.split(/[?#]/)[0])
    .filter((ref) => ref !== "" && !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(ref));
}

function referenceProblems(htmlFile: string, ref: string): string[] {
  if (ref.startsWith("/")) {
    return [`${htmlFile} references ${ref} by absolute path; use a relative path`];
  }
  const isFolder = ref.endsWith("/") || /(^|\/)\.\.?$/.test(ref);
  if (isFolder || ref.endsWith(".html") || isCacheSafe(ref)) return [];
  return [`${htmlFile} references ${ref}, which is not content-hashed`];
}

/**
 * Problems that would let a stale file be served from cache, for one built page folder:
 * a non-HTML file that is not content-hashed, or an HTML reference to one. Also any entry that
 * is neither a file nor a folder, such as a symlink, which a cached copy cannot follow safely.
 */
export function cacheProblems(dir: string): string[] {
  const irregularEntryProblems = entriesUnder(dir, (entry) => !entry.isFile() && !entry.isDirectory()).map(
    (entry) => `${entry} is not a regular file`,
  );
  const files = filesUnder(dir);
  const unhashedFileProblems = files
    .filter((file) => !file.endsWith(".html") && !isCacheSafe(file))
    .map((file) => `${file} is not content-hashed`);
  const unhashedReferenceProblems = files
    .filter((file) => file.endsWith(".html"))
    .flatMap((htmlFile) =>
      localReferences(readFileSync(join(dir, htmlFile), "utf8")).flatMap((ref) =>
        referenceProblems(htmlFile, ref),
      ),
    );
  return [...irregularEntryProblems, ...unhashedFileProblems, ...unhashedReferenceProblems];
}
