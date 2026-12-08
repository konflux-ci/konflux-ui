import * as React from 'react';
import ColumnManagement from '~/components/ColumnManagement/ColumnManagement';
import { getCommitStatusFromPipelineRuns } from '~/components/Commits/commit-status';
import CommitsEmptyStateV2 from '~/components/Commits/CommitsEmptyStateV2';
import { PipelineRunType } from '~/consts/pipelinerun';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import { FilterToolbar, useFilterState, useFilteredData } from '~/shared/components/Filter';
import { SortDropdown, Table, TableContainer } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { getCommitSha, getCommitsFromPLRs, statuses } from '~/utils/commits-utils';
import {
  getPipelineRunMetadata,
  pipelineRunMatchesMetadataFilters,
  toPipelineRunK8sQueryPlan,
  type PipelineRunMetadataFilter,
} from '~/utils/pipelinerun-metadata';
import { commitsFilterConfig } from './commits-filter-config';
import { commitsTableColumns } from './commits-table-config';
import type { CommitRow } from './types';

const COMMITS_LIST_COLUMN_STATE_KEY = 'component-commits-list';

interface CommitsListProps {
  componentName: string;
  versionRevision?: string;
}

const statusOptions = statuses.map((status) => ({ label: status, value: status }));

const CommitsList: React.FC<CommitsListProps> = ({ componentName, versionRevision }) => {
  const namespace = useNamespace();
  const [component, componentLoaded, componentError] = useComponentV2(
    namespace,
    componentName,
    true,
  );

  const filterConfigs = React.useMemo(
    () =>
      versionRevision
        ? commitsFilterConfig.filter((config) => config.param !== 'branchVersion')
        : commitsFilterConfig,
    [versionRevision],
  );
  const { filterValues, clientFilterValues, clearAll } = useFilterState(filterConfigs);

  const queryPlan = React.useMemo(() => {
    const filters: PipelineRunMetadataFilter[] = [
      { field: 'component', operator: 'in', values: [componentName] },
    ];
    if (versionRevision) {
      filters.push({
        field: 'componentVersion',
        operator: 'in',
        values: [versionRevision],
      });
    }
    return toPipelineRunK8sQueryPlan({ style: 'konflux', filters });
  }, [componentName, versionRevision]);

  const querySelector = React.useMemo(
    () => ({
      ...queryPlan.selectors[0],
      filterByCreationTimestampAfter: component?.metadata?.creationTimestamp,
    }),
    [queryPlan, component?.metadata?.creationTimestamp],
  );

  const [
    pipelineRuns,
    pipelineRunsLoaded,
    pipelineRunsError,
    getNextPage,
    { hasNextPage, isFetchingNextPage },
  ] = usePipelineRunsV2(componentLoaded && !componentError ? namespace : null, {
    selector: querySelector,
    commitSearchTerm: filterValues.commitSearch,
  });

  const filteredPipelineRuns = React.useMemo(
    () =>
      (pipelineRuns ?? []).filter((run) =>
        pipelineRunMatchesMetadataFilters(run, queryPlan.clientFilters, 'konflux'),
      ),
    [pipelineRuns, queryPlan.clientFilters],
  );

  const buildPipelineRuns = React.useMemo(
    () =>
      filteredPipelineRuns.filter(
        (run) => getPipelineRunMetadata(run, 'pipelineType', 'konflux') === PipelineRunType.BUILD,
      ),
    [filteredPipelineRuns],
  );

  const commits = React.useMemo<CommitRow[]>(
    () =>
      getCommitsFromPLRs(buildPipelineRuns, undefined, 'konflux').map((commit) => ({
        ...commit,
        status: getCommitStatusFromPipelineRuns(
          filteredPipelineRuns.filter((run) => getCommitSha(run) === commit.sha),
        ),
      })),
    [buildPipelineRuns, filteredPipelineRuns],
  );

  const { filteredData } = useFilteredData(filterConfigs, commits, clientFilterValues);

  React.useEffect(() => {
    if (
      pipelineRunsLoaded &&
      filteredPipelineRuns.length === 0 &&
      hasNextPage &&
      !isFetchingNextPage &&
      getNextPage
    ) {
      getNextPage();
    }
  }, [
    pipelineRunsLoaded,
    filteredPipelineRuns.length,
    hasNextPage,
    isFetchingNextPage,
    getNextPage,
  ]);

  const error = componentError ?? pipelineRunsError;
  if (error) {
    return getErrorState(error, componentError ? componentLoaded : pipelineRunsLoaded, 'commits');
  }

  const loaded =
    pipelineRunsLoaded && !(hasNextPage && filteredPipelineRuns.length === 0) && !componentError;

  return (
    <TableContainer
      data={filteredData}
      unfilteredData={commits}
      loaded={loaded}
      loadError={pipelineRunsError as Error | undefined}
      emptyState={<FilteredEmptyState onClearFilters={clearAll} />}
      noDataState={<CommitsEmptyStateV2 />}
      toolbar={
        <FilterToolbar
          configs={filterConfigs}
          options={{ status: statusOptions }}
          groups={{
            search: { variant: 'filter-group' },
            attributes: { variant: 'filter-group' },
          }}
        >
          <SortDropdown
            columns={commitsTableColumns}
            columnStateKey={COMMITS_LIST_COLUMN_STATE_KEY}
          />
          <ColumnManagement
            columns={commitsTableColumns}
            columnStateKey={COMMITS_LIST_COLUMN_STATE_KEY}
            showColumnManagement
          />
        </FilterToolbar>
      }
    >
      <Table
        data={filteredData}
        columns={commitsTableColumns}
        getRowId={(row) => row.sha}
        aria-label="Commit list"
        columnStateKey={COMMITS_LIST_COLUMN_STATE_KEY}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={getNextPage}
        enableSorting
      />
    </TableContainer>
  );
};

export default CommitsList;
