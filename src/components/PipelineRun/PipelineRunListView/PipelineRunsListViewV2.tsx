import * as React from 'react';
import { Bullseye, Flex, Spinner, Stack } from '@patternfly/react-core';
import { FilterContext } from '~/components/Filter/generic/FilterContext';
import PipelineRunsFilterToolbar from '~/components/Filter/toolbars/PipelineRunsFilterToolbar';
import { createFilterObj } from '~/components/Filter/utils/filter-utils';
import {
  filterPipelineRuns,
  PipelineRunsFilterState,
} from '~/components/Filter/utils/pipelineruns-filter-utils';
import { SESSION_STORAGE_KEYS, TEXT_SEARCH_TYPES } from '~/consts/constants';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { useVisibleColumns } from '~/hooks/useVisibleColumns';
import { getErrorState } from '~/shared/utils/error-utils';
import {
  PIPELINE_RUN_COLUMNS_DEFINITIONS,
  DEFAULT_VISIBLE_PIPELINE_RUN_COLUMNS,
  NON_HIDABLE_PIPELINE_RUN_COLUMNS,
  PipelineRunColumnKeys,
} from '../../../consts/pipeline';
import { usePipelineRunsV2 } from '../../../hooks/usePipelineRunsV2';
import { usePLRVulnerabilities } from '../../../hooks/useScanResults';
import { Table, useDeepCompareMemoize } from '../../../shared';
import FilteredEmptyState from '../../../shared/components/empty-state/FilteredEmptyState';
import ColumnManagement from '../../../shared/components/table/ColumnManagement';
import { useNamespace } from '../../../shared/providers/Namespace';
import { PipelineRunKind } from '../../../types';
import { statuses } from '../../../utils/commits-utils';
import { pipelineRunStatus } from '../../../utils/pipeline-utils';
import {
  applyPipelineRunClientFilters,
  buildPipelineRunListQueryPlan,
  getPipelineRunMetadata,
  PipelineRunMetadataFilter,
  PipelineRunQuery,
} from '../../../utils/pipelinerun-metadata';
import { pipelineRunTypes } from '../../../utils/pipelinerun-utils';
import PipelineRunEmptyStateV2 from '../PipelineRunEmptyStateV2';
import { getPipelineRunListHeader } from './PipelineRunListHeader';
import { PipelineRunListRowWithColumns } from './PipelineRunListRow';

type PipelineRunsListViewPropsV2 = {
  componentName: string;
  versionName?: string;
};

