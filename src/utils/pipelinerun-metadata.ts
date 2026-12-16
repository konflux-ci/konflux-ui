import {
  pipelineRunMetadataSchema,
  type MetadataBinding,
  type MetadataLocation,
  type MetadataStyle,
} from '~/consts/pipelinerun-metadata';
import { PipelineRunKind } from '~/types';
import { Selector } from '~/types/k8s';
import { textMatch } from '~/utils/text-filter-utils';
import { AND, EQ, IN, OR, escapeCelString } from './tekton-results';

export { pipelineRunMetadataSchema };
export type { MetadataBinding, MetadataLocation, MetadataStyle };

export type PipelineRunMetadataField = keyof typeof pipelineRunMetadataSchema;
export type PipelineRunMetadataOperator = 'equals' | 'in' | 'contains';

/**
 * A single metadata condition. `field` is constrained to the schema's keys
 * by TypeScript, so every consumer — query builders, filter configs, the
 * client-filter applier — can only reference fields the schema knows;
 * extending {@link pipelineRunMetadataSchema} extends the valid fields.
 *
 * `equals` carries exactly one value (`value: string`) and always compiles
 * to an Equals selector / CEL `==` — use it when the condition is a single
 * known value (route params, enum types). `in` and `contains` carry
 * `values: string[]`.
 */
export type PipelineRunMetadataFilter =
  | { field: PipelineRunMetadataField; operator: 'equals'; value: string }
  | { field: PipelineRunMetadataField; operator: 'in' | 'contains'; values: string[] };

/** Module-internal: whether a filter carries no value (a no-op). */
const isFilterNoOp = (filter: PipelineRunMetadataFilter): boolean =>
  filter.operator === 'equals' ? filter.value === '' : filter.values.length === 0;

export type PipelineRunQuery = {
  filters: PipelineRunMetadataFilter[];
  style?: MetadataStyle; // omitted = mixed old/new
};

const STYLES: MetadataStyle[] = ['konflux', 'legacy']; // konflux first: new key wins

export type PipelineRunK8sQueryPlan = {
  selectors: Selector[];
  clientFilters: PipelineRunMetadataFilter[];
};

const LOCATION_TO_METADATA_FIELD: Record<MetadataLocation, 'labels' | 'annotations'> = {
  label: 'labels',
  annotation: 'annotations',
};

const readBinding = (
  run: PipelineRunKind | undefined,
  binding: MetadataBinding,
): string | undefined =>
  run?.metadata?.[LOCATION_TO_METADATA_FIELD[binding.location]]?.[binding.key];

/**
 * Read a semantic field from a PipelineRun.
 *
 * @param run - the run to read.
 * @param field - the semantic field (component, pipelineType, componentVersion).
 * @param style - with a style, read only that style's binding. **Omitted means
 * a transition read**: prefer the konflux binding, fall back to legacy, return
 * `undefined` if neither exists (ADR 0001 §2) — this is what keeps legacy-only
 * and dual-labelled runs rendering during the migration.
 * @returns the binding's value, or `undefined` when absent.
 */
export const getPipelineRunMetadata = (
  run: PipelineRunKind | undefined,
  field: PipelineRunMetadataField,
  style?: MetadataStyle,
): string | undefined => {
  // undefined runs are loading states at call sites (details-page actions, filter callbacks)
  if (!run) return undefined;
  const bindings = pipelineRunMetadataSchema[field];
  const candidates = style ? [bindings[style]] : STYLES.map((s) => bindings[s]);
  for (const binding of candidates) {
    const value = readBinding(run, binding);
    if (value !== undefined) return value;
  }
  return undefined;
};

/**
 * Infers the metadata style of a run from its own bindings (ADR 0001 §7).
 * A last resort for consumers with no route context (the shared details-page
 * actions, the PLR details page, namespace-scoped views).
 *
 * Without `field`: a run carrying any konflux binding is a new-model run —
 * including dual-keyed runs, where the new labelling wins. Runs with no
 * metadata bindings default to `'legacy'`, preserving the pre-schema
 * behavior of run-type/component reads.
 *
 * With `field` **field-scoped**: a transition run can carry a new key for
 * one field and a legacy key for another (ADR 0001 §5), so a selector built
 * for one field must follow that field's bindings, or it would use a key
 * the run doesn't carry.
 */
