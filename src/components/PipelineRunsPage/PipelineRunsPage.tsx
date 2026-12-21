import React from 'react';
import { Bullseye, PageSection, Spinner } from '@patternfly/react-core';
import ColumnManagement from '~/components/ColumnManagement/ColumnManagement';
import {
  plrNameSearchConfig,
  plrStatusFilterConfig,
} from '~/components/PipelineRunsPage/pipelineRunFilterConfigs';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { useApplications } from '~/hooks/useApplications';
import { useAllComponents } from '~/hooks/useComponents';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import {
  defineFilters,
  useFilterState,
  useFilteredData,
  FilterToolbar,
  buildOptions,
} from '~/shared/components/Filter';
import { useActiveSavedView, SavedViewActions } from '~/shared/components/SavedViews';
import { Table, TableContainer, SortDropdown } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { PipelineRunKind, ComponentKind } from '~/types';
import {
  PIPELINE_RUN_EVENT_TYPE_OPTIONS,
  PIPELINE_RUN_TYPE_OPTIONS,
  eventTypeFilterConfig,
  pipelineTypeFilterConfig,
} from '~/utils/pipeline-run-filter-utils';
import {
  applyPipelineRunClientFilters,
  buildPipelineRunListQueryPlan,
  PipelineRunMetadataFilter,
  PipelineRunQuery,
} from '~/utils/pipelinerun-metadata';
import { PLRStatus } from '~/utils/plr-status-config';
import PageLayout from '../PageLayout/PageLayout';
import { pipelineRunsColumns } from './PipelineRunsColumns';
import { PipelineRunsEmptyState } from './PipelineRunsEmptyState';

const filterConfigs = defineFilters<PipelineRunKind>()([
  plrNameSearchConfig,
  {
    type: 'multiSelect',
    param: 'app',
    label: 'Application',
    mode: 'api',
    group: 'resource',
  },
  {
    type: 'multiSelect',
    param: 'component',
    label: 'Component',
    mode: 'api',
    group: 'resource',
  },
  { ...eventTypeFilterConfig, group: 'resource' },
  plrStatusFilterConfig,
  { ...pipelineTypeFilterConfig, group: 'attributes' },
] as const);

const TopFilter = defineFilters<PipelineRunKind>()([
  {
    type: 'boolean',
    param: 'archive',
    label: 'Include archived',
    group: 'archive',
    dataTour: 'pipeline-runs-archive-toggle',
  },
]);

const allFilterConfigs = [...filterConfigs, ...TopFilter];

