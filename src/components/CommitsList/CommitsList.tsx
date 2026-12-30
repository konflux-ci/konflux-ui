import * as React from 'react';
import { groupBy } from 'lodash-es';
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
// Infinite scroll needs an overflowing table; one archive page can collapse into a few commits.
const MIN_COMMIT_ROWS = 20;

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
        ? commitsFilterConfig.filter((config) => config.param !== 'version')
        : commitsFilterConfig,
    [versionRevision],
  );
  const { filterValues, clientFilterValues, clearAll } = useFilterState(filterConfigs);

  const queryPlan = React.useMemo(() => {
    const filters: PipelineRunMetadataFilter[] = [
      { field: 'component', operator: 'equals', value: componentName },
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

  const commitSha = filterValues.commitSearch?.trim() || undefined;

  const querySelector = React.useMemo(
    () => ({
      ...queryPlan.selectors[0],
      filterByCreationTimestampAfter: component?.metadata?.creationTimestamp,
      filterByCommit: commitSha,
    }),
    [queryPlan, component?.metadata?.creationTimestamp, commitSha],
  );

  const [
    pipelineRuns,
    pipelineRunsLoaded,
    pipelineRunsError,
    getNextPage,
    { hasNextPage, isFetchingNextPage },
  ] = usePipelineRunsV2(componentLoaded && !componentError ? namespace : null, {
    selector: querySelector,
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

  const commits = React.useMemo<CommitRow[]>(() => {
    const runsBySha = groupBy(filteredPipelineRuns, getCommitSha);
    return getCommitsFromPLRs(buildPipelineRuns, undefined, 'konflux').map((commit) => ({
      ...commit,
      status: getCommitStatusFromPipelineRuns(runsBySha[commit.sha] ?? []),
    }));
  }, [buildPipelineRuns, filteredPipelineRuns]);

  const { filteredData } = useFilteredData(filterConfigs, commits, clientFilterValues);

  const filterOptions = React.useMemo(
    () => ({
      status: statusOptions,
      version: (component?.spec?.source?.versions ?? [])
        .map(({ name }) => ({ value: name, label: name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    }),
    [component?.spec?.source?.versions],
  );

  const needsMoreRows =
    pipelineRunsLoaded &&
    !pipelineRunsError &&
    !!hasNextPage &&
    filteredData.length < MIN_COMMIT_ROWS;

  React.useEffect(() => {
    if (needsMoreRows && !isFetchingNextPage) {
      getNextPage?.();
    }
  }, [needsMoreRows, isFetchingNextPage, getNextPage]);

  const error = componentError ?? pipelineRunsError;
  if (error) {
    return getErrorState(error, componentError ? componentLoaded : pipelineRunsLoaded, 'commits');
  }

  // A SHA filter yields at most one row; its status is final only after every page is read.
  const loaded = pipelineRunsLoaded && !(hasNextPage && (filteredData.length === 0 || !!commitSha));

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
          options={filterOptions}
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
        hasNextPage={hasNextPage && !needsMoreRows}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={getNextPage}
        enableSorting
      />
    </TableContainer>
  );
};

export default CommitsList;
