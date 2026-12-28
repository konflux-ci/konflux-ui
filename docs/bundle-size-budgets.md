# Bundle Size Budgets

Production bundle sizes are enforced in CI via [size-limit](https://github.com/ai/size-limit). PRs that exceed a budget fail the `size-limit` check in the **UI Lint, Unit Tests & Bundle Size** workflow.

For the architectural rationale, see [ADR 0002 — Bundle-size enforcement policy](./adr/0002-bundle-size-enforcement.md).

## How it works

1. CI fetches the pull request or merge-queue base commit, then runs `yarn bundle-size:compare`.
2. The command builds this checkout and the base commit in a separate git worktree. It measures both against the ceilings in [`.size-limit.json`](../.size-limit.json) and fails when total gzip growth is over 2 kB.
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

Use Node.js 24. The command exits on an older Node.js version.

```bash
yarn bundle-size:compare
```

Install dependencies in this worktree first. The command fetches `origin/main`, builds that commit in a separate git worktree, merges the size-limit configs, measures both builds, and prints the comparison. It prints the PR comment only when the comparison fails. This checkout stays in place. Uncommitted changes in this worktree are included in the PR measurement.

After the PR build, `dist/` in this worktree is that production build. Inspect it with:

```bash
yarn analyze
yarn analyze:webpack
```

Pass `--base <ref>` to compare with a different commit. CI sets `BASE_SHA` to the fetched pull request or merge-queue base, and the command uses that commit.

## Exceptions

Both gates still run. Changing one does not turn off the other.

- **Chunk ceiling:** raise that check's `limit` in `.size-limit.json` and explain the new size in the PR description. CI uses the PR's `limit` when it is set. Deleting `limit` does not remove the ceiling; the base limit is used instead. Removing or renaming a check fails the job.
- **2 kB total growth:** shrink the change, or request a one-off exception with maintainers. Change `BUNDLE_MAX_GROWTH_BYTES` in [`.github/workflows/main.yaml`](../.github/workflows/main.yaml) in this PR so the waiver is visible in review.
