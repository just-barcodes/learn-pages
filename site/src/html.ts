import type { Preview } from "./previews.ts";
import { shortSha } from "./previews.ts";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

export const NOINDEX_META = `<meta name="robots" content="noindex, nofollow" />`;

export function buildMarker(sha: string): string {
  return `<meta name="build" content="${escapeHtml(sha)}" />`;
}

/** Insert tags right before </head>. Throws if the document has no </head>. */
export function injectHead(html: string, tags: string[]): string {
  const headEnd = html.search(/<\/head>/i);
  if (headEnd === -1) throw new Error("HTML has no </head>");
  return `${html.slice(0, headEnd)}${tags.join("\n")}\n${html.slice(headEnd)}`;
}

/** rootPath leads from the page to the site root, where the favicon is. */
function renderDocument(title: string, body: string, rootPath: string, head = ""): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <link rel="icon" type="image/svg+xml" href="${rootPath}favicon.svg" />
    ${NOINDEX_META}${head}
    <style>
      :root {
        color-scheme: light dark;
      }
      body {
        max-width: 48rem;
        margin: 0 auto;
        padding: 3rem 1.25rem;
        font: 1rem/1.6 system-ui, sans-serif;
      }
      td,
      th {
        padding: 0.25rem 0.75rem 0.25rem 0;
        text-align: left;
        vertical-align: top;
      }
    </style>
  </head>
  <body>
${body}
  </body>
</html>
`;
}

/** Page at drafts/<slug>/ for a live page without a working preview. Forwards to /<slug>/ by relative URL. */
export function renderDraftStub(slug: string): string {
  const redirectUrl = `../../${encodeURIComponent(slug)}/`;
  return renderDocument(
    "Published",
    `    <p>No working preview is open for this page. It is published at <a href="${redirectUrl}">${redirectUrl}</a>.</p>`,
    "../../",
    `\n    <meta http-equiv="refresh" content="0; url=${redirectUrl}" />`,
  );
}

/** The build time as `2026-12-13 14:05 UTC` in a <time> element, or a dash if there is none. */
function renderBuiltAt(builtAt: string | undefined): string {
  const date = new Date(builtAt ?? NaN);
  if (Number.isNaN(date.getTime())) return "-";
  const iso = date.toISOString();
  const [day, time] = iso.split("T");
  return `<time datetime="${iso}">${day} ${time?.slice(0, "HH:MM".length)} UTC</time>`;
}

function renderPreviewRow(preview: Preview): string {
  const short = escapeHtml(shortSha(preview.headSha));
  const link =
    preview.status === "ok"
      ? `<a href="./${encodeURIComponent(preview.target)}/?v=${short}">${escapeHtml(preview.target)}/</a>`
      : "not available (build failed or not finished)";
  return `        <tr>
          <td>${escapeHtml(preview.title)}</td>
          <td><code>${escapeHtml(preview.slug)}</code></td>
          <td>${preview.kind}</td>
          <td><a href="${escapeHtml(preview.prUrl)}">#${preview.prNumber}</a></td>
          <td><code>${short}</code></td>
          <td>${renderBuiltAt(preview.builtAt)}</td>
          <td>${link}</td>
        </tr>`;
}

/** Index at drafts/ listing every preview of an open pull request. */
export function renderDraftsIndex(previews: Preview[], warning?: string): string {
  const content =
    previews.length === 0
      ? warning === undefined
        ? "    <p>No open previews. Label a pull request <code>preview</code> to get one.</p>"
        : ""
      : `    <table>
      <thead>
        <tr><th>Title</th><th>Slug</th><th>Kind</th><th>Pull request</th><th>Head</th><th>Last update</th><th>Preview</th></tr>
      </thead>
      <tbody>
${previews.map(renderPreviewRow).join("\n")}
      </tbody>
    </table>`;
  const notice =
    warning === undefined ? "" : `    <p role="alert"><strong>Warning:</strong> ${escapeHtml(warning)}</p>\n`;
  return renderDocument("Previews", `    <h1>Previews</h1>\n${notice}${content}`, "../");
}
