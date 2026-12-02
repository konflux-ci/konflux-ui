---
name: unslop
description: Cleans up generated or verbose Konflux UI code while preserving caller behavior. Use when writing or editing code, or making a final pass over your own diff for redundant comments, helpers, logic, or styles.
---

# Konflux UI Unslop

## Overview

Simplify the code you are changing while preserving caller behavior and project conventions.

## When to Use

- While generating or editing Konflux UI code.
- After finishing a feature, bug fix, refactor, or test change.
- Before asking for review or opening a PR.

Do not use this skill to review someone else’s PR.

## Workflow

1. Inspect the working diff, or the files or directories the user named. Read the full changed files to understand the surrounding code.
2. Start with [the documentation bookmarks](../../../docs/BOOKMARKS.md) and open the guidelines relevant to those files.
3. Apply the checklist to code you are changing. Leave unrelated cleanup and changes to public contracts for a separate task.

## Cleanup checklist

### Remove generated-looking code

- Delete comments that merely restate the code or narrate the task. Keep comments that explain a non-obvious invariant or constraint.
- Move design history out of code comments when it does not explain current behavior.
- Delete defensive checks only when the type and runtime contract rule out the case.
- Inline one-caller helpers only when the call site becomes clearer and the helper does not mark a useful domain boundary.
- Rename vague identifiers when their meaning is unclear in context.
- Replace nested ternaries with a data map, `switch`, or extracted named condition when clearer.
- Remove commented-out code, debug logs, and unused imports.
- Remove speculative options, parameters, and abstractions with no present use, while preserving public contracts.

### Reuse existing logic

- Replace duplicated logic with an existing shared utility, hook, or component when one fits.
- Prefer `textMatch` or `filterByText` over hand-rolled filtering.
- Use `TableV2` for new list or table views; do not migrate unrelated existing tables during cleanup.
- Prefer the shared filter, saved-view, and status-registry systems over local reimplementations.
- Prefer data-driven objects or arrays over long `if`/`else` chains.
- Extract logic when it has a concrete second consumer or a clear domain boundary.
- Keep data fetching, state, presentation, styling, and side effects separable.

### Prefer PatternFly and shared components

Before keeping custom SCSS or inline styles, follow the styling decision order in `docs/guidelines/patternfly-guidelines.md`. Check relevant PatternFly v6 documentation and existing shared components for an equivalent.

Name the exact replacement before changing custom styling. If there is no equivalent, keep the style. Follow the repository's co-located SCSS, BEM, and token conventions when editing it.

## Common Rationalizations

| Rationale                                | What to check                                                                                                                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| “The shared helper does the same thing.” | Compare its defaults with the existing call site.                                                                                                                                                                        |
| “The signature already documents this.”  | Check what a caller could learn from the comment alone. Keep those details at the declaration using the [TSDoc guideline](../../../docs/guidelines/hooks-and-data-fetching.md#documenting-exported-hooks-and-utilities). |

## Red Flags

- A filtering change introduces `textMatch` with its default trimming even though callers can search for literal leading or trailing spaces.
- A removed `@returns` block was the only place a caller could learn that a legacy null input yields an empty list.

## Verification

- [ ] Re-read the diff and full changed files. Check that each cleanup preserves behavior and public contracts.
- [ ] Run [file-scoped lint and type checks](../../../docs/guidelines/single-file-verification.md) and any related targeted tests.
- [ ] If the change could affect rendered behavior, inspect the component or route.

## Output

Report:

- files cleaned,
- categories of cleanup applied,
- evidence that behavior was preserved, or the remaining uncertainty,
- verification commands run and their results.

If no cleanup is needed, say so explicitly.
