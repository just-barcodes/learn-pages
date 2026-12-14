# Design guide

How a learning page should look, read and behave, and what to check before showing it. It expands the design, interaction, writing and accessibility rules in [page-rules.md](page-rules.md); where they differ, the rules win.

## Before you design

- Pick the layout from the topic:
  - An explorer, for a stateful system the reader manipulates ([learn-apache-iceberg](../pages/learn-apache-iceberg)).
  - A sectioned guide, for a protocol with separate concepts shown one section at a time ([learn-cors](../pages/learn-cors)).
  - One scroll, for one cumulative story ([learn-llm-agents](../pages/learn-llm-agents)).
- Reuse shared mechanics, keeping each page's own look (rule 6): hash-based section ids from learn-cors, the pre-paint theme script in `index.html` from learn-cors and learn-llm-agents.
- Name the reader, their question, and what they must see first to answer it. That decides the first screen.
- Keep the planning off the page. The page states its audience (rule 1). Of the brief, it shows only what "Learning brief" in [AGENTS.md](../AGENTS.md#learning-brief) allows.

## Good design

### Every element has a job

Each element teaches the topic, orients the reader (where am I, what can I do here), or shows state (what changed, what is selected, what failed). To test an element, remove it and name what became harder to understand, do or recognise. If you cannot name a loss, leave it out. Leave plain areas empty.

### Take the look from the topic

- Borrow the visual language of the material the topic lives in. A tracing page can look like a trace waterfall, a containers page can borrow from man pages and kernel docs, and the Iceberg page draws the table's metadata tree as files and pointers.
- Use the topic's real objects as components: file names, headers, log lines, command output (rule 8).
- Choose palette, type and motion for the topic and the reader. Fix layout and hierarchy before adjusting colours.

### First screen, structure and density

- Fit the mental model (rule 7) on the first screen. Keep the required framing compact: one line for audience and version, a short goals list, a brief scope note with links for what is left out.
- Shape the layout to the work: values the reader compares in aligned columns, controls next to what they change, room for the interaction.
- Build hierarchy with order, alignment, spacing and type scale first, then thin rules. Use a container to group things that belong together or to mark an object the reader acts on, such as a node or a dialog.
- Weight items by importance. Unrelated items do not get equal weight to fill a grid.
- Space by proximity: tight inside a group, wider between groups. Reading sections get generous rhythm; explorers stay dense enough to fit controls and canvas on one screen.

### Typography, code and tables

- Body text at 16 px. Line height about 1.5 for body text and 1.2 for headings. Keep prose to about 60 to 75 characters per line. Diagram and control labels stay at 12 px or more.
- One or two font families plus a monospace. Use monospace for literal things only: code, file names, values, headers on the wire.
- Use `font-variant-numeric: tabular-nums` for counts, timestamps and numeric columns. Right-align numbers and left-align text in tables.
- Wide code and wire blocks scroll horizontally inside their own frame, so HTTP headers stay on one line. In a long payload, highlight the lines that matter.

### Colour and dark mode

- One accent for interaction and focus. Other colours encode meaning: one colour per concept, the same everywhere, five or six at most, explained by a legend or label.
- Never encode meaning with colour alone. Pair it with a label, shape, position or line style (solid, dashed).
- Contrast in both themes: 4.5:1 for body text, 3:1 for large text and for non-text elements such as connectors, icons, focus rings and active indicators (WCAG 1.4.3 and 1.4.11).
- Keep colours in semantic CSS tokens in one file. Design dark mode as its own palette: dark neutral surfaces instead of pure black, elevation through slightly lighter surfaces and borders, accents lightened and desaturated so they do not vibrate.
- Set `color-scheme` per theme so native controls and scrollbars follow. Resolve the theme in an inline script in `index.html` before first paint, and suppress transitions while the theme switches.

### Diagrams

- A diagram shows the mechanism: the parts, how they connect, and what flows between them.
- Orient it by the flow and the label width. Wide labels such as file names read best in left-to-right columns (Iceberg's metadata tree); short labels and call stacks work top down.
- Label nodes and arrows directly where space allows. Keep the legend for repeated, colour-coded kinds.
- Dim inactive, historical or pruned paths so the active path stands out.
- Keep node positions stable across state changes, so the reader sees what changed without re-reading the whole graph.
- Prefer HTML nodes with SVG connectors to one SVG scaled through its `viewBox`, which shrinks the text.

### Interactions

- An interaction lets the reader change an input and see the consequence (rule 4), answering a "what happens if" question that would otherwise need a real system.
- Start in a realistic, non-empty state, so the mechanism is visible before the first click.
- With several inputs, offer two to four named presets: the normal case, a failure, and a common misconception.
- Show the consequence where the reader is looking, with a sentence or two on what happened and why.
- Keep the canvas structural. Raw payloads, headers and rows open on demand in an inspector.
- Provide Reset, and step forward and back for multi-step protocols. Failure paths are reachable and show the real error output.
- Reveal complexity in layers when the topic has them.

### Motion

Animate state changes only: something appears, moves, is removed, or is in flight. Keep it at about 150 to 300 ms, interruptible by the next click, and off under `prefers-reduced-motion`. Avoid looping, ambient and scroll-triggered animation; the last also leaves full-page screenshots blank.

### Status and data

- Badges, counts and indicators reflect state the reader can observe in the simulation. A badge marks a state that can change and that the reader needs to notice.
- Never invent activity, metrics, freshness, endorsements or guarantees ("live", "verified", "updated 2 minutes ago", "private by design").
- Show missing data as a dash, since `0` means zero. Show progress only while something is in flight.
- A simulation says what it simulates and where it simplifies (rules 3 and 4).

### Copy

- Headings name the content below them ("How a preflight works", "Compaction"). Use a question only when the section answers exactly that question.
- Use the topic's own terms, consistently (rule 10).
- Name an action by its outcome ("Delete rows", "Add header"). Add a note only when it prevents a likely mistake or states a consequence the label cannot ("merge-on-read → delete file").
- A disabled control keeps its label; say next to it why it is disabled.
- Number things only when the order is real: protocol steps, versions, commits.

### Phone, keyboard and accessibility

- Design the phone layout in the mockups. At 375 px the page has no horizontal overflow; wide code, tables and diagrams scroll inside their own frame or switch to a stacked layout.
- Touch targets are at least 44 by 44 CSS px on touch screens (`@media (pointer: coarse)`, WCAG 2.5.5). Dense desktop controls may be smaller, down to 24 by 24 px (WCAG 2.5.8). Links inside a sentence are exempt (the inline exception of both criteria).
- Nothing is available on hover only.
- When controls stack above a diagram on a phone, show the feedback next to the control, so a tap never changes something off screen.
- Everything clickable is a `button` or an `a` with a visible focus style in both themes. Use `aria-pressed` for toggles, `aria-current` for the current item, `<label>` for inputs, `aria-hidden="true"` on decorative SVG.
- Dialogs use `<dialog>` or `role="dialog"` with `aria-modal="true"`, move focus in, keep it there, close on Escape, and return focus to the control that opened them.
- Outcome and verdict panels use `aria-live="polite"`.
- One `h1`, heading levels in order, and `main` and `nav` landmarks. Every section has a stable id (rule 11).
- Keep text labels next to icons unless the icon is universal (close, theme switch); an icon-only control has an `aria-label`.

## The Iceberg page as reference

[learn-apache-iceberg](../pages/learn-apache-iceberg) is the quality reference for how a page teaches (rule 6):

- The canvas mirrors Iceberg's metadata tree in columns, from catalog to data and delete files, with connectors for every pointer.
- Each file kind in the legend has one colour, defined in `src/theme/tokens.css` and reused on its nodes, connectors, counts and operations.
- Nodes carry real names (`v2.metadata.json`, `manifest-list-s1.avro`, `d1.parquet`), and opening a data file shows its rows.
- Detail levels (Simple, Medium, Advanced) add one layer of the model at a time.
- New nodes appear after a commit and pruned files fade.

The removal test keeps the `CURRENT` badge (it shows which snapshot the table reads) and the note "merge-on-read → delete file" (it corrects the belief that deletes rewrite Parquet files). It drops the `preview` tag on the `orders` table node, which never changes.

Do not copy its gaps, listed as of 2026-12-14:

- Small labels sit below the 12 px floor: node pill labels render at about 10 px on desktop (8.5 px times the 1.2 page zoom). The phone layout (900 px and narrower) drops the zoom so the panels fit, so on a phone they render at 8.5 px and the 11 px controls at 11 px. This is an accepted exception to the 12 px label floor for now, because the page look must not change; it is to be judged on the phone preview (decided 2026-12-14). In light mode `--text-faint` on the page background is about 2.3:1, and white pill text on the data file colour about 3.4:1.
- Animations ignore `prefers-reduced-motion`, and there is no pre-paint theme script.
- It predates rules 9, 11 and 13. The page itself shows no goals, pitfalls or section ids.

## Smells to avoid

One line each, with the fix. The first two are checked in CI (see Automated check).

- **Emoji in headings, labels and controls.** Use words, or an icon from one set with an `aria-label`. Text symbols such as ✓ and ✗ are fine as state markers.
- **Hype words** (elevate, unleash, supercharge, seamless, empower, cutting-edge, game-changer). Say what the thing does.
- **Eyebrows and kicker labels** above a heading ("01 // OVERVIEW"). Delete them; a label naming a column or panel without its own heading is fine.
- **Taglines and slogans**: "not X, it's Y", "One table. Every engine.", strings of short fragments. Write one sentence that states the point.
- **Context leakage**: text about the page's build, prompt or brief ("runs entirely in your browser"). Delete it.
- **Badges and pulsing dots for normal states** ("LIVE", "READY", a dot that always pulses). Remove them (see Status and data).
- **Nested cards and protruding card tabs.** Separate with spacing, rules and type.
- **Rows of identical feature cards.** Use prose or a table, or show the one example that matters.
- **Default indigo or purple, gradients, aurora blobs and glassmorphism.** Use neutrals and one accent from the topic.
- **Unmotivated editorial template**: cream background, serif headings with monospace labels, terracotta or sage accents. Use it only when the topic calls for it.
- **Fake terminal chrome, `//` before headings, `[ ]` around labels and other decorative monospace.** Remove them.
- **Numbers on sections or cards that can be read in any order.** Remove the numbers.
- **Hint text that repeats its control** ("Click Next to continue" under Next). Delete it.

## Motivation pass

Check layout from Playwright screenshots at 375 px and 1440 px wide, in both themes, and look at each one.

### Before showing mockups

1. Look at the most prominent element on each screen. Does it deserve that attention?
2. Apply the removal test to every wrapper, border, colour, icon, badge, number and line of copy.
3. Read every heading and label: does it name its content or its outcome in the topic's terms? Remove smells.
4. For each main visual choice, name the part of the topic's material it comes from.
5. Check that the first screen shows the mental model, at both widths.

### Before a preview

Repeat the mockup checks on the built page, then:

1. Check every badge, count and indicator against the simulation's state.
2. For every interaction, name the goal it serves and the consequence the reader sees. Try its empty, in-progress, failure and success states, and long values.
3. Complete the main interaction with the keyboard alone, including opening and closing every dialog.
4. Confirm there is no horizontal page overflow at 375 px.
5. In the pull request, report what you checked and what you could not check.

A review-only task reports each issue with its effect on the reader and the smallest fix.

## Automated check

`corepack pnpm test` fails on emoji and on the hype words above in a page's `index.html`, `page.json` and source files under `src/`, tests excluded. Text symbols such as ✓ and → pass. `site/src/smells.ts` has the exact patterns. A justified use goes in `site/smells-allowlist.json` with the file, the text and a reason. The check catches only obvious cases, so the motivation pass still applies.
