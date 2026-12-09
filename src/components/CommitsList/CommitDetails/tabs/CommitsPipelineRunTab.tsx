import * as React from 'react';
import { useParams } from 'react-router-dom';
import { RouterParams } from '@routes/utils';
import ColumnManagement from '~/components/ColumnManagement/ColumnManagement';
import PipelineRunEmptyStateV2 from '~/components/PipelineRun/PipelineRunEmptyStateV2';
import {
  plrActionsColumn,
  plrDurationColumn,
  plrNameColumn,
  plrStartedColumn,
  plrStatusColumn,
} from '~/components/PipelineRunsPage/PipelineRunsColumns';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import {
  defineFilters,
  FilterToolbar,
  useFilteredData,
  useFilterState,
} from '~/shared/components/Filter';
import { ColumnDefinition, SortDropdown, Table, TableContainer } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { PipelineRunKind } from '~/types';
import { PIPELINE_RUN_TYPE_OPTIONS } from '~/utils/pipeline-run-filter-utils';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { usePipelineRunsForComponentCommit } from '../usePipelineRunsForComponentCommit';

const COLUMN_STATE_KEY = 'component-commit-pipeline-runs';

const getPipelineRunType = (run: PipelineRunKind) =>
  getPipelineRunMetadata(run, 'pipelineType', 'konflux') ?? '';

const pipelineRunTypeColumn: ColumnDefinition<PipelineRunKind> = {
  id: 'type',
  header: 'Type',
  accessorFn: getPipelineRunType,
  sortable: true,
  size: 2,
};

const pipelineRunsColumns: ColumnDefinition<PipelineRunKind>[] = [
  plrNameColumn,
  plrStartedColumn,
  plrDurationColumn,
  plrStatusColumn,
  pipelineRunTypeColumn,
  plrActionsColumn,
];

const filterConfigs = defineFilters<PipelineRunKind>()([
  {
    type: 'search',
    param: 'name',
    label: 'Name',
    placeholder: 'Filter by name...',
  },
  {
    type: 'multiSelect',
    param: 'type',
    label: 'Type',
    filterFn: (run, values) => values.includes(getPipelineRunType(run)),
  },
] as const);

const filterOptions = { type: PIPELINE_RUN_TYPE_OPTIONS };

const CommitsPipelineRunTab: React.FC = () => {
  const { componentName, commitName } = useParams<RouterParams>();
  const namespace = useNamespace();
  const { clientFilterValues, isFiltered, clearAll } = useFilterState(filterConfigs);

  // CommitDetailsView already fetched every page for this commit; the same query reads the cache.
  const [pipelineRuns, loaded, error] = usePipelineRunsForComponentCommit(
    namespace,
    componentName,
    commitName,
  );

  const { filteredData } = useFilteredData(filterConfigs, pipelineRuns, clientFilterValues);

  if (error) {
    return getErrorState(error, loaded, 'pipeline runs');
  }

  return (
    <TableContainer
      data={filteredData}
      unfilteredData={pipelineRuns}
      loaded={loaded}
      emptyState={<FilteredEmptyState onClearFilters={clearAll} />}
      noDataState={
        isFiltered ? <FilteredEmptyState onClearFilters={clearAll} /> : <PipelineRunEmptyStateV2 />
      }
      toolbar={
        <FilterToolbar configs={filterConfigs} options={filterOptions}>
          <SortDropdown columns={pipelineRunsColumns} columnStateKey={COLUMN_STATE_KEY} />
          <ColumnManagement
            columns={pipelineRunsColumns}
            columnStateKey={COLUMN_STATE_KEY}
            showColumnManagement
          />
        </FilterToolbar>
      }
    >
      <Table
        data={filteredData}
        columns={pipelineRunsColumns}
        getRowId={(row) => row.metadata?.uid ?? row.metadata?.name ?? ''}
        aria-label="Commit pipeline runs"
        columnStateKey={COLUMN_STATE_KEY}
        enableSorting
      />
    </TableContainer>
  );
};

export default CommitsPipelineRunTab;
