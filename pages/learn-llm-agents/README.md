# What is an AI agent?

An interactive, visual learning page that walks from a plain chat model to a
full AI agent — covering tools, retrieval (RAG), orchestration, safety, and
protocols (MCP / A2A) — and ends with common misunderstandings (`#pitfalls`), each
linked to the tab that shows why. Each tab is linkable as `#tab-<id>`.

Built with [Vite](https://vite.dev), [React](https://react.dev), and TypeScript.

## Development

```bash
pnpm install
pnpm run dev        # start the dev server
pnpm run build      # type-check + production build to dist/
pnpm run preview    # preview the production build
pnpm test           # run the test suite
pnpm run lint       # lint
pnpm run format     # format with Prettier
```

## Deployment

This page is checked, built and deployed by the workflows in the repository
root, together with the other pages. The build uses a relative asset base, so
it works under any path without extra configuration.

Dependencies are kept current by the Dependabot config in the repository root.
