# 🧭 PipelineRun Metadata — Tech Docs

This document explains the **resource-scoped metadata layer** for PipelineRuns: how to read PipelineRun metadata (component, type, version...) across both Component models, how to build queries that any backend can execute, and how to extend the schema when a new label or annotation appears.

The design rationale — why schemas and semantic queries instead of raw label constants — lives in [ADR 0001](./adr/0001-resource-scoped-metadata-compatibility.md). This guide is the how-to companion: when to use each piece, and the correctness rules that break lists silently when skipped.

---

## 1. What lives where?

```
src/
  consts/
    pipelinerun-metadata.ts   # the schema — semantic fields → legacy/konflux bindings
  utils/
    pipelinerun-metadata.ts   # reads, style inference, query plans, client filters
```

| Export | Use when |
| ------ | -------- |
| `getPipelineRunMetadata` | Reading one field's value for display or logic |
| `inferPipelineRunMetadataStyle` | You have a run but no route context telling you its style |
| `buildPipelineRunListQueryPlan` | Fetching a list through `usePipelineRunsV2` — the common path |
| `toPipelineRunK8sQueryPlan` / `toPipelineRunTektonResultsFilter` | You need one backend's plan specifically (advanced) |
| `applyPipelineRunClientFilters` | Filtering the merged data a hook already returned |
| `pipelineRunMatchesMetadataFilters` | Checking one already-fetched run against exact-match filters — its `contains` is exact membership, empty `in`/`contains` operands reject the run, and `style` defaults to `'konflux'` (no transition read). Use `applyPipelineRunClientFilters` for free-text search and transition reads |

Parameter and return details live in the TSDoc on each declaration — this guide covers the decisions around them.

---

## 2. Core concepts

### The schema

[`pipelineRunMetadataSchema`](../src/consts/pipelinerun-metadata.ts) maps **semantic fields** to their bindings per style. Code never touches the raw keys:

```ts
component: {
  legacy: { key: 'appstudio.openshift.io/component', location: 'label' },
  konflux: { key: 'build.konflux-ci.dev/component', location: 'label' },
},
componentVersion: {
  legacy: { key: 'appstudio.openshift.io/version', location: 'label' },
  konflux: { key: 'build.konflux-ci.dev/version', location: 'annotation' },
},
```

- The **field name** (`component`, `pipelineType`, `componentVersion`, `scenario`, ...) is what hooks, columns, and filters reference. TypeScript derives `PipelineRunMetadataField` from the schema's keys, so a typo is a compile error.
- The **binding** records the key and whether it lives in labels or annotations. Location matters: Kubernetes/KubeArchive selectors can only match labels, so annotation-backed fields become client filters there automatically.
- A field **may omit a style** when no equivalent exists (ADR 0001 §1) — but the reader does not skip absent bindings yet, so every field currently declares both styles. A field omitting a style requires extending `getPipelineRunMetadata` first; today a read touching a missing binding would throw.
- The schema is the single source of truth. If a key is declared there, never read it through `PipelineRunLabel` — the schema's transition semantics would be bypassed.

### Styles and the transition read

`MetadataStyle` is `'legacy' | 'konflux'`. Every read is one of two shapes:

- **Style-scoped** — pass a style, read only that style's binding. Model-scoped views (a new Component model page, a legacy application page) know their style from the route.
- **Transition read** — omit the style: prefer the konflux binding, fall back to legacy, return `undefined` if neither exists. On dual-labelled runs the **new key wins**. This is what keeps legacy-only, konflux-only, and transition runs all rendering while the migration is underway.

### Model detection order (ADR 0001 §7)

Which style applies is chosen by, in order:

