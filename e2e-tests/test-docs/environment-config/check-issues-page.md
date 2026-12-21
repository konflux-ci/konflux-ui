# Check Issues page

**Spec file:** `tests/environment-config.spec.ts`

**Describe block:** `Check Issues page`

**Implementation:** ✅ Implemented

## Purpose

Validates that the Issues page is reachable from the sidebar and renders the correct state
depending on cluster type: full page content (description, Overview/Issues tabs) against a
remote/staging cluster, versus a "service unavailable" state when running against a local
cluster where the Issues backend isn't supported.

## Scope & Assumptions

- Behavior branches on `Cypress.expose('LOCAL_CLUSTER')`, so this single test effectively
  covers two different UI states depending on the environment it runs in.

## Setup & Teardown

- None specific to this describe block.

## Test Cases

### ✅ `Checks the Issues dashboard`

- **Status:** Active
- **Purpose:** Verify the populated stage Issues dashboard, list filtering, and resolved-issue action behavior — populated content on a remote cluster, or a clear "unavailable" message locally.
- **Key assertions:**
  - Remote cluster:
    - ECP Policy Warnings, Latest issues, Issues by severity, Issues by status, and
      Conforma policy results cards render.
    - The issue name filter is visible.
    - With issues present, a nonexistent name produces the filtered empty state;
      with no issues, the no-data state renders.
    - With a resolved issue available, filtering by `RESOLVED` shows that row's
      Resolve action with `aria-disabled="true"`.
  - Local cluster: service-unavailable state + title are present instead.
