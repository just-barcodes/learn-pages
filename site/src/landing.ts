/** The list of learning topics. The site root forwards here. */
export const HUB_URL = "https://rupprechter.ch/learnings/";

/**
 * Render the page at the site root. GitHub Pages has no redirect configuration, so the page forwards
 * with location.replace, or with a meta refresh when scripts are off, and links the target.
 */
export function renderLanding(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Moved to rupprechter.ch/learnings</title>
    <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
    <link rel="canonical" href="${HUB_URL}" />
    <noscript><meta http-equiv="refresh" content="0; url=${HUB_URL}" /></noscript>
    <script>
      location.replace("${HUB_URL}");
    </script>
    <style>
      :root {
        color-scheme: light dark;
      }
      body {
        margin: 0;
        padding: 3rem 1.25rem;
        font: 1rem/1.6 system-ui, sans-serif;
      }
    </style>
  </head>
  <body>
    <p>Moved to <a href="${HUB_URL}">rupprechter.ch/learnings</a></p>
  </body>
</html>
`;
}
