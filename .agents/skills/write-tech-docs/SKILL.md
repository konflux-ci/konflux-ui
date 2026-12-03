---
name: write-tech-docs
description: Guides authors writing Konflux UI technical guides for contributors. Use when documenting how to implement, extend, or troubleshoot the UI, or when deciding whether a code change needs a guide update.
---

# Write Konflux UI technical guides

## Overview

Help the next contributor make an implementation decision. A guide earns its place when it explains which approach to take, why it works, or how to diagnose a problem.

## When to use

- Use this skill to write or revise a contributor guide, including when a change makes existing advice inaccurate.
- For a change confined to a hook or utility's caller contract, follow the [TSDoc guideline](../../../docs/guidelines/hooks-and-data-fetching.md#documenting-exported-hooks-and-utilities) at the declaration. A routine addition to a registry can ship with zero Markdown edits.

## Workflow

1. Name the task the next contributor faces. Use the [documentation bookmarks](../../../docs/BOOKMARKS.md) to find the guide they would consult. If it already gives the right advice, leave it as written.
2. Trace the choice through the implementation and a representative caller or test. Identify the condition that changes what the contributor should do.
3. Update the relevant passage. Give the reader an entry point, explain the choice, and keep examples that show how the pieces work together. Create a guide when a distinct task has no suitable home, and add a row for it to the matching table in the [documentation bookmarks](../../../docs/BOOKMARKS.md). Link to declarations for caller contracts and to registries or configuration for current entries.

For example, a PipelineRun's queue label can survive admission. A contributor adding queue position to a view needs to know why the view checks the derived Queued status and what to display when position data is unavailable. The hook declaration explains its return fields.

## Common rationalizations

| Rationale                                       | What to check                                                                                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| “Every new entry needs a docs row.”             | Would someone adding the next entry follow a different procedure? If so, update that procedure. The registry already records the entry.        |
| “Readers can look everything up in the source.” | Can a contributor tell when to use the API and what to do in the exceptional case? Keep the example or explanation that answers that question. |

## Red flags

- A guide repeats each parameter or return field, and removing those rows costs the reader no implementation advice. Replace the duplicated rows with a link to the declaration.
- The only guide change is a new name copied from a registry. Check whether the existing instructions still work for that entry.

## Verification

- [ ] For each guide edit, identify a contributor question and the passage or example that answers it. For a decision to skip a guide edit, check that the existing workflow still applies.
- [ ] Check the documented behavior against a caller or test, and follow each new source link to its target.
