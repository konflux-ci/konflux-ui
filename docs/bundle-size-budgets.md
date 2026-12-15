# Bundle Size Budgets

Production bundle sizes are enforced in CI via [size-limit](https://github.com/ai/size-limit). PRs that exceed a budget fail the `size-limit` check in the **UI Lint, Unit Tests & Bundle Size** workflow.

For the architectural rationale, see [ADR 0002 — Bundle-size enforcement policy](./adr/0002-bundle-size-enforcement.md).

## How it works

1. CI runs `yarn build` to produce the production webpack output in `dist/`.
2. `yarn size-limit` measures each configured chunk against the limits in [`.size-limit.json`](../.size-limit.json).
3. Limits use **gzip-compressed** size, which reflects transfer cost more accurately than raw byte size.

## Budget thresholds

[`.size-limit.json`](../.size-limit.json) is the single source of truth for the current gzip limits; this document does not repeat them. Limits include ~10–15% headroom above current sizes so routine changes do not fail CI. Increase a limit only when the size growth is intentional (e.g. a new dependency or feature).

| Chunk            | What it covers                                               |
| ---------------- | ------------------------------------------------------------ |
| main             | Application entry chunk (`dist/main.*.js`)                   |
| vendor           | Shared `node_modules` chunk (`dist/vendor.*.js`)             |
| route-chunks     | Combined gzip size of all lazy-loaded per-route async chunks |
| main-css         | Application styles (`dist/main.css`)                         |
| patternfly-css   | PatternFly styles (`dist/patternfly.css`)                    |
| monaco-css       | Monaco editor styles (`dist/monaco.css`, async)              |
| route-chunks-css | Combined gzip size of lazy-loaded route CSS chunks           |

The `route-chunks` entry covers named route chunks (via `webpackChunkName`) and unnamed numeric async chunks (e.g. `214.*.js`). The `route-chunks-css` entry covers per-route CSS extracted alongside those async chunks (e.g. `405.css`).

## Local verification

```bash
yarn build
yarn size-limit
```

To inspect what contributes to bundle size manually:

```bash
yarn analyze          # source-map-explorer
yarn analyze:webpack  # webpack-bundle-analyzer
```

## Updating budgets

When a chunk legitimately grows beyond its limit:

1. Run `yarn build && yarn size-limit` locally to confirm the new size.
2. Update the corresponding `limit` in `.size-limit.json`.
3. Explain the size increase in the PR description.
