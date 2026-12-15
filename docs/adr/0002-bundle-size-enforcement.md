# 2. Bundle-size enforcement policy

Date: 2026-12-14

## Status

Accepted

## Context

Konflux UI's bundle size is primarily a user-experience concern. The browser must download, decompress, parse, and execute the bytes needed for the initial load and each route. A large chunk therefore remains a user-visible problem even when the PR introducing it is small.

Per-chunk ceilings are the primary UX guard because they bound the assets the browser actually loads. Ceiling-only enforcement still has one blind spot: small growth can accumulate across PRs and gradually increase payload size.

## Decision

Adopt a hybrid bundle-size policy whose primary objective is user-visible load time.

1. **Keep per-chunk absolute ceilings as the primary UX guard.** `.size-limit.json` remains the source of truth for the current chunk budgets and the individual hard limits that protect the assets the browser loads.
2. **Add a secondary per-PR growth limit.** A PR may not increase the total gzip size of all measured chunks by more than **2048 bytes** versus its merge base. This limit slows payload drift by making each increase visible and bounded, but it does not cap cumulative growth across PRs: the per-chunk ceilings remain the only cumulative hard bound, and trend tracking on `main` (follow-up phase 4) exposes long-term drift. It is not the policy's main goal. A reduction in one chunk can offset growth in another within this budget, but every chunk must still remain below its own ceiling.
3. **Use one trusted comparison config.** Base and PR measurements must use a merged config derived from both versions of `.size-limit.json`:
   - Include every check from either side and preserve a stable check identity, so deleting or renaming a check cannot hide a chunk.
   - For a check present on both sides, include the union of its base and PR paths.
   - Build and measure both sides with the same production build command, Node version, gzip setting, and merged measurement config.
   - Report per-check sizes and the total delta so reviewers can see where growth occurred.
4. **Require an explicit exception.** Intentional growth beyond either gate needs a maintainer-approved change to the relevant budget or growth-gate constant in the same PR. The PR must explain the user-visible reason for the growth and why the accepted alternative is not viable.
5. **Keep policy and values separate.** This ADR records the durable policy. `.size-limit.json` records current chunk ceilings, and the growth-gate configuration (added in follow-up phase 1) will record the current per-PR growth limit; either can be adjusted through the explicit exception process without rewriting the policy.

The two gates intentionally overlap: local load-time budgets remain authoritative, while the per-PR growth limit slows cumulative payload drift.

CI currently enforces only the per-chunk ceilings. The per-PR growth limit, its trusted comparison config, and its configuration are follow-up work.

## Follow-up phases

1. Add the trusted merge-base comparison and hard 2048-byte failure to CI.
2. Add route-level and initial-payload budgets so user-experience costs are visible and bounded at the asset the browser loads.
3. Add a **1024-byte warning threshold** before the hard failure so approaching drift is visible.
4. Track bundle-size trends on `main` to expose long-term payload growth.
5. Harden the comparison report and cache base bundle measurements to reduce noise and CI cost.

## Alternatives considered

- **Absolute-only enforcement** — protects individual chunks, but cumulative growth can drift until ceilings are repeatedly raised.
- **Relative-only enforcement** — controls total growth, but it can miss a chunk that crosses a critical user-visible load-time threshold while another chunk shrinks.
- **Advisory-only reporting** — makes trends visible without enforcing them, but it leaves the resulting cost to users until someone acts on the report.
- **No bundle-size gate** — makes changes easier to land, but it shifts the cost of unchecked payload growth to users.

## Consequences

- Today, a PR fails when any measured chunk exceeds its ceiling. After follow-up phase 1 lands, a PR also fails when its total growth exceeds 2048 bytes.
- Per-chunk ceilings remain the primary protection for initial load and route load.
- Intentional growth becomes explicit and reviewable through the exception process.
- Offsetting growth between chunks is allowed within the total budget, but it can still hide local route costs until route-level budgets are added.
- The merged comparison config and reporting must remain trusted and tested because both gates depend on them.

## Links

- [Bundle Size Budgets](../bundle-size-budgets.md)
- [size-limit configuration](../../.size-limit.json)
