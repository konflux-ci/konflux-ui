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

Use Node.js 24. On Node.js 20, `yarn size-limit` exits before it measures anything.

Commit or stash local changes before `git checkout origin/main`. That checkout replaces tracked files in the worktree.

Compare two builds manually using a **clean `dist/`** for each side ( `dist/` is gitignored, so checking out `main` without deleting it reuses the previous branch’s artifacts and produces bogus deltas):

Size Limit resolves `path` globs relative to the config file. Keep that file at the repository root so it measures this repo's `dist/`, not `/tmp/dist`.

```bash
nvm use 24
cp .size-limit.json /tmp/size-limit.pr.json
git fetch origin main
git show origin/main:.size-limit.json > /tmp/size-limit.base.json
node .github/scripts/merge-size-limit-config.mjs /tmp/size-limit.base.json /tmp/size-limit.pr.json .size-limit.local.json

# PR branch
rm -rf dist
yarn build
yarn size-limit --config .size-limit.local.json --json > /tmp/pr-size-limit.json

# Base branch (same machine). Keep .size-limit.local.json at the repo root.
# Commit or stash first. This checkout replaces tracked files.
git checkout origin/main
yarn install --immutable
rm -rf dist
yarn build
yarn size-limit --config .size-limit.local.json --json > /tmp/base-size-limit.json

git checkout -
node .github/scripts/compare-bundle-delta.mjs /tmp/base-size-limit.json /tmp/pr-size-limit.json \
  --config .size-limit.local.json \
  --base-config /tmp/size-limit.base.json \
  --pr-config /tmp/size-limit.pr.json
```

To inspect what contributes to bundle size, reinstall and rebuild first. `git checkout -` restores the PR source, but `dist/` is still the base build and `node_modules` still matches the base lockfile.

```bash
yarn install --immutable
rm -rf dist
yarn build
yarn analyze          # source-map-explorer
yarn analyze:webpack  # webpack-bundle-analyzer
```

## Exceptions

Both gates still run. Changing one does not turn off the other.

- **Chunk ceiling:** raise that check's `limit` in `.size-limit.json` and explain the new size in the PR description. CI uses the PR's `limit` when it is set. Deleting `limit` does not remove the ceiling; the base limit is used instead. Removing or renaming a check fails the job.
- **2 kB total growth:** shrink the change, or request a one-off exception with maintainers. Change `BUNDLE_MAX_GROWTH_BYTES` in [`.github/workflows/main.yaml`](../.github/workflows/main.yaml) in this PR so the waiver is visible in review.
