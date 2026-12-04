import { PipelineRunLabel } from '~/consts/pipelinerun';
import { PipelineRunKind } from '~/types';
import { Selector } from '~/types/k8s';
import { textMatch } from '~/utils/text-filter-utils';
import { AND, EQ, IN, OR, escapeCelString } from './tekton-results';

export type MetadataStyle = 'legacy' | 'konflux';
export type MetadataLocation = 'label' | 'annotation';
export type MetadataBinding = { key: string; location: MetadataLocation };

export const pipelineRunMetadataSchema = {
  component: {
    legacy: { key: PipelineRunLabel.COMPONENT, location: 'label' },
    konflux: { key: 'build.konflux-ci.dev/component', location: 'label' },
  },
  pipelineType: {
    legacy: { key: PipelineRunLabel.PIPELINE_TYPE, location: 'label' },
    konflux: { key: 'pipelines.konflux-ci.dev/type', location: 'label' },
  },
  componentVersion: {
    legacy: { key: PipelineRunLabel.COMPONENT_VERSION, location: 'label' },
    konflux: { key: 'build.konflux-ci.dev/version', location: 'annotation' },
  },
} as const satisfies Record<string, Partial<Record<MetadataStyle, MetadataBinding>>>;

export type PipelineRunMetadataField = keyof typeof pipelineRunMetadataSchema;
export type PipelineRunMetadataOperator = 'in' | 'contains';
export type PipelineRunMetadataFilter = {
  field: PipelineRunMetadataField;
  operator: PipelineRunMetadataOperator;
  values: string[];
};
export type PipelineRunQuery = {
  filters: PipelineRunMetadataFilter[];
  style?: MetadataStyle; // omitted = mixed old/new
};

const STYLES: MetadataStyle[] = ['konflux', 'legacy']; // konflux first: new key wins

export type PipelineRunK8sQueryPlan = {
  selectors: Selector[];
  clientFilters: PipelineRunMetadataFilter[];
};

const readBinding = (run: PipelineRunKind, binding: MetadataBinding): string | undefined =>
  binding.location === 'label'
    ? run.metadata?.labels?.[binding.key]
    : run.metadata?.annotations?.[binding.key];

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

export const toPipelineRunK8sQueryPlan = (query: PipelineRunQuery): PipelineRunK8sQueryPlan => {
  // filters with no values are no-ops, mirroring expressionsToFilter
  const filters = query.filters.filter((filter) => filter.values.length > 0);
  const clientFilters: PipelineRunMetadataFilter[] = [];

  if (query.style) {
    const matchExpressions: Selector['matchExpressions'] = [];
    for (const filter of filters) {
      const binding = pipelineRunMetadataSchema[filter.field][query.style];
      if (filter.operator === 'in' && binding?.location === 'label') {
        matchExpressions.push({ key: binding.key, operator: 'In', values: filter.values });
      } else {
        clientFilters.push(filter);
      }
    }
    return {
      selectors: matchExpressions.length ? [{ matchExpressions }] : [],
      clientFilters,
    };
  }

  // mixed old/new: only one field may drive the per-style selectors (ADR 0001 §5)
  const selectorFilter = filters.find((filter) => {
    if (filter.operator !== 'in') return false;
    const bindings = pipelineRunMetadataSchema[filter.field];
    return bindings.legacy?.location === 'label' && bindings.konflux?.location === 'label';
  });
  if (!selectorFilter) return { selectors: [], clientFilters: filters };

  const { legacy, konflux } = pipelineRunMetadataSchema[selectorFilter.field];
  const selectors: Selector[] = [];
  if (konflux) {
    selectors.push({
      matchExpressions: [{ key: konflux.key, operator: 'In', values: selectorFilter.values }],
    });
  }
  if (legacy) {
    const matchExpressions = [
      { key: legacy.key, operator: 'In', values: selectorFilter.values },
      // the new key wins: exclude dual-labelled runs from the legacy query
      ...(konflux?.location === 'label' ? [{ key: konflux.key, operator: 'DoesNotExist' }] : []),
    ];
    selectors.push({ matchExpressions });
  }
  return { selectors, clientFilters: filters.filter((filter) => filter !== selectorFilter) };
};

export type PipelineRunTektonResultsPlan = {
  cel: string;
  clientFilters: PipelineRunMetadataFilter[];
};

const toCelField = (binding: MetadataBinding) =>
  `data.metadata.${binding.location}s["${binding.key}"]`;

// same key-absence idiom expressionsToFilter uses for DoesNotExist
const toCelKeyAbsent = (binding: MetadataBinding) =>
  `!data.metadata.${binding.location}s.contains("${binding.key}")`;

export const toPipelineRunTektonResultsFilter = (
  query: PipelineRunQuery,
): PipelineRunTektonResultsPlan => {
  const filters = query.filters.filter((filter) => filter.values.length > 0);
  const clientFilters: PipelineRunMetadataFilter[] = [];
  const expressions: string[] = [];

  for (const filter of filters) {
    // contains is always client-side: CEL .contains() is case-sensitive (ADR 0001 §3)
    if (filter.operator !== 'in') {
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
    const values = filter.values.map(escapeCelString);
    const match = (binding: MetadataBinding) => {
      const field = toCelField(binding);
      return values.length === 1 ? EQ(field, values[0]) : IN(field, values);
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

export const applyPipelineRunClientFilters = (
  runs: PipelineRunKind[],
  clientFilters: PipelineRunMetadataFilter[],
  style?: MetadataStyle,
): PipelineRunKind[] => {
  if (clientFilters.length === 0) return runs;
  return runs.filter((run) =>
    clientFilters.every((filter) => {
      if (filter.values.length === 0) return true;
      const value = getPipelineRunMetadata(run, filter.field, style);
      if (value === undefined) return false;
      return filter.operator === 'in'
        ? filter.values.includes(value)
        : filter.values.some((term) => textMatch(value, term));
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

export const buildPipelineRunListQueryPlan = (
  query: PipelineRunQuery,
  selectorExtensions?: Selector,
): PipelineRunListQueryPlan => {
  const k8sPlan = toPipelineRunK8sQueryPlan(query);
  if (k8sPlan.selectors.length > 1) {
    throw new Error('Mixed queries are not supported by list views (ADR 0001 §5)');
  }
  const trPlan = toPipelineRunTektonResultsFilter(query);

  const matchExpressions = [
    ...(k8sPlan.selectors[0]?.matchExpressions ?? []),
    ...(selectorExtensions?.matchExpressions ?? []),
  ];
  const selector: Selector = matchExpressions.length
    ? { ...selectorExtensions, matchExpressions }
    : { ...selectorExtensions };

  return {
    selector,
    tektonResultsFilter: trPlan.cel || undefined,
    clientFilters: [...new Set([...k8sPlan.clientFilters, ...trPlan.clientFilters])],
  };
};
