# Learning page rules

Rules for every page in this repository. Rules 1 to 12 were adopted on 2026-12-12, rule 13 on 2026-12-13.

## Audience and scope

1. **State the audience at the top.** Default: an experienced developer who knows many topics and wants to learn or deepen this one. Do not start from zero and do not explain everything; link out for prerequisites.
2. **State the scope.** Say what the page covers and what it deliberately leaves out, with pointers for the left-out parts.

## Content

3. **Accurate and complete within scope.** Check claims against primary sources (specification, official docs, source code) and link them. Show the version covered (the spec, docs or software version the page matches). Mark anything uncertain or simplified.
   - 2026-12-13: Pages no longer show a "last verified" date.
4. **Interactive where it teaches.** An interaction earns its place when changing an input shows a consequence better than prose would. No decorative animation. A simulation must match real behaviour or say where it simplifies.
5. **Notes live elsewhere.** Personal learning notes go on the personal website and link to the page; the page links back. The page itself is not a diary.

## Look and feel

6. **Modern, with its own identity, in light and dark.** Both themes always, following the system setting with a manual switch. Avoid the generic generated look: no gradient hero, no emoji headings, no filler taglines, no rows of identical feature cards. Typography and content lead. See [design-guide.md](design-guide.md).
   - 2026-12-12: Each page has and keeps its own identity (palette, typography, visual character). Pages must not converge on one uniform look.
   - 2026-12-12: Closest reference for quality is the Apache Iceberg page; Sam also likes the others.

## Further rules

7. **Mental model first.** Open with the one or two ideas from which the rest follows, then details.
8. **Real examples.** Real headers, real file layouts, real commands and real error messages, not toy data.
9. **Pitfalls section.** Common misconceptions and mistakes for the topic.
10. **Plain writing.** Short, direct sentences; no filler; terms used consistently. Copy smells to avoid are in [design-guide.md](design-guide.md#smells-to-avoid).
11. **Works anywhere.** Static, no account or backend, usable on a phone and by keyboard, sections linkable.
12. **Same engineering baseline.** One template and stack; typecheck, lint, unit tests for simulation logic, one browser smoke test in both themes; checks must pass before merge; automatic minor and patch updates; listed in the hub automatically.
   - 2026-12-12: Majors also merge automatically once checks pass for the dev and test tools on the auto-merge list and for GitHub Actions, except `actions/upload-pages-artifact` and `actions/deploy-pages`; the list is in `.github/workflows/dependabot-auto-merge.yml`. Every other major, and any update whose checks fail, waits for review.
   - 2026-12-20: The hub is https://rupprechter.ch/learnings/, maintained outside this repository. The root of this site forwards there. This repository no longer generates a list of pages, so it does not add a new page to the hub.
13. **Learning goals stated and met.** Each page shows its learning goals ("after this page you can …") near the top, copied from its brief in the private repository `just-barcodes/learn-briefs`. The brief is written before any code and stays private; "Learning brief" in AGENTS.md says which parts may appear here. For a new page or a large rework, the learning check passes before merge. See "Learning brief" and "Learning check before merge" in [AGENTS.md](../AGENTS.md).
   - 2026-12-13: The pages published before this date have no brief or goals yet. Whether and when they get them is Sam's decision; until then, a change to one of them does not add a brief or goals unless Sam asks. A large rework of one of them follows the order of work in AGENTS.md and adds both.
