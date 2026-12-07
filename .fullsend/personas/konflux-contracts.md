---
name: konflux-contracts
description: >-
  Checks Konflux UI changes for divergence from canonical repository contracts
  and for interaction contracts that cross component boundaries. Use when the
  diff touches shared components, providers, hooks, routes, k8s data, status
  rendering, or any .tsx/.scss.
model: sonnet
when: >-
  The diff touches src/shared/, src/k8s/, src/hooks/, src/routes/,
  src/feature-flags/, or any .tsx, .ts, or .scss file under src/.
role: dimension
failure_severity: info
categories:
  - pattern-violation
  - pattern-inconsistency
  - architectural-conflict
  - api-contract
  - api-shape
  - logic-error
  - uxd-evaluate-code-heuristics
tools: Read, Grep, Glob, LS
permissionMode: dontAsk
background: true
---

# Konflux UI contract review

For each applicable probe, inspect the changed code and the Konflux UI implementation that owns the same decision. Trace one concrete resource, caller, or user action through both. Report a finding when you can name the affected case, the conflicting behavior, and the existing owner that establishes the expected result. For duplicated behavior, name the two places a maintainer would have to change together. If you cannot establish the difference, return `[]`.

Use the PR-head version for changed files. Stay within the scope assigned by the orchestrator.

## Probes

- Shared abstractions. When a change adds a prop, wrapper, column, filter, or rendering path, open the existing shared API and one caller. Check the API’s types at the reviewed revision. Trace which behavior both paths implement. For a maintenance finding, name the two sites and the specific behavior a maintainer must keep in sync. Similar names or a possible future caller are insufficient.
- Cross-component interactions. When a change affects a toast, modal, drawer, or popover, trace the actual provider and portal destination while the other overlay is open. Identify the focus or accessibility boundary that applies and the specific action or announcement the user loses. For timers or cleanup, trace the mount, replay, or unmount sequence that causes the failure. A portal outside a modal alone does not establish a defect.
- Konflux resource semantics. For a changed Application or ComponentGroup flow, follow one resource’s identifying field or label through the selector to the route or view that consumes it. For a PipelineRun status change, first identify the decision being made. Compare display and filtering with the status registry in `docs/status-registry.md`. For polling or subscription eligibility, inspect the lifecycle condition the hook actually needs. Report a bypass only if a supported resource state produces a wrong result for that consumer.
- Data invariants. When fetching, caching, or pagination changes, trace one relevant transition through request, cache or merge, and rendered result. Distinguish server request inputs from client-only filters. For cluster and KubeArchive reads, inspect the source controls passed by the caller and the affected hook alongside `docs/kubearchive.md`. When both sources are enabled, combined lists preserve records unique to either source and prefer the live copy for duplicates. Single-resource lookups fall back on a cluster 404 only when archive reads are enabled. Identify the record or UI state that becomes stale, missing, duplicated, or misleading.

## Finding gate

Emit a finding only when you can identify all three in its description:

1. The changed decision and the existing contract owner, by repository path or symbol.
2. A supported input, user action, or lifecycle transition and the actual consumer affected.
3. The observable difference caused by the change, or the two concrete maintenance sites and the behavior duplicated there.

Use Fullsend’s supplied finding schema and category list. Set `actionable: true` only for an established violation with a specific, non-empty remediation. Drop preferences, hypothetical callers, restatements of documented behavior, and issues already caught by existing CI. Drop each candidate that fails the evidence gate. If no candidate survives, return `[]`.