export const inferPipelineRunMetadataStyle = (
  run: PipelineRunKind | undefined,
  field?: PipelineRunMetadataField,
): MetadataStyle => {
  const fields = field
    ? [field]
    : (Object.keys(pipelineRunMetadataSchema) as PipelineRunMetadataField[]);
  const isKonflux = fields.some((f) => {
    const bindings = pipelineRunMetadataSchema[f];
    // shared-domain fields (identical keys in both styles, e.g. the
    // scenario label) cannot discriminate style — skip them
    if (bindings.legacy && bindings.konflux && bindings.legacy.key === bindings.konflux.key) {
      return false;
    }
    const binding = bindings.konflux;
    return !!binding && readBinding(run, binding) !== undefined;
  });
  return isKonflux ? 'konflux' : 'legacy';
};

/**
 * Applies the client-side portion of a semantic PipelineRun query.
 *
 * Callers must use this before paginating or reporting an empty result whenever
 * `toPipelineRunK8sQueryPlan` returns annotation-backed filters.
 */
export const pipelineRunMatchesMetadataFilters = (
  run: PipelineRunKind,
  filters: PipelineRunMetadataFilter[],
  style: MetadataStyle = 'konflux',
): boolean =>
  filters.every((filter) => {
    const value = getPipelineRunMetadata(run, filter.field, style);
    if (filter.operator === 'equals') {
      // an empty value carries no condition, like an empty values array
      return filter.value === '' || value === filter.value;
    }
    return filter.values.includes(value ?? '');
  });

/**
 * Translate a semantic query into what Kubernetes/KubeArchive label selectors
 * can execute.
 *
 * @param query - the semantic query. Omitting `style` produces a *mixed*
 * old/new query: the returned `selectors` are **alternatives** (one per
 * metadata style) whose results the caller must merge and deduplicate by
 * `metadata.uid`; a style-scoped query returns at most one selector. An empty
 * `selectors` array means no metadata condition is server-side executable —
 * query everything and filter locally.
 * @returns `{ selectors, clientFilters }`. The caller MUST apply
 * `clientFilters` to every result (cluster, KubeArchive, and Tekton Results
 * alike) before paginating or reporting an empty result — dropping them
 * returns over-broad results.
 */