const PipelineRunsListViewV2: React.FC<React.PropsWithChildren<PipelineRunsListViewPropsV2>> = ({
  componentName,
  versionName,
}) => {
  const namespace = useNamespace();
  const { filters: unparsedFilters, setFilters, onClearFilters } = React.useContext(FilterContext);
  const filters: PipelineRunsFilterState = useDeepCompareMemoize({
    name: unparsedFilters.name ? (unparsedFilters.name as string) : '',
    status: unparsedFilters.status ? (unparsedFilters.status as string[]) : [],
    type: unparsedFilters.type ? (unparsedFilters.type as string[]) : [],
    version: unparsedFilters.version ? (unparsedFilters.version as string) : '',
  });

  const {
    name: nameFilter,
    status: statusFilter,
    type: typeFilter,
    version: versionFilter,
  } = filters;

  const isFiltered =
    nameFilter.length > 0 ||
    (typeFilter?.length ?? 0) > 0 ||
    (statusFilter?.length ?? 0) > 0 ||
    (versionFilter?.length ?? 0) > 0;

  const [visibleColumns, setVisibleColumns] = useVisibleColumns(
    SESSION_STORAGE_KEYS.PIPELINES_VISIBLE_COLUMNS,
    DEFAULT_VISIBLE_PIPELINE_RUN_COLUMNS,
  );
  const [isColumnManagementOpen, setIsColumnManagementOpen] = React.useState(false);

  const [component, compLoaded, compError] = useComponentV2(namespace, componentName, true);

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
        filterByName: nameFilter || undefined,
      }),
    [plrQuery, component?.metadata?.creationTimestamp, nameFilter],
  );

  const [pipelineRuns, plrLoaded, plrError, getNextPage, { isFetchingNextPage, hasNextPage }] =
    usePipelineRunsV2(compLoaded && !compError ? namespace : null, {
      selector: queryPlan.selector,
      filter: queryPlan.tektonResultsFilter,
    });

  const sortedPipelineRuns = React.useMemo((): PipelineRunKind[] => {
    if (!pipelineRuns) return [];

    return [...pipelineRuns].sort((a, b) =>
      String(b.status?.startTime || '').localeCompare(String(a.status?.startTime || '')),
    );
  }, [pipelineRuns]);

  // Apply the query plan's client-side filters to the merged data
  const clientFilteredRuns = React.useMemo(
    () => applyPipelineRunClientFilters(sortedPipelineRuns, queryPlan.clientFilters, 'konflux'),
    [sortedPipelineRuns, queryPlan.clientFilters],
  );

  const statusFilterObj = React.useMemo(
    () => createFilterObj(clientFilteredRuns, (plr) => pipelineRunStatus(plr), statuses),
    [clientFilteredRuns],
  );

  const typeFilterObj = React.useMemo(
    () =>
      createFilterObj(
        clientFilteredRuns,
        (plr) => getPipelineRunMetadata(plr, 'pipelineType'),
        pipelineRunTypes,
        pipelineRunTypes.reduce(
          (acc, type) => {
            acc[type] = type.charAt(0).toUpperCase() + type.slice(1);
            return acc;
          },
          {} as Record<string, string>,
        ),
      ),
    [clientFilteredRuns],
  );

  const filteredPLRs = React.useMemo(
    () => filterPipelineRuns(clientFilteredRuns, filters, undefined, componentName),
    [clientFilteredRuns, filters, componentName],
  );

  // Keep fetching while a filtered view is empty and the server has more pages.
  // User filters OR route-level client filters (versionName under konflux) can
  // empty the list — keep paging honestly in both cases (ADR 0001 pagination)
  const fetchingWhileEmpty =
    (isFiltered || queryPlan.clientFilters.length > 0) && filteredPLRs.length === 0 && hasNextPage;
  React.useEffect(() => {
    if (plrLoaded && fetchingWhileEmpty && !isFetchingNextPage && getNextPage) {
      getNextPage();
    }
  }, [plrLoaded, fetchingWhileEmpty, isFetchingNextPage, getNextPage]);

  const vulnerabilities = usePLRVulnerabilities(nameFilter ? filteredPLRs : clientFilteredRuns);

  const EmptyMsg = () => <FilteredEmptyState onClearFilters={() => onClearFilters()} />;
  const NoDataEmptyMsg = () => <PipelineRunEmptyStateV2 />;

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
    <Flex direction={{ default: 'column' }}>
      {(isFiltered || clientFilteredRuns.length > 0) && (
        <PipelineRunsFilterToolbar
          filters={filters}
          setFilters={setFilters}
          onClearFilters={onClearFilters}
          typeOptions={typeFilterObj}
          statusOptions={statusFilterObj}
          searchOptions={versionName ? Object.values(TEXT_SEARCH_TYPES) : []}
          openColumnManagement={() => setIsColumnManagementOpen(true)}
          totalColumns={PIPELINE_RUN_COLUMNS_DEFINITIONS.length}
        />
      )}
      <Table
        data={filteredPLRs}
        unfilteredData={clientFilteredRuns}
        EmptyMsg={isFiltered ? EmptyMsg : NoDataEmptyMsg}
        aria-label="Pipeline run List"
        customData={vulnerabilities}
        Header={getPipelineRunListHeader(visibleColumns)}
        Row={(props) => (
          // TODO: use new rows which use the new component model
          <PipelineRunListRowWithColumns
            obj={props.obj as PipelineRunKind}
            columns={props.columns || []}
            customData={vulnerabilities}
            index={props.index}
            visibleColumns={visibleColumns}
          />
        )}
        loaded={plrLoaded && !fetchingWhileEmpty}
        getRowProps={(obj: PipelineRunKind) => ({
          id: obj.metadata.name,
        })}
        isInfiniteLoading
        infiniteLoaderProps={{
          isRowLoaded: (args) => {
            return !!filteredPLRs[args.index];
          },
          loadMoreRows: () => {
            hasNextPage && !isFetchingNextPage && getNextPage?.();
          },
          rowCount: hasNextPage ? filteredPLRs.length + 1 : filteredPLRs.length,
        }}
      />
      {isFetchingNextPage ? (
        <Stack style={{ marginTop: 'var(--pf-t--global--spacer--md)' }} hasGutter>
          <Bullseye>
            <Spinner size="lg" aria-label="Loading more pipeline runs" />
          </Bullseye>
        </Stack>
      ) : null}
      <ColumnManagement<PipelineRunColumnKeys>
        isOpen={isColumnManagementOpen}
        onClose={() => setIsColumnManagementOpen(false)}
        visibleColumns={visibleColumns}
        onVisibleColumnsChange={setVisibleColumns}
        columns={PIPELINE_RUN_COLUMNS_DEFINITIONS}
        defaultVisibleColumns={DEFAULT_VISIBLE_PIPELINE_RUN_COLUMNS}
        nonHidableColumns={NON_HIDABLE_PIPELINE_RUN_COLUMNS}
        title="Manage pipeline run columns"
        description="Selected columns will be displayed in the pipeline runs table."
      />
    </Flex>
  );
};

export default PipelineRunsListViewV2;
