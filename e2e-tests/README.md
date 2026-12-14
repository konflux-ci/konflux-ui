# Konflux UI Tests

Functional tests using [Cypress](https://docs.cypress.io/guides/overview/why-cypress)

## What can be found here

The important bits are as follows:

| Path                | Description                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `cypress.config.ts` | cypress configuration file, contains all the environment and plugin setup                           |
| `support`           | contains helper files for cypress, like hooks, custom commands, page objects, or plugin integration |
| `tests`             | the actual spec files reside here                                                                   |
| `test-docs`         | high-level, human-readable docs of what each spec/describe/it covers — see `test-docs/README.md`    |
| `utils`             | utilities for easier test development, from UI interaction tasks to network requests                |
| `cypress`           | test results, including screenshots, video recordings, HTML reports, xunit files, etc.              |

## Running the tests locally

Prerequisites:

- Node.js 24 or newer
- Locally installed Konflux or access to the staging Konflux

> [!NOTE]
> Currently, the tests run without any other tweaks just against the local installation of Konflux.

Certain environment variables will need to be set up. The most convenient way is to export them from the CLI, in which case they need to be prefixed with `CYPRESS_`, e.g. `USERNAME` is set as `export CYPRESS_USERNAME=username`. Alternatively, they can be passed to cypress via `-e` flag, e.g `yarn run cy:run -e USERNAME=username`.

Find the supported variables in the table below:

| Variable name        | Description                                                                                      | Required                          | Default Value                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------ |
| `KONFLUX_BASE_URL`   | The URL to the main page of Konflux                                                              | Yes                               | 'https://localhost:8080'                                                                   |
| `USERNAME`           | Signed-in account identity, also used for deployed login forms and the namespace fallback        | Yes                               | 'user2@konflux.dev'                                                                        |
| `HAC_NAMESPACE`      | An existing Kubernetes namespace accessible to the signed-in account; set explicitly for staging | Yes, unless the fallback is valid | `default-tenant` with `LOCAL_CLUSTER=true`; otherwise lowercased `USERNAME` plus `-tenant` |
| `PASSWORD`           | Password for deployed login forms                                                                | Only for automated form login     | 'password'                                                                                 |
| `LOCAL_CLUSTER`      | Use the local backend's namespace defaults; selects Dex form login unless LOGIN_PROVIDER is set  | No                                | false                                                                                      |
| `LOGIN_PROVIDER`     | Use `openshift` for a deployed OpenShift login form                                              | No                                | ''                                                                                         |
| `REMOVE_APP_ON_FAIL` | Clean up applications from the cluster even if tests fail                                        | No                                | false                                                                                      |
| `GH_TOKEN`           | GitHub token for network requests; also used to resolve the commit author username when unset    | Yes                               | ''                                                                                         |
| `GH_USERNAME`        | Commit author username shown in the UI; if unset, resolved from `GH_TOKEN` via GitHub `/user`    | No                                | derived from `GH_TOKEN`                                                                    |
| `GH_REPO_OWNER`      | GitHub username where testing repo will be pushed. GH_TOKEN must have rights there.              | Yes                               | `redhat-hac-qe`                                                                            |

Set `HAC_NAMESPACE` to a real namespace the signed-in account can access. The namespace fallback appends `-tenant` to the lowercased username; an email identity such as `user@example.com` would produce an invalid Kubernetes namespace. With `LOCAL_CLUSTER=true` and no `HAC_NAMESPACE` override, the default remains `default-tenant`.

### Running test from source against local Konflux UI and staging Konflux backend

This is the recommended way when either developing tests or a headed test runner is preferred.

Go to the parent directory and run `yarn install` and `yarn start` to start a local Konflux UI. The default `.env` targets staging, so you need access to staging Konflux. Follow the [local CLI authentication setup](../docs/local-cli-auth.md) for kubelogin and certificate prerequisites, then open `https://localhost:8080` in your browser and finish signing in. Keep that development server running while Cypress runs.

Once you are signed in, head to the e2e-tests folder. After running `yarn install` and setting the appropriate environment variables, use one of the following commands to run Cypress.

For the headed test runner:

```
$ yarn run cy:open
```

Select E2E testing and the browser of your choice (Chrome is recommended though), then launch any spec by clicking it in the list and watch as it runs.

For headless execution:

```
$ yarn run cy:run
```

Runs all available specs, by default in the Electron browser. Flags that might come in handy are `-b` to specify the browser, or `-s` to filter spec files based on a glob pattern. For example, running the default suite specs in Chrome:

```
$ yarn run cy:run -b chrome -s 'tests/component-lifecycle.spec.ts,tests/environment-config.spec.ts'
```

### Running test from source against local Konflux UI and local Konflux backend

It's possible to run the backend locally using the same scripts as are used for PR check automation. The process of Konflux backend installation and requirements is described here https://github.com/konflux-ci/konflux-ci?tab=readme-ov-file#trying-out-konflux.

First configure the local development server's upstream targets and certificate trust using [Running with Konflux-ci](../README.md#running-with-konflux-ci). Start it with `yarn start` and finish signing in at `https://localhost:8080` in your browser, as above.

For this setup, leave `LOCAL_CLUSTER` unset (it selects the Dex form login, which the signed-in development server does not show) and set the local backend's namespace explicitly:

```
unset CYPRESS_LOCAL_CLUSTER
export CYPRESS_HAC_NAMESPACE=default-tenant
```

Run tests by using the command `$ yarn run cy:open` or pick some other way described in a previous chapter.

When testing a deployed UI, `LOCAL_CLUSTER=true` uses the local Dex form login, or select `LOGIN_PROVIDER=openshift` for an OpenShift login form.

### Running tests using the container image

The `e2e-tests` folder contains a Containerfile used for test automation.

**Containerfile** is based on the public `cypress/factory` image and installs additional dependencies required by the tests (e.g. skopeo, kubectl, cosign). It copies files from the `e2e-tests` folder so tests can be run directly from the image. Konflux builds the test image in parallel with the UI image via the `konflux-ui` component build pipeline (`.tekton/konflux-ui-*.yaml`), tagged `e2e-on-pr-<sha>` on pull requests and `e2e-<sha>` on push (same Quay repository as the UI image). Integration tests resolve the matching tag from the snapshot event type. On each push to `main`, the push pipeline also mirrors that image to the public QE tag [`quay.io/konflux_ui_qe/konflux-ui-tests:konflux`](https://quay.io/repository/konflux_ui_qe/konflux-ui-tests) via the `publish-e2e-qe-image` task (skopeo copy).

> [!NOTE]
> During a transition period, two public tags are published independently to [`quay.io/konflux_ui_qe/konflux-ui-tests`](https://quay.io/repository/konflux_ui_qe/konflux-ui-tests):
>
> - **`:latest`** — built with `podman build` and pushed by the [`.github/workflows/post-merge.yaml`](../.github/workflows/post-merge.yaml) GitHub Action on every merge to `main`. This is the current canonical tag for the manual `podman run` examples below.
> - **`:konflux`** — a mirror of the Konflux-pipeline-built image, copied by the Tekton `publish-e2e-qe-image` task (skopeo copy). Use this when you want the image that matches the Konflux build pipeline.
>
> The examples below use `:latest`. You can substitute `:konflux` if you prefer the Konflux-built mirror.

If there are no changes in your local test code, you can pull and run the image from quay, providing the required environment variables. Feel free to use docker or podman, we will be using podman in this example:

```
$ podman run -e CYPRESS_KONFLUX_BASE_URL=https://<HOSTNAME>/application-pipeline -e CYPRESS_USERNAME="username" -e CYPRESS_PASSWORD="password" quay.io/konflux_ui_qe/konflux-ui-tests:latest
```

Note that container-specific arguments like environment and mountpoints are defined before the image tag. Any arguments defined after the image tag will be interpreted as options and passed directly to Cypress.
In general, the command structure is as follows:

```
$ <container engine> run <mount points> <container environment variables> quay.io/konflux_ui_qe/konflux-ui-tests:latest <cypress arguments>
```

Since the image already contains all the test code, in case you'd like to run the tests with your local changes, you would need to mount the local code:

```
$ podman run -v <path to your e2e-tests>:/e2e:Z -e CYPRESS_KONFLUX_BASE_URL=https://<HOSTNAME>/hac/application-pipeline -e CYPRESS_USERNAME="user1" -e CYPRESS_PASSWORD="user1" quay.io/konflux_ui_qe/konflux-ui-tests:latest
```

The container entrypoint checks for a mounted `/e2e` directory and runs tests from there when present; otherwise it uses the image-baked sources at `/tmp/e2e`. This detection applies to manual container runs only — Konflux integration pipelines always use the image-baked sources.

#### Passing arguments to Cypress

The cypress run command can be customized using flags, as per the [documentation](https://docs.cypress.io/guides/guides/command-line#cypress-run). To pass these into the entrypoint, simply add them to the end of your container run command.

For example, we can limit what spec files will be run:

```
$ podman run -e CYPRESS_KONFLUX_BASE_URL=https://<HOSTNAME>/hac/application-pipeline quay.io/konflux_ui_qe/konflux-ui-tests:latest --spec tests/component-lifecycle.spec.ts,tests/environment-config.spec.ts
```

Or if instead of using container environment variables, you prefer to pass them directly to cypress:

```
$ podman run quay.io/konflux_ui_qe/konflux-ui-tests:latest -e KONFLUX_BASE_URL=https://<HOSTNAME>/application-pipeline
```

There is no need for the `CYPRESS` prefix this way. Passing `KONFLUX_BASE_URL` is equivalent to setting a variable in the container called `CYPRESS_KONFLUX_BASE_URL`.

Keep in mind that it is the image tag that divides the command between the container setup on its left, and the entrypoint arguments on the right (those will be passed to Cypress).

#### Accessing test results

Test artifacts (reports, screenshots, videos, etc.) are only accessible to the host system if the appropriate container folder is mounted.

When running with local test code mounted, with the `-v <path to your e2e-tests>:/e2e:Z` option, all the test artifacts are available to the host at `<path to your e2e-tests>/cypress`.

When running the container with the included test code, the test artifacts are available inside the container at `/tmp/artifacts`. Mounting the folder, the host can then access the artifacts at the `<chosen path>`:

```
$ podman run -v <chosen path>:/tmp/artifacts:Z <environment variables> quay.io/konflux_ui_qe/konflux-ui-tests:latest
```

#### Building the image

To build the image locally, navigate to this folder and run (using your favorite container runtime)

```
$ podman build -f Containerfile -t <awesome tag>
```

#### Publishing the image

The image is published automatically after a change to this folder is pushed to the main. If however, the need arises to publish it manually, you will first need access to the `quay.io/konflux_ui_qe/konflux-ui-tests` repository, ask `Katka92` (kfoniok) for rights.

Of course, we will now need to build the image with the appropriate tag and push it (after logging in):

```
$ podman build -f Containerfile -t quay.io/konflux_ui_qe/konflux-ui-tests:mytag
$ podman login -u="$USERNAME" -p="$TOKEN" quay.io
$ podman push quay.io/konflux_ui_qe/konflux-ui-tests:mytag
```

## Tests on CI

Test automation allows us to test early in the process and discover bugs before pushing code to the staging environment.

Default suite on both systems: `tests/component-lifecycle.spec.ts` and `tests/environment-config.spec.ts`. Spec purpose docs live in [`test-docs/`](./test-docs/README.md). Coverage details are in [`docs/e2e-coverage.md`](../docs/e2e-coverage.md).

| Job type         | What it tests                                          | GitHub Actions                                                                                      | Konflux                                                  |
| ---------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `pr-check`       | PR UI image on a Kind cluster with local Konflux       | [`.github/workflows/pr-check.yaml`](../.github/workflows/pr-check.yaml)                             | IntegrationTest with `job-type=pr-check`                 |
| `periodic-local` | `main` against a freshly deployed Kind/local Konflux   | [`.github/workflows/periodic-job-local.yaml`](../.github/workflows/periodic-job-local.yaml) (daily) | CronJob + IntegrationTest with `job-type=periodic-local` |
| `periodic-stage` | `main` against the staging UI/backend (no Kind deploy) | [`.github/workflows/periodic-job-stage.yaml`](../.github/workflows/periodic-job-stage.yaml) (daily) | CronJob + IntegrationTest with `job-type=periodic-stage` |

Konflux IntegrationTest and CronJob definitions live in the [konflux-ui-tenant GitOps tree](https://gitlab.cee.redhat.com/releng/konflux-release-data/-/tree/main/tenants-config/auto-generated/cluster/stone-prd-rh01/tenants/konflux-ui-tenant) (`konflux-release-data`). Pipeline and task sources are in this repo under [`.integration-tests/`](../.integration-tests/).

### GitHub Actions — PR checks

Cypress E2E tests run on pull requests via [`.github/workflows/pr-check.yaml`](../.github/workflows/pr-check.yaml). Authors with write access start E2E by opening or updating the pull request. Other contributors need a repository member with write access to comment `/ok-to-test` and the full 40-character SHA of the current head. If the head changes, that comment does not approve the new commit. A repository member can rerun by commenting `/ok-to-test` with the current full SHA.

The job installs Konflux from the konflux-ci main branch and builds the PR's Konflux UI into an instrumented image loaded onto a Kind cluster (not pushed). It runs tests, gathers logs, and exposes them on the GitHub Action Summary page. Coverage is uploaded to Codecov when credentials are present.

> [!IMPORTANT]
> Changes to `pr-check.yaml` in a pull request do not change the workflow that decides whether E2E may run. That file is taken from the default branch. The deploy, test, and log actions used by the job come from the default branch too. The approved commit supplies `pr_check.sh`, the Dockerfiles, and the tests. Test a workflow change on a fork of the repository before merging.

Reusable composite actions live in [`.github/actions/`](../.github/actions/) (`konflux-ui-deploy-test`, `konflux-ui-e2e-test`, `generate-error-logs`) and are shared with the periodic workflows.

The test step runs `pr_check.sh`, which sets up the environment and executes Cypress. Changes to that script are picked up by the PR check. If `e2e-tests/Containerfile` or `entrypoint.sh` changed vs the target branch, the test image is rebuilt locally (not pushed). Environment variables are set and tests run with the PR's `e2e-tests/` tree mounted into the container.

### GitHub Actions — periodics

Periodics run on a schedule (`workflow_dispatch` is also supported) and report results to Slack (`#konflux-ui-job-reports`) via `pr_check.sh send-report`.

| Workflow                                                                                    | Schedule (UTC)    | Behavior                                                                                                               |
| ------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [`periodic-job-local.yaml`](../.github/workflows/periodic-job-local.yaml)                   | Daily `0 0 * * *` | Deploys Kind + Konflux (`JOB_TYPE=periodic-local`), runs the default suite with coverage, uploads Codecov, posts Slack |
| [`periodic-job-stage.yaml`](../.github/workflows/periodic-job-stage.yaml)                   | Daily `0 0 * * *` | Hits staging UI (`JOB_TYPE=periodic-stage`, no Kind deploy), runs the default suite, posts Slack                       |
| [`periodic-job-stage-features.yaml`](../.github/workflows/periodic-job-stage-features.yaml) | Manual only       | Staging feature-flag suite (`SUITE=features`)                                                                          |

Related maintenance workflows (not the Cypress suite itself): [`periodic-cleanup.yaml`](../.github/workflows/periodic-cleanup.yaml) (weekly GH/Quay cleanup), [`periodic-update.yaml`](../.github/workflows/periodic-update.yaml) (weekly merge of [konflux-ci/testrepo](https://github.com/konflux-ci/testrepo) into the [hac-test/testrepo](https://github.com/hac-test/testrepo) E2E template fork via `scripts/sync_testrepo_fork.sh`), and [`periodic-watch-changes.yaml`](../.github/workflows/periodic-watch-changes.yaml) (daily Slack alert when Kind-deploy related files change on `main`).

### Konflux integration pipeline

Konflux runs the same job types through [`.integration-tests/pipelines/e2e-main-pipeline.yaml`](../.integration-tests/pipelines/e2e-main-pipeline.yaml) and the [`run-e2e-konflux-ui`](../.integration-tests/tasks/run-e2e-konflux-ui.yaml) task. The pipeline is parameterized with `job-type` (`pr-check`, `periodic-local`, `periodic-stage`); IntegrationTests and CronJobs in GitOps supply the value.

Flow for `pr-check` and `periodic-local`:

1. `test-metadata` / `format-images` — resolve parallel build tags (`instrumented[-on-pr]-<sha>` for the UI under test, `e2e[-on-pr]-<sha>` for the Cypress runner). SNAPSHOT's primary `containerImage` is the non-instrumented digest and is not used for deploy.
2. `provision-kind-cluster` — Kind on AWS spot via the shared catalog task.
3. `deploy-konflux` — operator install; injects the instrumented UI into `deployment/proxy` (initContainer `copy-static-content`) with a pull secret so Kind can pull the private image.
4. `run-e2e-konflux-ui` — Cypress from the image-baked sources at `/tmp/e2e` (not a mounted checkout). Coverage when enabled; Cypress Cloud `--record` tagged by `job-type` when credentials exist.
5. `finally` — deprovision Kind; PR comment analysis for `pr-check`; Slack for periodics (skipped for `pr-check`).

For `periodic-stage`, Kind provision/deploy/deprovision are skipped; Cypress targets the staging UI URL directly.

The container entrypoint's `/e2e` vs `/tmp/e2e` check remains for manual local runs only — Konflux pipelines always use image-baked sources.

## Reporting issues

If you find a problem with the tests, feel free to open an issue at the [Konflux-UI Jira project](https://issues.redhat.com/projects/KFLUXUI). You can set the label as `qa` to indicate it is a quality problem.
