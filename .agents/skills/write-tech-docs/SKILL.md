---
name: write-tech-docs
description: Write or update Konflux UI repository guides when a feature introduces or changes how contributors implement, extend, or troubleshoot the UI. Use when deciding whether a code change needs a guide update.
---

# Write Konflux UI technical guides

What would a contributor do differently after reading this? Identify the task and verify the advice against the implementation, a representative caller, or a test.

- **Guides** explain choices, constraints, and workflows across components. Name the entry point readers should use. Keep practical examples that show how pieces work together.
- **Declarations** own hook and utility contracts. Follow the [project’s TSDoc guideline](../../../docs/guidelines/hooks-and-data-fetching.md#documenting-exported-hooks-and-utilities). If a guide lists every parameter or return field, check what decision the list helps a caller make. Replace rows that merely repeat the declaration with a source link. Keep examples that show how to use the API.
- **Registries and configuration** list available entries and their settings. Point readers there for the current list. Explain how to choose or add an entry when that takes project knowledge.

Update the relevant guide when contributors have a new choice to make, a new workflow to follow, or existing advice has become inaccurate. Create a guide when a distinct task has no suitable home. An addition that follows an established pattern can ship with zero Markdown edits.

For example, a contributor adding queue position to a PipelineRun view needs to know that the queue label can survive admission. Explain why the view checks the derived Queued status and keeps showing it when position data is unavailable. The hook declaration explains what each return field means.