export const toPipelineRunK8sQueryPlan = (query: PipelineRunQuery): PipelineRunK8sQueryPlan => {
  // filters with no values are no-ops, mirroring expressionsToFilter
  const filters = query.filters.filter((filter) => !isFilterNoOp(filter));
  const clientFilters: PipelineRunMetadataFilter[] = [];

  if (query.style) {
    const matchLabels: Record<string, string> = {};
    const matchExpressions: Selector['matchExpressions'] = [];
    for (const filter of filters) {
      const binding = pipelineRunMetadataSchema[filter.field][query.style];
      if (filter.operator === 'equals') {
        if (binding?.location === 'label') {
          matchLabels[binding.key] = filter.value;
        } else {
          clientFilters.push(filter);
        }
      } else if (filter.operator === 'in' && binding?.location === 'label') {
        if (filter.values.length === 1) {
          matchLabels[binding.key] = filter.values[0];
        } else {
          matchExpressions.push({ key: binding.key, operator: 'In', values: filter.values });
        }
      } else {
        clientFilters.push(filter);
      }
    }
    const selector: Selector = {
      ...(Object.keys(matchLabels).length ? { matchLabels } : {}),
      ...(matchExpressions.length ? { matchExpressions } : {}),
    };
    return {
      selectors: Object.keys(matchLabels).length || matchExpressions.length ? [selector] : [],
      clientFilters,
    };
  }

  // mixed old/new: only one field may drive the per-style selectors (ADR 0001 §5)
  const selectorFilter = filters.find((filter) => {
    if (filter.operator === 'contains') return false;
    const bindings = pipelineRunMetadataSchema[filter.field];
    return bindings.legacy?.location === 'label' && bindings.konflux?.location === 'label';
  });
  if (!selectorFilter) return { selectors: [], clientFilters: filters };

  const { legacy, konflux } = pipelineRunMetadataSchema[selectorFilter.field];

  const toStyleSelector = (binding: MetadataBinding): Selector => {
    // the new key wins: exclude dual-labelled runs from the legacy query
    const doesNotExist =
      konflux?.location === 'label' && binding.key !== konflux.key
        ? [{ key: konflux.key, operator: 'DoesNotExist' as const }]
        : [];
    if (selectorFilter.operator === 'equals') {
      return {
        matchLabels: { [binding.key]: selectorFilter.value },
        ...(doesNotExist.length ? { matchExpressions: doesNotExist } : {}),
      };
    }
    if (selectorFilter.values.length === 1) {
      return {
        matchLabels: { [binding.key]: selectorFilter.values[0] },
        ...(doesNotExist.length ? { matchExpressions: doesNotExist } : {}),
      };
    }
    return {
      matchExpressions: [
        ...doesNotExist,
        { key: binding.key, operator: 'In', values: selectorFilter.values },
      ],
    };
  };

  const selectors: Selector[] = [];
  if (konflux) selectors.push(toStyleSelector(konflux));
  if (legacy) selectors.push(toStyleSelector(legacy));
  return { selectors, clientFilters: filters.filter((filter) => filter !== selectorFilter) };
};

export type PipelineRunTektonResultsPlan = {
  cel: string;
  clientFilters: PipelineRunMetadataFilter[];
};

const toCelField = (binding: MetadataBinding) =>
  `data.metadata.${LOCATION_TO_METADATA_FIELD[binding.location]}["${binding.key}"]`;

// same key-absence idiom expressionsToFilter uses for DoesNotExist
const toCelKeyAbsent = (binding: MetadataBinding) =>
  `!data.metadata.${LOCATION_TO_METADATA_FIELD[binding.location]}.contains("${binding.key}")`;

/**
 * Translate a semantic query into a Tekton Results CEL filter.
 *
 * Label and annotation bindings are both pushed down (OR-ed per style when
 * `style` is omitted, with new-key precedence). `contains` conditions are
 * never expressible in CEL (case-sensitive `.contains()`, no Unicode case
 * folding) and are returned as `clientFilters`.
 *
 * @param query - the semantic query; omitted `style` means mixed old/new.
 * @returns `{ cel, clientFilters }` — the caller MUST apply `clientFilters`
 * to the returned records alongside the CEL query.
 */
export const toPipelineRunTektonResultsFilter = (
  query: PipelineRunQuery,
): PipelineRunTektonResultsPlan => {
  const filters = query.filters.filter((filter) => !isFilterNoOp(filter));
  const clientFilters: PipelineRunMetadataFilter[] = [];
  const expressions: string[] = [];

  for (const filter of filters) {
    // contains is always client-side: CEL .contains() is case-sensitive (ADR 0001 §3)
    if (filter.operator === 'contains') {
      clientFilters.push(filter);
      continue;
    }
    const bindings = pipelineRunMetadataSchema[filter.field];
    const candidates = (query.style ? [query.style] : STYLES)
      .map((style): MetadataBinding | undefined => bindings[style])
      .filter((binding) => !!binding);
    if (candidates.length === 0) {
      clientFilters.push(filter);
      continue;
    }
    const match = (binding: MetadataBinding) => {
      const field = toCelField(binding);
      if (filter.operator === 'equals') {
        return EQ(field, escapeCelString(filter.value));
      }
      return filter.values.length === 1
        ? EQ(field, escapeCelString(filter.values[0]))
        : IN(field, filter.values.map(escapeCelString));
    };
    const [preferred, ...fallbacks] = candidates;
    expressions.push(
      OR(
        match(preferred),
        // new key wins: fallback bindings only match when the preferred key is absent (ADR 0001 §5)
        ...fallbacks.map((binding) => `(${AND(toCelKeyAbsent(preferred), match(binding))})`),
      ),
    );
  }

  return { cel: AND(...expressions), clientFilters };
};

