import React from 'react';
import { useParams } from 'react-router-dom';
import ColumnManagement from '~/components/ColumnManagement/ColumnManagement';
import {
  APPLICATION_RELEASES_LIST_COLUMNS,
  RELEASES_LIST_COLUMN_STATE_KEY,
  RELEASES_LIST_FILTERS,
} from '~/components/Release/releases-table-config';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { useReleases } from '~/hooks/useReleases';
import { RouterParams } from '~/routes/utils';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import { FilterToolbar, useFilteredData, useFilterState } from '~/shared/components/Filter';
import ListLayout from '~/shared/components/list-layout/ListLayout';
import { SortDropdown, Table, TableContainer } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import ReleasesEmptyState from './ReleasesEmptyState';

const ReleasesListView: React.FC = () => {
  const { applicationName } = useParams<RouterParams>();
  const namespace = useNamespace();

  const {
    data: releases,
    isLoading,
    clusterError,
    archiveError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useReleases(
    namespace,
    applicationName ? { [PipelineRunLabel.APPLICATION]: applicationName } : undefined,
  );

  const { clientFilterValues, clearAll } = useFilterState(RELEASES_LIST_FILTERS);
  const { filteredData } = useFilteredData(
    RELEASES_LIST_FILTERS,
    releases ?? [],
    clientFilterValues,
  );

  const isClusterError404 =
    typeof clusterError === 'object' &&
    clusterError !== null &&
    'code' in clusterError &&
    clusterError.code === 404;

  if (!isLoading && !releases?.length && clusterError && !isClusterError404) {
    return getErrorState(clusterError, !isLoading, 'releases');
  }

  if (!isLoading && !releases?.length && archiveError) {
    return getErrorState(archiveError, !isLoading, 'releases');
  }

  return (
    <ListLayout title="Releases">
      <TableContainer
        data={filteredData}
        unfilteredData={releases ?? []}
        loaded={!isLoading}
        emptyState={<FilteredEmptyState onClearFilters={clearAll} />}
        noDataState={<ReleasesEmptyState />}
        toolbar={
          <FilterToolbar configs={RELEASES_LIST_FILTERS}>
            <SortDropdown
              columns={APPLICATION_RELEASES_LIST_COLUMNS}
              columnStateKey={RELEASES_LIST_COLUMN_STATE_KEY}
            />
            <ColumnManagement
              columns={APPLICATION_RELEASES_LIST_COLUMNS}
              columnStateKey={RELEASES_LIST_COLUMN_STATE_KEY}
              showColumnManagement
            />
          </FilterToolbar>
        }
      >
        <Table
          data={filteredData}
          columns={APPLICATION_RELEASES_LIST_COLUMNS}
          getRowId={(release) => release.metadata?.uid ?? release.metadata?.name ?? ''}
          aria-label="Release List"
          columnStateKey={RELEASES_LIST_COLUMN_STATE_KEY}
          enableSorting
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          fetchNextPage={fetchNextPage}
        />
      </TableContainer>
    </ListLayout>
  );
};

export default ReleasesListView;
