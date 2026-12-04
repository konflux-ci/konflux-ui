import * as React from 'react';
import { Bullseye, Flex, Spinner, Stack } from '@patternfly/react-core';
import { SortByDirection } from '@patternfly/react-table';
import { FilterContext } from '~/components/Filter/generic/FilterContext';
import PipelineRunsFilterToolbar from '~/components/Filter/toolbars/PipelineRunsFilterToolbar';
import { createFilterObj } from '~/components/Filter/utils/filter-utils';
import { SESSION_STORAGE_KEYS, TEXT_SEARCH_TYPES } from '~/consts/constants';
import { PipelineRunType, RUN_STATUS_PRIORITY, runStatus } from '~/consts/pipelinerun';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { useSortedResources } from '~/hooks/useSortedResources';
import { useVisibleColumns } from '~/hooks/useVisibleColumns';
import { Table, useDeepCompareMemoize } from '~/shared';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import ColumnManagement from '~/shared/components/table/ColumnManagement';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { Commit, PipelineRunKind } from '~/types';
import { getCommitsFromPLRs, getCommitSha, statuses } from '~/utils/commits-utils';
import {
  applyPipelineRunClientFilters,
  buildPipelineRunListQueryPlan,
  getPipelineRunMetadata,
  PipelineRunMetadataFilter,
  PipelineRunQuery,
} from '~/utils/pipelinerun-metadata';
import { textMatch } from '~/utils/text-filter-utils';
import { getCommitStatusFromPipelineRuns } from '../commit-status';
import CommitsEmptyStateV2 from '../CommitsEmptyStateV2';
import {
  CommitColumnKeys,
  COMMIT_COLUMNS_DEFINITIONS,
  DEFAULT_VISIBLE_COMMIT_COLUMNS,
  NON_HIDABLE_COMMIT_COLUMNS,
  SortableHeaders,
} from './commits-columns-config';
import { getCommitsListHeaderWithColumns } from './CommitsListHeader';
import CommitsListRow from './CommitsListRow';

interface CommitsListViewPropsV2 {
  componentName: string;
  versionName?: string;
}

