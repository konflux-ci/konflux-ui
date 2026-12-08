import * as React from 'react';
import { useParams } from 'react-router-dom';
import { Bullseye, Spinner } from '@patternfly/react-core';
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
import { PipelineRunType } from '~/consts/pipelinerun';
import { ColumnDefinition, SortDropdown, Table, TableContainer } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { PipelineRunKind } from '~/types';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { usePipelineRunsForComponentCommit } from '../usePipelineRunsForComponentCommit';

const COLUMN_STATE_KEY = 'component-commit-pipeline-runs';

const pipelineRunTypeColumn: ColumnDefinition<PipelineRunKind> = {
  id: 'type',
  header: 'Type',
  accessorFn: (row) => getPipelineRunMetadata(row, 'pipelineType', 'konflux') ?? '',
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

const CommitsPipelineRunTab: React.FC = () => {
  const { componentName, commitName } = useParams<RouterParams>();
  const namespace = useNamespace();

  const [
    testPipelineRuns,
    testLoaded,
    testError,
    testGetNextPage,
    { hasNextPage: testHasNextPage, isFetchingNextPage: testIsFetchingNextPage },
  ] = usePipelineRunsForComponentCommit(namespace, componentName, commitName, PipelineRunType.TEST);

  const shouldFetchBuildRuns =
    testLoaded && !testError && !testIsFetchingNextPage && !testHasNextPage;

  const [
    buildPipelineRuns,
    buildLoaded,
    buildError,
    buildGetNextPage,
    { hasNextPage: buildHasNextPage, isFetchingNextPage: buildIsFetchingNextPage },
  ] = usePipelineRunsForComponentCommit(
    shouldFetchBuildRuns ? namespace : null,
    componentName,
    commitName,
    PipelineRunType.BUILD,
  );

  const pipelineRuns = React.useMemo(
    () => [...testPipelineRuns, ...buildPipelineRuns],
    [testPipelineRuns, buildPipelineRuns],
  );

  const loaded = testLoaded && (shouldFetchBuildRuns ? buildLoaded : true);
  const error = testError ?? buildError;
  const hasNextPage = testHasNextPage || buildHasNextPage;
  const isFetchingNextPage = testIsFetchingNextPage || buildIsFetchingNextPage;
  const getNextPage = testHasNextPage ? testGetNextPage : buildGetNextPage;

  if (!loaded) {
    return (
      <Bullseye>
        <Spinner data-test="spinner" />
      </Bullseye>
    );
  }

  return (
    <TableContainer
      data={pipelineRuns}
      unfilteredData={pipelineRuns}
      loaded={loaded}
      loadError={error as Error | undefined}
      noDataState={<PipelineRunEmptyStateV2 />}
      toolbar={
        <>
          <SortDropdown columns={pipelineRunsColumns} columnStateKey={COLUMN_STATE_KEY} />
          <ColumnManagement
            columns={pipelineRunsColumns}
            columnStateKey={COLUMN_STATE_KEY}
            showColumnManagement
          />
        </>
      }
    >
      <Table
        data={pipelineRuns}
        columns={pipelineRunsColumns}
        getRowId={(row) => row.metadata?.uid ?? row.metadata?.name ?? ''}
        aria-label="Commit pipeline runs"
        columnStateKey={COLUMN_STATE_KEY}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={getNextPage}
        enableSorting
      />
    </TableContainer>
  );
};

export default CommitsPipelineRunTab;
