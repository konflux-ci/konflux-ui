# E2E Test Code Coverage

Collect e2e test code coverage using Istanbul instrumentation and upload to Codecov.

## How It Works

1. **Build**: `webpack.instrumented.config.js` uses `babel-loader` with `babel-plugin-istanbul` to instrument the code
2. **Runtime**: Instrumented app exposes coverage via `window.__coverage__`
3. **Collection**: `@cypress/code-coverage` plugin collects data after each test into `.nyc_output/`
4. **Upload**: `coverport-cli` processes NYC data and uploads to Codecov

## Building

```bash
# Local build
yarn build:instrumented

# Docker image
docker build -f Dockerfile.instrumented -t konflux-ui:instrumented .
```

## Running Tests with Coverage

```bash
cd e2e-tests
yarn install
yarn cy:run:coverage   # headless
yarn cy:open:coverage  # interactive
```

Coverage data is saved to `e2e-tests/.nyc_output/out.json`.

## CI Integration

Coverage runs on **local/Kind** jobs (`pr-check`, `periodic-local`), not on `periodic-stage` (staging has no instrumented UI).

**GitHub Actions** ([`pr-check.yaml`](../.github/workflows/pr-check.yaml), [`periodic-job-local.yaml`](../.github/workflows/periodic-job-local.yaml)):
1. Builds the instrumented image (`pr_check.sh build`)
2. Runs e2e tests with coverage collection
3. Uploads coverage to Codecov (`pr_check.sh upload-coverage`) when `CODECOV_TOKEN` is set. The PR workflow also requires `success()` (skips upload if an earlier step failed). The periodic-local workflow uses `always()`, so it still attempts upload after failures — but only when the token is present.

**Konflux** ([`e2e-main-pipeline.yaml`](../.integration-tests/pipelines/e2e-main-pipeline.yaml)): deploys the parallel `instrumented[-on-pr]-<sha>` image, runs `cy:run:coverage` when `enable-coverage=true`, and archives `.nyc_output` to OCI artifacts. Codecov upload needs the token **and** `.nyc_output/out.json`, a repository URL (`target-repo-url` or `source-repo-url`), and a commit SHA (`git-revision`). If any of those are missing, the step logs a skip and exits 0 (it does not fail the task).

Coverage upload uses `coverport-cli` which:
- Reads NYC coverage from `.nyc_output/`
- Clones the repo to remap container paths to source paths
- Generates LCOV and uploads to Codecov

## Configuration Files

| File | Purpose |
|------|---------|
| `webpack.instrumented.config.js` | Webpack config with Istanbul instrumentation |
| `Dockerfile.instrumented` | Docker build for instrumented image |
| `e2e-tests/cypress.config.ts` | Cypress config with coverage plugin |

## Troubleshooting

- **No coverage data**: Check `window.__coverage__` exists in browser console
- **Empty reports**: Ensure testing against instrumented build, not production
- **GHA upload skipped / no Codecov report**: Confirm `CODECOV_TOKEN` is set. On PR checks, a failed earlier step also skips upload (`success()`). Periodic-local still tries after failures (`always()`), so missing coverage there usually means an empty token or no `.nyc_output`.
- **Konflux upload skipped / no Codecov report**: Check the `upload-coverage` step logs for which guard fired (`out.json`, `CODECOV_TOKEN`, repo URL, or commit SHA). Skips and upload failures exit 0, so a green task does not mean coverage was uploaded.