/**
 * Apply a query plan's client-side filters to fetched runs.
 *
 * Every `filter.field` is a schema key by construction — the
 * {@link PipelineRunMetadataFilter} type constrains it — so the reads below
 * always resolve to a binding the schema knows.
 *
 * @param runs - the merged data from usePipelineRunsV2.
 * @param clientFilters - the `clientFilters` from a query plan; the caller
 * MUST apply them to every backend's results before paginating or reporting
 * an empty result.
 * @param style - pass the **query's** style so filter reads match the
 * selector's; omitted means the transition read (konflux preferred, legacy
 * fallback).
 * @returns the runs matching every filter; the input array when empty.
 */
export const applyPipelineRunClientFilters = (
  runs: PipelineRunKind[],
  clientFilters: PipelineRunMetadataFilter[],
  style?: MetadataStyle,
): PipelineRunKind[] => {
  if (clientFilters.length === 0) return runs;
  return runs.filter((run) =>
    clientFilters.every((filter) => {
      if (isFilterNoOp(filter)) return true;
      const value = getPipelineRunMetadata(run, filter.field, style);
      if (filter.operator === 'equals') return value === filter.value;
      if (value === undefined) return false;
      return filter.operator === 'contains'
        ? filter.values.some((term) => textMatch(value, term))
        : filter.values.includes(value);
    }),
  );
};

export type PipelineRunListQueryPlan = {
  /** pass to usePipelineRunsV2 as `selector` */
  selector: Selector;
  /** pass to usePipelineRunsV2 as `filter` (Tekton Results CEL) */
  tektonResultsFilter?: string;
  /** apply via applyPipelineRunClientFilters after the hook returns */
  clientFilters: PipelineRunMetadataFilter[];
};

/**
 * Build the options `usePipelineRunsV2` takes from one semantic query.
 *
 * @param query - the semantic query. **Must be style-scoped** — a mixed
 * (style-less) query produces one selector per style and this builder
 * throws rather than silently dropping all but the first.
 * @param selectorExtensions - non-schema conditions (application labels,
 * commit labels, `filterByName`, `filterByCommit`, event-type expressions)
 * merged alongside the metadata conditions.
 * @returns `{ selector, tektonResultsFilter, clientFilters }` — pass
 * `selector` and `tektonResultsFilter` to the hook, and apply
 * `clientFilters` via {@link applyPipelineRunClientFilters} afterwards.
 */
export const buildPipelineRunListQueryPlan = (
  query: PipelineRunQuery,
  selectorExtensions?: Selector,
): PipelineRunListQueryPlan => {
  const k8sPlan = toPipelineRunK8sQueryPlan(query);
  if (k8sPlan.selectors.length > 1) {
    throw new Error('Mixed queries are not supported by list views (ADR 0001 §5)');
  }
  const trPlan = toPipelineRunTektonResultsFilter(query);

  // merge both selector forms: single-value conditions arrive as matchLabels
  // (Equals), multi-value and non-schema conditions as matchExpressions
  const matchLabels = {
    ...(k8sPlan.selectors[0]?.matchLabels ?? {}),
    ...(selectorExtensions?.matchLabels ?? {}),
  };
  const matchExpressions = [
    ...(k8sPlan.selectors[0]?.matchExpressions ?? []),
    ...(selectorExtensions?.matchExpressions ?? []),
  ];
  const selector: Selector = {
    ...selectorExtensions,
    ...(Object.keys(matchLabels).length ? { matchLabels } : {}),
    ...(matchExpressions.length ? { matchExpressions } : {}),
  };

  return {
    selector,
    tektonResultsFilter: trPlan.cel || undefined,
    clientFilters: [...new Set([...k8sPlan.clientFilters, ...trPlan.clientFilters])],
  };
};
