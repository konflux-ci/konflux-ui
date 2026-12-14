# 2. Bundle-size enforcement policy

Date: 2026-12-14

## Status

Accepted

## Context

Konflux UI is a production React SPA. Bundle size is a proxy for browser work: bytes transferred, decompressed, parsed, and executed. This policy protects user-visible load time; it does not try to minimize PR size. A PR's aggregate growth is only a proxy for cumulative payload drift across chunks.

CI already measures configured chunks with `size-limit`, but its ceiling-only policy has two problems:

- Small, routine changes can repeatedly push a chunk toward its ceiling without forcing a decision about cumulative growth.
- A large change can hide its real cost behind an arbitrary ceiling bump.

Per-chunk ceilings are the primary UX guard because each configured chunk is an asset the browser loads. They do not, however, make the total cost of a PR visible or prevent gradual drift across multiple chunks.

## Decision

Adopt a hybrid bundle-size policy with two independently enforced gates.

1. **Keep per-chunk absolute ceilings as the primary UX guard.** `.size-limit.json` remains the source of truth for the current chunk budgets and the individual hard limits that prevent a chunk from growing without a visible, justified change.
2. **Enforce a relative growth gate.** A PR may not increase the total gzip size of all measured chunks by more than **2048 bytes** versus its merge base. A reduction in one chunk can offset growth in another within this budget, but every chunk must still remain below its own ceiling.
3. **Use one trusted comparison config.** Base and PR measurements must use a merged config derived from both versions of `.size-limit.json`:
   - Include every check from either side and preserve a stable check identity, so deleting or renaming a check cannot hide a chunk.
   - For a check present on both sides, include the union of its base and PR paths.
   - Build and measure both sides with the same production build command, Node version, gzip setting, and merged measurement config.
   - Report per-check sizes and the total delta so reviewers can see where growth occurred.
4. **Require an explicit exception.** Intentional growth beyond either gate needs a maintainer-approved change to the relevant budget or growth-gate constant in the same PR. The PR must explain the user-visible reason for the growth and why the accepted alternative is not viable. Splitting a PR is not an exception mechanism.
5. **Keep policy and values separate.** This ADR records the durable policy. `.size-limit.json` records current chunk ceilings, and the future growth-gate configuration records the current total-growth limit; either can be adjusted through the explicit exception process without rewriting the policy.

The two gates intentionally overlap. This preserves local load-time budgets while bounding cumulative payload drift.

## Follow-up phases

1. Add the trusted merge-base comparison and hard 2048-byte failure to CI.
2. Add a **1024-byte warning threshold** before the hard failure so reviewers see approaching growth earlier.
3. Track bundle-size trends on `main` to expose long-term drift beyond per-PR growth.
4. Add route-level and initial-payload budgets so local costs are visible instead of being offset inside the total.
5. Harden the comparison report and cache base bundle measurements to reduce noise and CI cost.

## Alternatives considered

- **Absolute-only enforcement** — simple and stable, but it allows slow drift under each ceiling and turns legitimate, small growth into frequent ceiling bumps.
- **Relative-only enforcement** — catches per-PR growth, but it can miss a chunk that crosses a critical ceiling while another chunk shrinks.
- **No bundle-size gate** — fastest to merge, but it gives up review safety and lets long-term payload cost grow unnoticed.
- **Splitting PRs as the exception path** — moves the burden onto review mechanics and can hide a legitimate size decision instead of making it explicit.
- **Optimizing for PR review convenience rather than user load time** — reduces review friction, but it optimizes a proxy rather than the user-visible outcome and allows payload growth to reach users.

## Consequences

- A PR fails when either its total growth exceeds 2048 bytes or any measured chunk exceeds its ceiling.
- Small, routine changes can merge without changing a ceiling as long as total growth stays within the budget.
- Large intentional growth becomes visible and requires an explicit, reviewed exception.
- Offsetting growth between chunks is allowed within the total budget, but it can still hide local route costs until route-level budgets are added.
- Bundle-size enforcement is more complex than absolute-only or relative-only enforcement, so the merged comparison config and reporting must remain trusted and tested.

## Links

- [Bundle Size Budgets](../bundle-size-budgets.md)
- [size-limit configuration](../../.size-limit.json)