const CommitsListViewV2: React.FC<React.PropsWithChildren<CommitsListViewPropsV2>> = ({
  componentName,
  versionName,
}) => {
  const namespace = useNamespace();
  const [component, compLoaded, compError] = useComponentV2(namespace, componentName, true);
  const { filters: unparsedFilters, setFilters, onClearFilters } = React.useContext(FilterContext);

  const [visibleColumns, setVisibleColumns] = useVisibleColumns(
    SESSION_STORAGE_KEYS.COMMITS_VISIBLE_COLUMNS,
    DEFAULT_VISIBLE_COMMIT_COLUMNS,
  );
  const [isColumnManagementOpen, setIsColumnManagementOpen] = React.useState(false);

  const sortPaths: Record<SortableHeaders, string> = {
    [SortableHeaders.name]: 'shaTitle',
    [SortableHeaders.branch]: 'branch',
    [SortableHeaders.byUser]: 'user',
    [SortableHeaders.committedAt]: 'creationTime',
    [SortableHeaders.status]: '', // Status column uses custom priority-based sorting
  };

  const [activeSortIndex, setActiveSortIndex] = React.useState<number>(SortableHeaders.committedAt);
  const [activeSortDirection, setActiveSortDirection] = React.useState<SortByDirection>(
    SortByDirection.desc,
  );
  const filters = useDeepCompareMemoize({
    name: unparsedFilters.name ? (unparsedFilters.name as string) : '',
    status: unparsedFilters.status ? (unparsedFilters.status as string[]) : [],
    version: unparsedFilters.version ? (unparsedFilters.version as string) : '',
  });

  const { name: nameFilter, status: statusFilter, version: versionFilter } = filters;

  const plrQuery = React.useMemo<PipelineRunQuery>(
    () => ({
      style: 'konflux',
      filters: [
        {
          field: 'component',
          operator: 'in',
          values: [componentName],
        },
        ...(versionName
          ? [
              {
                field: 'componentVersion',
                operator: 'in',
                values: [versionName],
              } satisfies PipelineRunMetadataFilter,
            ]
          : []),
      ],
    }),
    [componentName, versionName],
  );

  const queryPlan = React.useMemo(
    () =>
      buildPipelineRunListQueryPlan(plrQuery, {
        filterByCreationTimestampAfter: component?.metadata?.creationTimestamp,
      }),
    [plrQuery, component?.metadata?.creationTimestamp],
  );

  const [pipelineRuns, plrLoaded, plrError, getNextPage, { isFetchingNextPage, hasNextPage }] =
    usePipelineRunsV2(compLoaded && !compError ? namespace : null, {
      selector: queryPlan.selector,
      filter: queryPlan.tektonResultsFilter,
    });

  // Apply the query plan's client-side filters to the merged data
  const clientFilteredRuns = React.useMemo(
    () => applyPipelineRunClientFilters(pipelineRuns, queryPlan.clientFilters, 'konflux'),
    [pipelineRuns, queryPlan.clientFilters],
  );

  // filter to only BUILD type PLRs for the list display
  const buildPipelineRuns = React.useMemo(() => {
    return (
      clientFilteredRuns?.filter(
        (plr) => getPipelineRunMetadata(plr, 'pipelineType') === PipelineRunType.BUILD,
      ) || []
    );
  }, [clientFilteredRuns]);

  const commits = React.useMemo(
    () => (plrLoaded && buildPipelineRuns && getCommitsFromPLRs(buildPipelineRuns)) || [],
    [plrLoaded, buildPipelineRuns],
  );

  // statuses must reflect only the runs the query plan kept (e.g. this
  // version's runs) — a client-filtered-out run must not color a commit
  const commitPipelineRunMap = React.useMemo<Record<string, PipelineRunKind[]>>(
    () =>
      (clientFilteredRuns ?? []).reduce(
        (acc, plr) => {
          const sha = getCommitSha(plr);
          if (sha) {
            if (!acc[sha]) {
              acc[sha] = [];
            }
            acc[sha].push(plr);
          }
          return acc;
        },
        {} as Record<string, PipelineRunKind[]>,
      ),
    [clientFilteredRuns],
  );

  const commitStatusMap = React.useMemo<Record<string, runStatus>>(
    () =>
      Object.entries(commitPipelineRunMap).reduce(
        (acc, [sha, commitPipelineRuns]) => {
          acc[sha] = getCommitStatusFromPipelineRuns(commitPipelineRuns);
          return acc;
        },
        {} as Record<string, runStatus>,
      ),
    [commitPipelineRunMap],
  );

  const statusFilterObj = React.useMemo(
    () => createFilterObj(commits, (c) => commitStatusMap[c.sha] || runStatus.Unknown, statuses),
    [commits, commitStatusMap],
  );

  const filteredCommits = React.useMemo(
    () =>
      commits.filter((commit) => {
        const commitStatus = commitStatusMap[commit.sha] || runStatus.Unknown;
        const strippedFilter = nameFilter?.trim().replace('#', '');
        return (
          (!nameFilter ||
            textMatch(commit.sha, nameFilter) ||
            commit.components.some((c) => textMatch(c, nameFilter)) ||
            textMatch(commit.pullRequestNumber, strippedFilter) ||
            textMatch(commit.shaTitle, nameFilter)) &&
          (!statusFilter.length || statusFilter.includes(commitStatus)) &&
          (!versionFilter.length || textMatch(commit.branch, versionFilter))
        );
      }),
    [commits, nameFilter, statusFilter, versionFilter, commitStatusMap],
  );

  // Default sorted commits using useSortedResources for standard columns
  const defaultSortedCommits = useSortedResources(
    filteredCommits,
    activeSortIndex,
    activeSortDirection,
    sortPaths,
  );

  // Apply custom sorting for status column, use default sorting for other columns
  const sortedCommits = React.useMemo(() => {
    if (activeSortIndex === SortableHeaders.status) {
      const dir = activeSortDirection === SortByDirection.asc ? 1 : -1;
      return [...filteredCommits].sort((a, b) => {
        const aVal =
          RUN_STATUS_PRIORITY[commitStatusMap[a.sha]] ?? RUN_STATUS_PRIORITY[runStatus.Unknown];
        const bVal =
          RUN_STATUS_PRIORITY[commitStatusMap[b.sha]] ?? RUN_STATUS_PRIORITY[runStatus.Unknown];
        return (aVal - bVal) * dir;
      });
    }
    return defaultSortedCommits;
  }, [
    filteredCommits,
    activeSortIndex,
    activeSortDirection,
    defaultSortedCommits,
    commitStatusMap,
  ]);

  const NoDataEmptyMessage = () => <CommitsEmptyStateV2 />;
  const EmptyMessage = () => <FilteredEmptyState onClearFilters={() => onClearFilters()} />;

  // Automatically fetch the next page of pipeline runs when:
  // - Initial data is loaded
  // - The displayed (filtered) commit list is empty — the built-in BUILD-only filter
  //   or a client filter may have emptied it while more pages exist
  // - More pages are available
  // - Not currently fetching the next page
  // This prevents showing the empty state message while more data is being loaded
  // (ADR 0001 "Pagination with client-side filters"; KFLUXUI-1832 failure class)
  React.useEffect(() => {
    if (
      plrLoaded &&
      filteredCommits.length === 0 &&
      hasNextPage &&
      !isFetchingNextPage &&
      getNextPage
    ) {
      getNextPage();
    }
  }, [getNextPage, hasNextPage, isFetchingNextPage, plrLoaded, filteredCommits]);

  const CommitsListHeaderWithSorting = React.useMemo(
    () =>
      getCommitsListHeaderWithColumns(
        visibleColumns,
        activeSortIndex,
        activeSortDirection,
        (_, index, direction) => {
          setActiveSortIndex(index);
          setActiveSortDirection(direction);
        },
      ),
    [visibleColumns, activeSortIndex, activeSortDirection],
  );

  const error = compError ?? plrError;
  if (error) {
    return getErrorState(error, plrLoaded, 'commits');
  }

  const isFiltered =
    nameFilter.length > 0 || statusFilter.length > 0 || (!versionName && versionFilter.length > 0);

  return (
    <Flex direction={{ default: 'column' }}>
      {(isFiltered || commits.length > 0) && (
        <PipelineRunsFilterToolbar
          filters={filters}
          setFilters={setFilters}
          onClearFilters={onClearFilters}
          statusOptions={statusFilterObj}
          searchOptions={versionName ? Object.values(TEXT_SEARCH_TYPES) : []}
          openColumnManagement={() => setIsColumnManagementOpen(true)}
          totalColumns={COMMIT_COLUMNS_DEFINITIONS.length}
        />
      )}
      <Table
        virtualize
        data={sortedCommits}
        unfilteredData={commits}
        EmptyMsg={isFiltered ? EmptyMessage : NoDataEmptyMessage}
        NoDataEmptyMsg={NoDataEmptyMessage}
        aria-label="Commit List"
        Header={CommitsListHeaderWithSorting}
        Row={(props) => {
          const commit = props.obj as Commit;
          return (
            <CommitsListRow
              obj={props.obj as Commit}
              visibleColumns={visibleColumns}
              status={commitStatusMap[commit.sha] || runStatus.Unknown}
            />
          );
        }}
        loaded={plrLoaded && !(hasNextPage && filteredCommits.length === 0)}
        getRowProps={(obj: Commit) => ({
          id: obj.sha,
        })}
        onRowsRendered={({ stopIndex }) => {
          if (
            plrLoaded &&
            stopIndex === sortedCommits.length - 1 &&
            hasNextPage &&
            !isFetchingNextPage
          ) {
            getNextPage?.();
          }
        }}
      />
      <ColumnManagement<CommitColumnKeys>
        isOpen={isColumnManagementOpen}
        onClose={() => setIsColumnManagementOpen(false)}
        visibleColumns={visibleColumns}
        onVisibleColumnsChange={setVisibleColumns}
        columns={COMMIT_COLUMNS_DEFINITIONS}
        defaultVisibleColumns={DEFAULT_VISIBLE_COMMIT_COLUMNS}
        nonHidableColumns={NON_HIDABLE_COMMIT_COLUMNS}
        title="Manage commit columns"
        description="Selected columns will be displayed in the commits table."
      />
      {isFetchingNextPage ? (
        <Stack style={{ marginTop: 'var(--pf-t--global--spacer--md)' }} hasGutter>
          <Bullseye>
            <Spinner
              size="lg"
              aria-label="Loading more commits"
              data-test="commits-list-next-page-loading-spinner"
            />
          </Bullseye>
        </Stack>
      ) : null}
    </Flex>
  );
};

export default CommitsListViewV2;
