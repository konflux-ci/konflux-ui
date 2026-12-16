import React, { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Button, EmptyState, EmptyStateBody } from '@patternfly/react-core';
import ColumnManagement from '~/components/ColumnManagement/ColumnManagement';
import {
  plrNameSearchConfig,
  plrStatusFilterConfig,
  plrTypeFilterConfig,
  plrEventTypeFilterConfig,
} from '~/components/PipelineRunsPage/pipelineRunFilterConfigs';
import { konfluxPipelineRunsColumns } from '~/components/PipelineRunsPage/PipelineRunsColumns';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { IfFeature } from '~/feature-flags/hooks';
import { useComponentGroup } from '~/hooks/useComponentGroups';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { RouterParams } from '~/routes/utils';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import {
  defineFilters,
  useFilterState,
  useFilteredData,
  FilterToolbar,
} from '~/shared/components/Filter';
import ListLayout from '~/shared/components/list-layout/ListLayout';
import { Table, TableContainer, SortDropdown } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { PipelineRunKind } from '~/types';
import {
  filterPipelineRunsByComponentVersions,
  getComponentGroupVersionMap,
} from '~/utils/component-group-utils';
import {
  PIPELINE_RUN_TYPE_OPTIONS,
  PIPELINE_RUN_EVENT_TYPE_OPTIONS,
} from '~/utils/pipeline-run-filter-utils';
import {
  applyPipelineRunClientFilters,
  buildPipelineRunListQueryPlan,
  PipelineRunMetadataFilter,
  PipelineRunQuery,
} from '~/utils/pipelinerun-metadata';
import { PLRStatus } from '~/utils/plr-status-config';

const COLUMN_STATE_KEY = 'component-group-pipeline-runs';
const TABLE_META = { pipelineRunMetadataStyle: 'konflux' } as const;
const filterConfigs = defineFilters<PipelineRunKind>()([
  plrNameSearchConfig,
  plrStatusFilterConfig,
  plrTypeFilterConfig,
  plrEventTypeFilterConfig,
] as const);

export const ComponentGroupPipelineRunsTab: React.FC = () => {
  const { groupName } = useParams<RouterParams>();
  const namespace = useNamespace();
  const [group, groupLoaded, groupError] = useComponentGroup(namespace, groupName, true);
  const componentVersions = useMemo(
    () => getComponentGroupVersionMap(group?.spec.components ?? []),
    [group?.spec.components],
  );
  const { filterValues, clientFilterValues, clearAll, isFiltered } = useFilterState(filterConfigs);
  const selectedTypes = useMemo(
    () => (Array.isArray(filterValues.type) ? filterValues.type : []),
    [filterValues.type],
  );

  const plrQuery = useMemo<PipelineRunQuery>(
    () => ({
      style: 'konflux',
      filters: [
        {
          field: 'component',
          operator: 'in',
          values: [...componentVersions.keys()],
        },
        {
          field: 'componentVersion',
          operator: 'in',
          values: [
            ...new Set([...componentVersions.values()].flatMap((versions) => [...versions])),
          ],
        },
        ...(selectedTypes.length > 0
          ? [
              {
                field: 'pipelineType',
                operator: 'in',
                values: selectedTypes,
              } satisfies PipelineRunMetadataFilter,
            ]
          : []),
      ],
    }),
    [componentVersions, selectedTypes],
  );

  const queryPlan = useMemo(
    () =>
      buildPipelineRunListQueryPlan(plrQuery, {
        matchExpressions: [
          ...(Array.isArray(filterValues.eventType) && filterValues.eventType.length > 0
            ? [
                {
                  key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL,
                  operator: 'In',
                  values: filterValues.eventType,
                },
              ]
            : []),
        ],
      }),
    [plrQuery, filterValues.eventType],
  );

  const queryEnabled = !!groupName && groupLoaded && !groupError && componentVersions.size > 0;
  const [fetchedRuns, runsLoaded, error, getNextPage, { hasNextPage, isFetchingNextPage }] =
    usePipelineRunsV2(queryEnabled ? namespace : null, {
      selector: queryPlan.selector,
      filter: queryPlan.tektonResultsFilter,
    });
  // version is annotation-backed under konflux — a client filter
  const clientFilteredRuns = useMemo(
    () => applyPipelineRunClientFilters(fetchedRuns ?? [], queryPlan.clientFilters, 'konflux'),
    [fetchedRuns, queryPlan.clientFilters],
  );
  const pipelineRuns = useMemo(
    () => filterPipelineRunsByComponentVersions(clientFilteredRuns, componentVersions),
    [clientFilteredRuns, componentVersions],
  );

  // route-scoped filters (version client filter, exact pairs) can empty a page —
  // keep fetching while the displayed list is empty
  const fetchingWhileEmpty = pipelineRuns.length === 0 && hasNextPage;
  React.useEffect(() => {
    if (runsLoaded && !error && fetchingWhileEmpty && !isFetchingNextPage && getNextPage) {
      getNextPage();
    }
  }, [runsLoaded, error, fetchingWhileEmpty, isFetchingNextPage, getNextPage]);

  const dataLoaded = groupLoaded && (!queryEnabled || runsLoaded);
  const loaded = dataLoaded && !fetchingWhileEmpty;
  const { filteredData } = useFilteredData(filterConfigs, pipelineRuns, clientFilterValues);

  if (groupLoaded && (groupError || !group)) {
    return getErrorState(groupError ?? { code: 404 }, groupLoaded, 'component group');
  }

  if (error && dataLoaded) {
    return getErrorState(error, dataLoaded, 'pipeline runs');
  }

  return (
    <IfFeature flag="component-model">
      <ListLayout
        title="Pipeline runs"
        description="Monitor pipeline runs for this component group."
      >
        <TableContainer
          data={filteredData}
          unfilteredData={pipelineRuns}
          loaded={loaded}
          emptyState={<FilteredEmptyState onClearFilters={clearAll} />}
          noDataState={
            isFiltered ? (
              <FilteredEmptyState onClearFilters={clearAll} />
            ) : (
              <EmptyState titleText="No pipeline runs" headingLevel="h4">
                <EmptyStateBody>
                  No pipeline runs have been created for this component group yet.
                </EmptyStateBody>
              </EmptyState>
            )
          }
          toolbar={
            <FilterToolbar
              configs={filterConfigs}
              options={{
                status: PLRStatus.filterOptions,
                type: PIPELINE_RUN_TYPE_OPTIONS,
                eventType: PIPELINE_RUN_EVENT_TYPE_OPTIONS,
              }}
            >
              <SortDropdown
                columns={konfluxPipelineRunsColumns}
                columnStateKey={COLUMN_STATE_KEY}
              />
              <ColumnManagement
                columns={konfluxPipelineRunsColumns}
                columnStateKey={COLUMN_STATE_KEY}
                showColumnManagement
              />
            </FilterToolbar>
          }
        >
          <Table
            data={filteredData}
            columns={konfluxPipelineRunsColumns}
            getRowId={(row) => row.metadata?.uid ?? row.metadata?.name ?? ''}
            aria-label="Pipeline runs"
            columnStateKey={COLUMN_STATE_KEY}
            meta={TABLE_META}
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            fetchNextPage={getNextPage}
            enableSorting
          />
        </TableContainer>
        {loaded && hasNextPage && (
          <Button
            variant="link"
            onClick={() => void getNextPage?.()}
            isDisabled={isFetchingNextPage}
            isLoading={isFetchingNextPage}
          >
            Load more pipeline runs
          </Button>
        )}
      </ListLayout>
    </IfFeature>
  );
};

export default ComponentGroupPipelineRunsTab;
