import * as React from 'react';
import ColumnManagement from '~/components/ColumnManagement/ColumnManagement';
import {
  plrEventTypeFilterConfig,
  plrNameSearchConfig,
  plrStatusFilterConfig,
  plrTypeFilterConfig,
  plrVersionFilterConfig,
} from '~/components/PipelineRunsPage/pipelineRunFilterConfigs';
import {
  plrActionsColumn,
  plrDurationColumn,
  plrNameColumn,
  plrStartedColumn,
  plrStatusColumn,
  plrTestOutputColumn,
  plrTriggerReferenceColumn,
  plrTypeColumn,
  plrVulnerabilitiesColumn,
} from '~/components/PipelineRunsPage/PipelineRunsColumns';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import {
  defineFilters,
  FilterToolbar,
  useFilteredData,
  useFilterState,
} from '~/shared/components/Filter';
import { SortDropdown, Table, TableContainer } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { PipelineRunKind } from '~/types';
import {
  PIPELINE_RUN_EVENT_TYPE_OPTIONS,
  PIPELINE_RUN_TYPE_OPTIONS,
} from '~/utils/pipeline-run-filter-utils';
import {
  getPipelineRunMetadata,
  pipelineRunMetadataSchema,
  toPipelineRunTektonResultsFilter,
} from '~/utils/pipelinerun-metadata';
import { PLRStatus } from '~/utils/plr-status-config';
import PipelineRunEmptyStateV2 from '../PipelineRunEmptyStateV2';

const COLUMN_STATE_KEY = 'component-activity-pipeline-runs';
const KONFLUX_COMPONENT_LABEL = pipelineRunMetadataSchema.component.konflux.key;
const TABLE_META = { pipelineRunMetadataStyle: 'konflux' } as const;

const pipelineRunsColumns = [
  plrNameColumn,
  plrStartedColumn,
  plrVulnerabilitiesColumn,
  plrDurationColumn,
  plrStatusColumn,
  plrTestOutputColumn,
  {
    ...plrTypeColumn,
    accessorFn: (row: PipelineRunKind) =>
      getPipelineRunMetadata(row, 'pipelineType', 'konflux') ?? '',
  },
  plrTriggerReferenceColumn,
  plrActionsColumn,
];

const typeFilterConfig = {
  ...plrTypeFilterConfig,
  mode: 'client',
  filterFn: (item: PipelineRunKind, values: string[]) =>
    values.includes(getPipelineRunMetadata(item, 'pipelineType', 'konflux') ?? ''),
} as const;

const filterConfigs = defineFilters<PipelineRunKind>()([
  plrNameSearchConfig,
  plrVersionFilterConfig,
  plrStatusFilterConfig,
  typeFilterConfig,
  plrEventTypeFilterConfig,
] as const);

// A version page is already scoped to one version, so it omits the version filter.
const versionPageFilterConfigs = defineFilters<PipelineRunKind>()([
  plrNameSearchConfig,
  plrStatusFilterConfig,
  typeFilterConfig,
  plrEventTypeFilterConfig,
] as const);

type PipelineRunsListViewPropsV2 = {
  componentName: string;
  versionName?: string;
};