export const PipelineRunsPage: React.FC = () => {
  const namespace = useNamespace();

  // Saved view
  const activeSavedView = useActiveSavedView('pipeline-runs');

  // Eager-load apps and components
  const [applications, appsLoaded] = useApplications(namespace);
  const [components, componentsLoaded] = useAllComponents(namespace);

  // Filter state
  const { filterValues, clientFilterValues, isFiltered, clearAll } =
    useFilterState(allFilterConfigs);

  // Build match expressions from API-mode filter values
  const selectedApps = React.useMemo(
    () => (Array.isArray(filterValues.app) ? filterValues.app : []),
    [filterValues.app],
  );
  const selectedComponents = React.useMemo(
    () => (Array.isArray(filterValues.component) ? filterValues.component : []),
    [filterValues.component],
  );

  // PR number chips from switchable search
  const prNumbers = filterValues.prNumber;
  const hasPrNumbers = Array.isArray(prNumbers) && prNumbers.length > 0;

  // Fetch when at least one app, component, or PR number is selected
  const hasRequiredFilters =
    selectedApps.length > 0 || selectedComponents.length > 0 || hasPrNumbers;

  // API-mode filter values
  const selectedEventTypes = React.useMemo(
    () => (Array.isArray(filterValues.eventType) ? filterValues.eventType : []),
    [filterValues.eventType],
  );
  const selectedTypes = React.useMemo(
    () => (Array.isArray(filterValues.type) ? filterValues.type : []),
    [filterValues.type],
  );

  const nonMetadataExpressions = React.useMemo(() => {
    const expressions: Array<{ key: string; operator: string; values: string[] }> = [];
    if (selectedApps.length > 0) {
      expressions.push({
        key: PipelineRunLabel.APPLICATION,
        operator: 'In',
        values: selectedApps,
      });
    }
    if (hasPrNumbers) {
      expressions.push({
        key: PipelineRunLabel.PULL_REQUEST_NUMBER_LABEL,
        operator: 'In',
        values: prNumbers as string[],
      });
    }
    if (selectedEventTypes.length > 0) {
      expressions.push({
        key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL,
        operator: 'In',
        values: selectedEventTypes,
      });
    }
    return expressions;
  }, [selectedApps, hasPrNumbers, prNumbers, selectedEventTypes]);

  const plrQuery = React.useMemo<PipelineRunQuery>(
    () => ({
      // namespace-scoped page, mixed population; style becomes route-derived in KFLUXUI-1938 (ADR 0001 §7)
      style: 'legacy',
      filters: [
        ...(selectedComponents.length > 0
          ? [
              {
                field: 'component',
                operator: 'in',
                values: selectedComponents,
              } satisfies PipelineRunMetadataFilter,
            ]
          : []),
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
    [selectedComponents, selectedTypes],
  );

  const queryPlan = React.useMemo(
    () => buildPipelineRunListQueryPlan(plrQuery, { matchExpressions: nonMetadataExpressions }),
    [plrQuery, nonMetadataExpressions],
  );

  // Archive toggle
  const includeArchive = filterValues.archive === true;

  // Fetch pipeline runs
  const [pipelineRuns, plrLoaded, plrError, getNextPage, { isFetchingNextPage, hasNextPage }] =
    usePipelineRunsV2(hasRequiredFilters ? namespace : null, {
      selector: queryPlan.selector,
      filter: queryPlan.tektonResultsFilter,
      enableArchive: includeArchive,
    });

  // Client-side filtering
  const { filteredData } = useFilteredData(filterConfigs, pipelineRuns, clientFilterValues);

  // Apply the query plan's client-side filters to the merged data
  const clientFilteredData = React.useMemo(
    () => applyPipelineRunClientFilters(filteredData, queryPlan.clientFilters, 'legacy'),
    [filteredData, queryPlan.clientFilters],
  );

  // only client-side filters can empty the list after the server query — api-mode
  // filters are already applied server-side (hasRequiredFilters implies isFiltered,
  // so isFiltered itself cannot gate this)
  const hasClientFilters = React.useMemo(
    () =>
      Object.values(clientFilterValues ?? {}).some((v) => (Array.isArray(v) ? v.length > 0 : !!v)),
    [clientFilterValues],
  );

  // Keep fetching while a client-filtered view is empty and the server has more pages
  // a failed page must surface its error, not keep the skeleton up
  const fetchingWhileEmpty =
    hasNextPage && !plrError && hasClientFilters && clientFilteredData.length === 0;
  React.useEffect(() => {
    if (plrLoaded && fetchingWhileEmpty && !isFetchingNextPage && getNextPage) {
      getNextPage();
    }
  }, [plrLoaded, fetchingWhileEmpty, isFetchingNextPage, getNextPage]);

  // Column definitions

  // Column state key: saved view's key or default
  const columnStateKey = activeSavedView?.columnStateKey ?? 'prns-columns';

  // Build filter options
  const appOptions = React.useMemo(
    () => buildOptions(applications ?? [], (app) => app.metadata?.name ?? ''),
    [applications],
  );

  // Narrow component options by selected apps
  const filteredComponents = React.useMemo(() => {
    if (selectedApps.length === 0) return components ?? [];
    return (components ?? []).filter((c: ComponentKind) =>
      selectedApps.includes(c.spec?.application ?? ''),
    );
  }, [components, selectedApps]);
  const componentOptions = React.useMemo(
    () => buildOptions(filteredComponents, (c) => c.metadata?.name ?? ''),
    [filteredComponents],
  );

  // Loading state
  if (!appsLoaded || !componentsLoaded) {
    return (
      <Bullseye>
        <Spinner data-test="pipeline-runs-spinner" />
      </Bullseye>
    );
  }

  const pageTitle = activeSavedView?.label ?? 'Pipeline Runs';

  const optionsMap = {
    app: appOptions,
    component: componentOptions,
    eventType: PIPELINE_RUN_EVENT_TYPE_OPTIONS,
    status: PLRStatus.filterOptions,
    type: PIPELINE_RUN_TYPE_OPTIONS,
  };

  return (
    <PageLayout
      title={pageTitle}
      description="Monitor pipeline runs across applications and components. Test"
      customActions={
        <FilterToolbar configs={TopFilter}>
          <SavedViewActions
            resourceKey="pipeline-runs"
            columnKeyPrefix="prns-columns"
            currentColumnStateKey={columnStateKey}
            isFiltered={isFiltered}
            activeSavedView={activeSavedView}
            data-tour="pipeline-runs-saved-view-actions"
          />
        </FilterToolbar>
      }
    >
      <PageSection isFilled={false}>
        <FilterToolbar
          configs={filterConfigs}
          options={optionsMap}
          data-tour="pipeline-runs-filter-toolbar"
          groups={{
            search: {
              variant: 'filter-group',
              'data-tour': 'pipeline-runs-search-filter',
            },
            resource: {
              variant: 'filter-group',
              'data-tour': 'pipeline-runs-server-filters',
            },
            attributes: {
              variant: 'filter-group',
              'data-tour': 'pipeline-runs-client-filters',
            },
            archive: { variant: 'filter-group' },
          }}
        >
          <SortDropdown
            columns={pipelineRunsColumns}
            columnStateKey={columnStateKey}
            data-tour="pipeline-runs-sort-dropdown"
          />
          <ColumnManagement
            columns={pipelineRunsColumns}
            columnStateKey={columnStateKey}
            showColumnManagement
            data-tour="pipeline-runs-column-management"
          />
        </FilterToolbar>
        {hasRequiredFilters ? (
          <TableContainer
            data={clientFilteredData}
            unfilteredData={pipelineRuns}
            loaded={plrLoaded && !fetchingWhileEmpty}
            emptyState={<FilteredEmptyState onClearFilters={clearAll} />}
            loadError={plrError as Error | undefined}
            noDataState={<PipelineRunsEmptyState />}
          >
            <Table
              data={clientFilteredData}
              columns={pipelineRunsColumns}
              getRowId={(row) => row.metadata?.uid ?? row.metadata?.name ?? ''}
              aria-label="Pipeline runs"
              columnStateKey={columnStateKey}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              fetchNextPage={getNextPage}
              enableSorting
            />
          </TableContainer>
        ) : (
          <PipelineRunsEmptyState />
        )}
      </PageSection>
    </PageLayout>
  );
};
