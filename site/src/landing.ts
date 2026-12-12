import type { PageMeta } from "./metadata.ts";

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

function renderPage(page: PageMeta): string {
  const draft = page.status === "draft" ? ` <span class="status">draft</span>` : "";
  return `        <li>
          <h2><a href="./${encodeURIComponent(page.slug)}/">${escapeHtml(page.title)}</a>${draft}</h2>
          <p>${escapeHtml(page.summary)}</p>
          <p class="audience">For: ${escapeHtml(page.audience)}</p>
        </li>`;
}

/** Render the landing page. Links are relative, so it works at any base path. */
export function renderLanding(pages: PageMeta[]): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Learning pages</title>
    <meta name="description" content="Interactive pages, each teaching one technical topic." />
    <style>
      :root {
        color-scheme: light dark;
        --bg: #ffffff;
        --fg: #1f2328;
        --muted: #59636e;
        --line: #d1d9e0;
        --link: #0b5cad;
      }
      @media (prefers-color-scheme: dark) {
        :root {
          --bg: #15181c;
          --fg: #d8dde3;
          --muted: #9aa4af;
          --line: #30363d;
          --link: #7ab7f0;
        }
      }
      body {
        margin: 0;
        padding: 3rem 1.25rem;
        background: var(--bg);
        color: var(--fg);
        font: 1rem/1.6 system-ui, sans-serif;
      }
      main {
        max-width: 40rem;
        margin: 0 auto;
      }
      h1 {
        margin: 0 0 0.25rem;
        font-size: 1.6rem;
      }
      h2 {
        margin: 0;
        font-size: 1.1rem;
      }
      p {
        margin: 0.25rem 0 0;
      }
      a {
        color: var(--link);
      }
      ul {
        margin: 2rem 0 0;
        padding: 0;
        list-style: none;
      }
      li {
        padding: 1.25rem 0;
        border-top: 1px solid var(--line);
      }
      .intro,
      .audience,
      .status,
      footer {
        color: var(--muted);
      }
      .audience,
      .status,
      footer {
        font-size: 0.9rem;
      }
      .status {
        font-weight: normal;
      }
      footer {
        padding-top: 1.25rem;
        border-top: 1px solid var(--line);
      }
    </style>
  </head>
  <body>
    <main>
      <h1>Learning pages</h1>
      <p class="intro">Interactive pages, each teaching one technical topic.</p>
      <ul>
${pages.map(renderPage).join("\n")}
      </ul>
      <footer>
        Source: <a href="https://github.com/just-barcodes/learn-pages">just-barcodes/learn-pages</a>
      </footer>
    </main>
  </body>
</html>
`;
}