const PipelineRunsListViewV2: React.FC<PipelineRunsListViewPropsV2> = ({
  componentName,
  versionName,
}) => {
  const namespace = useNamespace();
  const configs = versionName ? versionPageFilterConfigs : filterConfigs;
  const { filterValues, clientFilterValues, isFiltered, clearAll } = useFilterState(configs);
  const nameFilter = filterValues.name;
  const eventTypeFilter = filterValues.eventType;

  const [component, compLoaded, compError] = useComponentV2(namespace, componentName, true);

  const tektonResultsFilter = React.useMemo(
    () =>
      versionName
        ? toPipelineRunTektonResultsFilter({
            style: 'konflux',
            filters: [{ field: 'componentVersion', operator: 'in', values: [versionName] }],
          }).cel
        : undefined,
    [versionName],
  );

  const [pipelineRuns, plrLoaded, plrError, getNextPage, { isFetchingNextPage, hasNextPage }] =
    usePipelineRunsV2(
      compLoaded && !compError ? namespace : null,
      React.useMemo(
        () => ({
          selector: {
            filterByCreationTimestampAfter: component?.metadata?.creationTimestamp,
            filterByName: nameFilter || undefined,
            matchLabels: { [KONFLUX_COMPONENT_LABEL]: componentName },
            ...(eventTypeFilter.length > 0 && {
              matchExpressions: [
                {
                  key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL,
                  operator: 'In',
                  values: eventTypeFilter,
                },
              ],
            }),
          },
          ...(tektonResultsFilter && { filter: tektonResultsFilter }),
        }),
        [
          component?.metadata?.creationTimestamp,
          componentName,
          nameFilter,
          eventTypeFilter,
          tektonResultsFilter,
        ],
      ),
    );

  const versionPipelineRuns = React.useMemo(
    () =>
      (pipelineRuns ?? [])
        .filter(
          (plr) =>
            !versionName ||
            getPipelineRunMetadata(plr, 'componentVersion', 'konflux') === versionName,
        )
        .sort((a, b) =>
          String(b.status?.startTime || '').localeCompare(String(a.status?.startTime || '')),
        ),
    [pipelineRuns, versionName],
  );

  const filterOptions = React.useMemo(
    () => ({
      version: (component?.spec?.source?.versions ?? [])
        .map(({ name }) => ({ value: name, label: name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      status: PLRStatus.filterOptions,
      type: PIPELINE_RUN_TYPE_OPTIONS,
      eventType: PIPELINE_RUN_EVENT_TYPE_OPTIONS,
    }),
    [component?.spec?.source?.versions],
  );

  // KubeArchive ignores the version CEL filter, so a page can hold only other versions.
  // The table that drives infinite scroll is not mounted while nothing matches.
  const isSearchingVersionRuns =
    !!versionName && plrLoaded && !plrError && versionPipelineRuns.length === 0 && !!hasNextPage;

  React.useEffect(() => {
    if (isSearchingVersionRuns && !isFetchingNextPage) {
      getNextPage?.();
    }
  }, [isSearchingVersionRuns, isFetchingNextPage, getNextPage]);

  const { filteredData } = useFilteredData(configs, versionPipelineRuns, clientFilterValues);

  const error = compError ?? plrError;
  if (error) {
    return getErrorState(
      error,
      compError ? compLoaded : plrLoaded,
      'pipeline runs',
      false,
      compError
        ? undefined
        : {
            504: "Couldn't load pipeline history (request timed out). Recent runs on the cluster may still exist. This is usually a slow history/archive query, not a cluster outage.",
          },
    );
  }

  return (
    <TableContainer
      data={filteredData}
      unfilteredData={versionPipelineRuns}
      loaded={compLoaded && plrLoaded && !isSearchingVersionRuns}
      emptyState={<FilteredEmptyState onClearFilters={clearAll} />}
      noDataState={
        isFiltered ? <FilteredEmptyState onClearFilters={clearAll} /> : <PipelineRunEmptyStateV2 />
      }
      toolbar={
        (isFiltered || versionPipelineRuns.length > 0) && (
          <FilterToolbar configs={configs} options={filterOptions}>
            <SortDropdown columns={pipelineRunsColumns} columnStateKey={COLUMN_STATE_KEY} />
            <ColumnManagement
              columns={pipelineRunsColumns}
              columnStateKey={COLUMN_STATE_KEY}
              showColumnManagement
            />
          </FilterToolbar>
        )
      }
    >
      <Table
        data={filteredData}
        columns={pipelineRunsColumns}
        getRowId={(row) => row.metadata?.uid ?? row.metadata?.name ?? ''}
        aria-label="Pipeline runs"
        columnStateKey={COLUMN_STATE_KEY}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={getNextPage}
        enableSorting
        meta={TABLE_META}
      />
    </TableContainer>
  );
};

export default PipelineRunsListViewV2;