1. **Route context** — the page you're on serves one model;
2. **Resource GVK** — the resource kind itself;
3. **Last resort** — [`inferPipelineRunMetadataStyle`](#3-reading-metadata).

Feature flags never select a metadata contract.

---

## 3. Reading metadata

```ts
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';

// model-scoped view — the route gives you the style
const type = getPipelineRunMetadata(plr, 'pipelineType', 'konflux');

// transition read — works for every run, new key wins on dual-labelled runs
const component = getPipelineRunMetadata(plr, 'component');
```

`undefined` runs return `undefined` — the call sites' loading states — so no guarding needed.

**Inference is a last resort.** [`inferPipelineRunMetadataStyle`](../src/utils/pipelinerun-metadata.ts) exists for consumers that hold a bare run with no route context (the shared details-page actions in `pipelinerun-actions.tsx` are the reference caller). It returns `'konflux'` when the run carries any konflux binding, `'legacy'` otherwise — including for runs with no metadata at all, which preserves pre-schema behaviour.

It takes an optional field for **field-scoped** inference:

```ts
// run carries a konflux key for the component field but a legacy key for another
inferPipelineRunMetadataStyle(run, 'component'); // → 'konflux'
```

A transition run can carry a new key for one field and a legacy key for another (ADR 0001 §5); a selector built for one field must follow that field's bindings, not the run's overall style. Without the field argument, any field's konflux binding decides. Fields whose legacy and konflux keys are identical (the shared `scenario` label) never discriminate style.

---

## 4. Building a semantic query

```ts
import type { PipelineRunQuery } from '~/utils/pipelinerun-metadata';

const query: PipelineRunQuery = {
  style, // omit only for genuinely cross-model lists
  filters: [
    { field: 'pipelineType', operator: 'equals', value: PipelineRunType.BUILD },
    { field: 'component', operator: 'equals', value: componentName },
    ...(version ? [{ field: 'componentVersion', operator: 'equals', value: version }] : []),
  ],
};
```

| Operator | Operand | Compiles to | Use for |
| -------- | ------- | ----------- | ------ |
| `equals` | `value: string` | `matchLabels` / CEL `==` — never an array | A single known value (route params, enum types) |
| `in` | `values: string[]` | `matchLabels` for one value, `In` expression for many | Genuine sets (multi-select filter state) |
| `contains` | `values: string[]` | Always a client filter, every backend | Case-insensitive free-text search |

- **Empty operands are no-ops** (`''` for `equals`, `[]` for the others) — dropped by every converter, so conditional filters like the version above are safe.
- **`contains` is never pushed to Tekton Results**: CEL `.contains()` is case-sensitive and CEL has no Unicode case folding (ADR 0001 §3).
- **Style**: pass the view's style whenever the view serves one model. A style-less (mixed) query means "this list crosses models" and comes with real obligations — see §6.

The query covers **metadata conditions only**. Non-metadata conditions (event-type expressions, `filterByName`, `filterByCommit`, application labels) are passed as `selectorExtensions` alongside the plan — see the example below.

---

## 5. From query to backends

`buildPipelineRunListQueryPlan` is the one-call path for list fetching. [`useLatestPushBuildPipeline.ts`](../src/hooks/useLatestPushBuildPipeline.ts) is the reference implementation; the essentials:

```ts
const plan = buildPipelineRunListQueryPlan(query, PUSH_BUILD_EVENT_EXPRESSIONS);

const [runs, loaded, error, getNextPage, nextPageProps] = usePipelineRunsV2(namespace, {
  selector: plan.selector,
  filter: plan.tektonResultsFilter,
});

// MUST run before paginating, limiting, or reporting an empty result
const matching = applyPipelineRunClientFilters(runs ?? [], plan.clientFilters, query.style);
```

- Pass `plan.selector` as `selector` and `plan.tektonResultsFilter` as `filter`. The Tekton Results CEL pushes down annotation-backed `equals`/`in` conditions that Kubernetes selectors cannot express.
- **Apply `plan.clientFilters` to the hook's merged result** — every backend's data flows through the same array, and dropping the client filters returns over-broad results. Pass the **query's style** so client-side reads match the selector's.
- The builder is not a mixed-query validator — it **throws only when a style-less query produces per-style selectors**; a mixed query whose conditions are all client-side still returns a plan. List views are single-style by design: pass the `style` deliberately.

For per-backend work (e.g. hand-merging cluster and KubeArchive queries), `toPipelineRunK8sQueryPlan` and `toPipelineRunTektonResultsFilter` expose the same split. Their returned `clientFilters` carry the same MUST-apply contract.

---

## 6. Mixed queries and pagination

**Mixed (style-less) queries** are for views that genuinely list runs from both models:

- Kubernetes/KubeArchive get **one selector per style** on a single selector field; the caller must merge and deduplicate by `metadata.uid`. The legacy selector adds `newKey DoesNotExist` so dual-labelled runs aren't returned twice.
- If no filter qualifies for the per-style selectors, the plan returns an **empty `selectors` array** — no metadata condition is server-side executable. Query without a metadata selector and apply `clientFilters` to the results; an empty array never means "match nothing".
- Tekton Results gets **one CEL expression** that ORs the styles with the same new-key precedence.
- Only one field may drive the per-style selectors (ADR 0001 §5); every other style-dependent filter becomes a client filter evaluated with the transition read after merging.

**Pagination with client filters** (ADR 0001, "Pagination with client-side filters"):

- Do **not** pass `limit` to `usePipelineRunsV2` when the plan has client filters — a non-matching run can push out a matching one before you filter. Apply the limit *after* filtering.
- Keep fetching pages until you have enough matches or the source is exhausted; `hasNextPage` reflects the server cursor, not the filtered result.
- `limit: 1` shortcuts ("latest run for a version") are **invalid while a field is client-filtered** — scan instead, bounded by an explicit page budget. A budget bounds the scan, not the source: reaching it makes a "no match" answer inconclusive, so report it as such or keep scanning. See `MAX_SCAN_PAGES` in `useLatestPushBuildPipeline.ts`.

---

## 7. Adding a new field to the schema

When a service ships a new label or annotation (or renames one), it joins the schema:

**Step 1.** Add the entry to [`src/consts/pipelinerun-metadata.ts`](../src/consts/pipelinerun-metadata.ts):

```ts
myField: {
  legacy: { key: 'appstudio.openshift.io/my-field', location: 'label' },
  konflux: { key: 'build.konflux-ci.dev/my-field', location: 'annotation' },
},
```

**That's it for reads and queries.** Automatically:

- ✅ `getPipelineRunMetadata(run, 'myField')` works in both styles plus the transition read;
- ✅ `'myField'` becomes a valid `PipelineRunMetadataField` — filters, filter configs, and the client-filter applier accept it, type-checked;
- ✅ query plans route it correctly: label bindings go to selectors, annotation bindings to client filters (K8s/KubeArchive) and CEL (Tekton Results).

**Check before merging:**

- **Style inference**: a new konflux binding makes runs carrying it infer `'konflux'` via `inferPipelineRunMetadataStyle`. That's correct when the key is written only for new-model runs; if both models write it, the field cannot discriminate style (shared keys are skipped automatically only when both bindings use the *same* key).
- **Tests**: extend `src/utils/__tests__/pipelinerun-metadata.spec.ts` following the existing patterns — both styles, dual-key precedence, the K8s plan, the CEL output, and the client filter.

---

## 8. Correctness rules — the short list

```ts
// ✅ client filters applied to the merged result, with the query's style
const matching = applyPipelineRunClientFilters(runs ?? [], plan.clientFilters, query.style);

// ❌ trusting the selector alone — annotation-backed filters silently vanish
const matching = runs;
```

- ✅ `equals` for single values; ❌ wrapping a single value in an `in` array.
- ✅ Extend the schema for new keys; ❌ raw `PipelineRunLabel` reads for schema-declared fields.
- ✅ Pass `limit` only when `plan.clientFilters` is empty; otherwise filter first, limit after.
- ✅ Style from route context first; `inferPipelineRunMetadataStyle` only when nothing else knows.
- ❌ Never build cross-model lists by omitting `style` "to be safe" — mixed queries are a deliberate, costly mode (§6).

---

## Related docs

- [ADR 0001 — Resource-scoped metadata compatibility](./adr/0001-resource-scoped-metadata-compatibility.md) — design rationale and constraints
