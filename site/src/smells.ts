import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { filesUnder } from "./hashed.ts";

// Emoji drawn as emoji by default, forced to emoji with variation selector 16 (U+FE0F), or
// keycaps (0-9, # or *, then U+20E3). Text symbols such as ✓, ✗, → and © pass. The U+FE0F form
// comes first so that a reported match keeps its selector.
const EMOJI = /\p{Extended_Pictographic}\uFE0F|\p{Emoji_Presentation}|[0-9#*]\uFE0F?\u20E3/gu;

// The hype words of the smells list in docs/design-guide.md, with their inflections.
const BANNED_WORDS =
  /\b(?:elevat(?:e|es|ed|ing)|unleash(?:es|ed|ing)?|supercharg(?:e|es|ed|ing)|seamless(?:ly)?|empower(?:s|ed|ing)?|cutting[- ]edge|game[- ]chang(?:er|ers|ing))\b/gi;

const SOURCE_FILE = /\.(?:html|css|json|md|js|jsx|ts|tsx)$/;
const TEST_FILE = /\.(?:test|spec)\.[a-z]+$/;
const PAGES_DIR = "pages";
const SOURCE_DIR = "src";

export interface Smell {
  /** Path relative to the repository root, with forward slashes. */
  file: string;
  line: number;
  kind: "emoji" | "word";
  /** The matched text, lowercased for words. */
  text: string;
}

export interface AllowEntry {
  file: string;
  text: string;
  reason?: string;
}

/** Emoji and banned words in one file's text, in reading order. */
export function smellsIn(file: string, content: string): Smell[] {
  return content.split("\n").flatMap((line, index) =>
    [
      ...[...line.matchAll(EMOJI)].map((match) => ({ match, kind: "emoji" as const, text: match[0] })),
      ...[...line.matchAll(BANNED_WORDS)].map((match) => ({
        match,
        kind: "word" as const,
        text: match[0].toLowerCase(),
      })),
    ]
      .sort((a, b) => a.match.index - b.match.index)
      .map(({ kind, text }) => ({ file, line: index + 1, kind, text })),
  );
}

/**
 * Files each page under root/pages ships text from: index.html, page.json and the source files
 * in src/, without *.test.* and *.spec.* files. Paths are relative to root. It lists folders
 * itself instead of calling readPages, which would reject test fixtures without a page.json.
 */
export function pageSourceFiles(root: string): string[] {
  return readdirSync(join(root, PAGES_DIR), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap(({ name }) => {
      const pageDir = posix.join(PAGES_DIR, name);
      const srcDir = join(root, pageDir, SOURCE_DIR);
      const files = [
        ...["index.html", "page.json"].filter((file) => existsSync(join(root, pageDir, file))),
        ...(existsSync(srcDir) ? filesUnder(srcDir).map((file) => posix.join(SOURCE_DIR, file)) : []),
      ];
      return files
        .filter((file) => SOURCE_FILE.test(file) && !TEST_FILE.test(file))
        .map((file) => posix.join(pageDir, file));
    });
}

/**
 * One message for each allowlist entry without a reason, each smell in the pages under root
 * that the allowlist does not cover, and each allowlist entry that matches nothing.
 */
export function smellProblems(root: string, allowlist: AllowEntry[]): string[] {
  const smells = pageSourceFiles(root).flatMap((file) => smellsIn(file, readFileSync(join(root, file), "utf8")));
  // Texts compare in any case and without U+FE0F, so one entry covers a word in any case and an
  // emoji with or without its selector.
  const comparisonKey = (text: string) => text.toLowerCase().replaceAll("\uFE0F", "");
  const covers = (entry: AllowEntry, smell: Smell) =>
    entry.file === smell.file && comparisonKey(entry.text) === comparisonKey(smell.text);
  const describeEntry = (entry: AllowEntry) => `allowlist entry ${JSON.stringify(entry.text)} in ${entry.file}`;
  return [
    ...allowlist.filter((entry) => !entry.reason?.trim()).map((entry) => `${describeEntry(entry)} has no reason`),
    ...smells
      .filter((smell) => !allowlist.some((entry) => covers(entry, smell)))
      .map(({ file, line, kind, text }) => `${file}:${line}: ${kind} ${JSON.stringify(text)}`),
    ...allowlist
      .filter((entry) => !smells.some((smell) => covers(entry, smell)))
      .map((entry) => `${describeEntry(entry)} matches nothing; remove it`),
  ];
}
