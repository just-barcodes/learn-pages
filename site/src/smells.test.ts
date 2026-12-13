import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { repoRoot } from "./paths.ts";
import { type AllowEntry, smellProblems, smellsIn } from "./smells.ts";

function repoWith(t: TestContext, files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "learn-pages-smells-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

const smellLines = (source: string) =>
  smellsIn("x.tsx", source).map(({ line, kind, text }) => `${line} ${kind} ${text}`);

test("finds emoji and banned words in reading order, with their line", () => {
  const source = 'const a = "🚀 Launch";\n<h2>Seamlessly elevated</h2>\n<p>Cutting-edge ⚠\uFE0F tables</p>';
  assert.deepEqual(smellLines(source), [
    "1 emoji 🚀",
    "2 word seamlessly",
    "2 word elevated",
    "3 word cutting-edge",
    "3 emoji ⚠\uFE0F",
  ]);
});

const bannedWordForms = [
  ...["elevate", "elevates", "elevated", "elevating", "unleash", "unleashes", "unleashed", "unleashing"],
  ...["supercharge", "supercharges", "supercharged", "supercharging", "seamless", "seamlessly"],
  ...["empower", "empowers", "empowered", "empowering", "cutting-edge", "cutting edge"],
  ...["game-changer", "game changers", "game-changing"],
];
for (const phrase of bannedWordForms) {
  test(`finds the banned word "${phrase}"`, () => {
    assert.deepEqual(smellLines(phrase), [`1 word ${phrase}`]);
  });
}

test("finds keycap emoji", () => {
  assert.deepEqual(smellLines("1\uFE0F\u20E3 1\u20E3 #\u20E3 *\u20E3"), [
    "1 emoji 1\uFE0F\u20E3",
    "1 emoji 1\u20E3",
    "1 emoji #\u20E3",
    "1 emoji *\u20E3",
  ]);
});

test("passes text symbols", () => {
  // Escaped so that no editor can add an invisible U+FE0F, which would make them emoji.
  const symbols = "\u2713 ok \u2717 blocked \u2192 next \u26A0 note \u00A9 \u2610 \u2611 \u21B5 step 1";
  assert.deepEqual(smellsIn("x.tsx", symbols), []);
});

test("reports an emoji with its variation selector", () => {
  assert.deepEqual(smellLines("\u2705\uFE0F done"), ["1 emoji \u2705\uFE0F"]);
});

test("passes a check mark followed by U+FE0F, which has no emoji form", () => {
  assert.deepEqual(smellsIn("x.tsx", "\u2713\uFE0F ok"), []);
});

test("passes words that only contain a banned word", () => {
  assert.deepEqual(smellsIn("x.tsx", "elevator, empowerment, seamlessness"), []);
});

test("checks index.html, page.json and source files anywhere under src", (t) => {
  const root = repoWith(t, {
    "pages/a/index.html": "<title>✨ A</title>",
    "pages/a/page.json": '{"summary": "Empower your tables"}',
    "pages/a/src/App.tsx": "<h1>🔥</h1>",
    "pages/a/src/sections/deep/style.css": "/* 🔥 */",
    "pages/a/src/data.json": '"🔥"',
    "pages/a/src/notes.md": "🔥",
    "pages/a/src/legacy.js": "'🔥'",
    "pages/a/src/View.jsx": "<p>🔥</p>",
    "pages/a/src/util.ts": "'🔥'",
    "pages/a/src/part.html": "<p>🔥</p>",
    "pages/b/page.json": '{"title": "🔥"}',
  });
  assert.deepEqual(smellProblems(root, []).sort(), [
    'pages/a/index.html:1: emoji "✨"',
    'pages/a/page.json:1: word "empower"',
    'pages/a/src/App.tsx:1: emoji "🔥"',
    'pages/a/src/View.jsx:1: emoji "🔥"',
    'pages/a/src/data.json:1: emoji "🔥"',
    'pages/a/src/legacy.js:1: emoji "🔥"',
    'pages/a/src/notes.md:1: emoji "🔥"',
    'pages/a/src/part.html:1: emoji "🔥"',
    'pages/a/src/sections/deep/style.css:1: emoji "🔥"',
    'pages/a/src/util.ts:1: emoji "🔥"',
    'pages/b/page.json:1: emoji "🔥"',
  ]);
});

test("skips tests, other file types and other files outside src", (t) => {
  const root = repoWith(t, {
    "pages/a/src/App.test.tsx": "expect('🔥')",
    "pages/a/src/App.spec.ts": "expect('🔥')",
    "pages/a/src/logo.svg": "<svg>🔥</svg>",
    "pages/a/README.md": "🔥",
    "pages/a/tests/e2e/smoke.spec.ts": "🔥",
  });
  assert.deepEqual(smellProblems(root, []), []);
});

test("an allowlist entry covers every occurrence of its text in its file, and only its text", (t) => {
  const root = repoWith(t, { "pages/a/src/a.ts": "'✅ done ✅ 🔥'" });
  const allowlist: AllowEntry[] = [{ file: "pages/a/src/a.ts", text: "✅", reason: "state marker" }];
  assert.deepEqual(smellProblems(root, allowlist), ['pages/a/src/a.ts:1: emoji "🔥"']);
});

test("an allowlist entry does not cover the same text in another file", (t) => {
  const root = repoWith(t, { "pages/a/src/a.ts": "'✅ done'", "pages/a/src/b.ts": "'✅ done'" });
  const allowlist: AllowEntry[] = [{ file: "pages/a/src/a.ts", text: "✅", reason: "state marker" }];
  assert.deepEqual(smellProblems(root, allowlist), ['pages/a/src/b.ts:1: emoji "✅"']);
});

for (const [label, text] of [
  ["without", "\u2705"],
  ["with", "\u2705\uFE0F"],
]) {
  test(`an allowlist entry ${label} U+FE0F covers the emoji with or without it`, (t) => {
    const root = repoWith(t, { "pages/a/src/a.ts": "'\u2705\uFE0F done \u2705'" });
    const allowlist: AllowEntry[] = [{ file: "pages/a/src/a.ts", text, reason: "state marker" }];
    assert.deepEqual(smellProblems(root, allowlist), []);
  });
}

test("an allowlist entry for a word matches in any case", (t) => {
  const root = repoWith(t, { "pages/a/src/a.ts": "'Seamless Ltd'" });
  const allowlist: AllowEntry[] = [{ file: "pages/a/src/a.ts", text: "Seamless", reason: "company name" }];
  assert.deepEqual(smellProblems(root, allowlist), []);
});

for (const [name, entry] of [
  ["a blank reason", { file: "pages/a/src/a.ts", text: "✅", reason: " " }],
  ["no reason", { file: "pages/a/src/a.ts", text: "✅" }],
] as const) {
  test(`reports an allowlist entry with ${name}`, (t) => {
    const root = repoWith(t, { "pages/a/src/a.ts": "'✅ done'" });
    assert.deepEqual(smellProblems(root, [entry]), ['allowlist entry "✅" in pages/a/src/a.ts has no reason']);
  });
}

test("reports an allowlist entry that matches nothing", (t) => {
  const root = repoWith(t, { "pages/a/src/a.ts": "'done'" });
  const allowlist: AllowEntry[] = [{ file: "pages/a/src/a.ts", text: "seamless", reason: "gone" }];
  assert.deepEqual(smellProblems(root, allowlist), [
    'allowlist entry "seamless" in pages/a/src/a.ts matches nothing; remove it',
  ]);
});

// See "Smells to avoid" in docs/design-guide.md. Allow a justified use in site/smells-allowlist.json.
test("no page uses emoji or banned words outside the allowlist", () => {
  const allowlist = JSON.parse(readFileSync(join(repoRoot, "site", "smells-allowlist.json"), "utf8")) as AllowEntry[];
  assert.deepEqual(smellProblems(repoRoot, allowlist), []);
});
