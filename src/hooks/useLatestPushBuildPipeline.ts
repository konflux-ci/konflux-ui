import * as React from 'react';
import {
  PUSH_BUILD_EVENT_TYPES,
  PipelineRunLabel,
  PipelineRunType,
  runStatus,
} from '~/consts/pipelinerun';
import { PipelineRunKind } from '~/types';
import { Selector } from '~/types/k8s';
import { pipelineRunStatus } from '~/utils/pipeline-utils';
import {
  applyPipelineRunClientFilters,
  buildPipelineRunListQueryPlan,
  MetadataStyle,
  PipelineRunMetadataFilter,
  PipelineRunQuery,
} from '~/utils/pipelinerun-metadata';
import { usePipelineRunsV2 } from './usePipelineRunsV2';

// ADR 0001 "Pagination with client-side filters": limit: 1 is invalid while a
// field is client-filtered (the konflux version binding is an annotation) —
// scan instead, bounded by an explicit page budget
const MAX_SCAN_PAGES = 10;

const PUSH_BUILD_EVENT_EXPRESSIONS: Selector = {
  matchExpressions: [
    {
      key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL,
      operator: 'In',
      values: PUSH_BUILD_EVENT_TYPES,
    },
  ],
};

const latestBuildRunQuery = (
  componentName: string,
  version: string | undefined,
  style: MetadataStyle,
): PipelineRunQuery => ({
  style,
  filters: [
    { field: 'pipelineType', operator: 'equals', value: PipelineRunType.BUILD },
    { field: 'component', operator: 'equals', value: componentName },
    ...(version
      ? [
          {
            field: 'componentVersion',
            operator: 'in',
            values: [version],
          } satisfies PipelineRunMetadataFilter,
        ]
      : []),
  ],
});

/** Latest run for a semantic query; scans with a page budget when client-filtered. */
const useLatestPipelineRunForQuery = (
  namespace: string,
  query: PipelineRunQuery,
  selectorExtensions?: Selector,
): [PipelineRunKind, boolean, unknown] => {
  const plan = React.useMemo(
    () => buildPipelineRunListQueryPlan(query, selectorExtensions),
    [query, selectorExtensions],
  );
  const clientFiltered = plan.clientFilters.length > 0;

  const [runs, loaded, error, getNextPage, nextPageProps] = usePipelineRunsV2(namespace, {
    selector: plan.selector,
    filter: plan.tektonResultsFilter,
    limit: clientFiltered ? undefined : 1,
  });

  const matchingRuns = React.useMemo(
    () => applyPipelineRunClientFilters(runs ?? [], plan.clientFilters, query.style),
    [runs, plan.clientFilters, query.style],
  );
  const found = clientFiltered ? matchingRuns[0] : runs?.[0];

  const pagesFetched = React.useRef(1);
  React.useEffect(() => {
    pagesFetched.current = 1;
  }, [plan]);

  const hasNextPage = nextPageProps?.hasNextPage ?? false;
  const isFetchingNextPage = nextPageProps?.isFetchingNextPage ?? false;
  React.useEffect(() => {
    if (
      loaded &&
      !error &&
      clientFiltered &&
      !found &&
      hasNextPage &&
      !isFetchingNextPage &&
      getNextPage &&
      pagesFetched.current < MAX_SCAN_PAGES
    ) {
      pagesFetched.current += 1;
      getNextPage();
    }
  }, [loaded, error, clientFiltered, found, hasNextPage, isFetchingNextPage, getNextPage, runs]);

  // without client filters the limit already yields a definitive answer
  const searchComplete = !clientFiltered
    ? loaded
    : loaded &&
      (!!error ||
        !!found ||
        ((!hasNextPage || pagesFetched.current >= MAX_SCAN_PAGES) && !isFetchingNextPage));

  return [found, searchComplete, error];
};

export const useLatestBuildPipelineRunForComponentV2 = (
  namespace: string,
  componentName: string,
  version?: string,
  style: MetadataStyle = 'legacy',
): [PipelineRunKind, boolean, unknown] => {
  const query = React.useMemo(
    () => latestBuildRunQuery(componentName, version, style),
    [componentName, version, style],
  );
  return useLatestPipelineRunForQuery(namespace, query);
};

export const useLatestSuccessfulBuildPipelineRunForComponentV2 = (
  namespace: string,
  componentName: string,
  version?: string,
  style: MetadataStyle = 'legacy',
): [PipelineRunKind, boolean, unknown] => {
  const query = React.useMemo(
    () => latestBuildRunQuery(componentName, version, style),
    [componentName, version, style],
  );
  const plan = React.useMemo(() => buildPipelineRunListQueryPlan(query), [query]);
  const options = React.useMemo(
    () => ({ selector: plan.selector, filter: plan.tektonResultsFilter }),
    [plan],
  );

  const [pipelines, loaded, error, getNextPage, nextPageProps] = usePipelineRunsV2(
    namespace,
    options,
  );

  // client filters (konflux version annotation) apply before the status search
  const filteredPipelines = React.useMemo(
    () => applyPipelineRunClientFilters(pipelines ?? [], plan.clientFilters, style),
    [pipelines, plan.clientFilters, style],
  );

  // exhaustive scan: pages until a Succeeded run is found or the source ends
  // (deliberately unbudgeted — capping would turn a correct search into a
  // false "no successful build")
  const latestSuccess = React.useMemo(
    () =>
      loaded &&
      !error &&
      filteredPipelines?.find((pipeline) => pipelineRunStatus(pipeline) === runStatus.Succeeded),
    [error, loaded, filteredPipelines],
  );

  const hasNextPage = nextPageProps?.hasNextPage ?? false;
  const isFetchingNextPage = nextPageProps?.isFetchingNextPage ?? false;
  React.useEffect(() => {
    if (loaded && !error && !latestSuccess && hasNextPage && !isFetchingNextPage && getNextPage) {
      getNextPage();
    }
  }, [loaded, error, getNextPage, latestSuccess, hasNextPage, isFetchingNextPage]);

  const searchComplete =
    loaded && (!!error || !!latestSuccess || (!hasNextPage && !isFetchingNextPage));
  return [latestSuccess, searchComplete, error];
};

export const useLatestPushBuildPipelineRunForComponentV2 = (
  namespace: string,
  componentName: string,
  version?: string,
  style: MetadataStyle = 'legacy',
): [PipelineRunKind, boolean, unknown] => {
  const query = React.useMemo(
    () => latestBuildRunQuery(componentName, version, style),
    [componentName, version, style],
  );
  return useLatestPipelineRunForQuery(namespace, query, PUSH_BUILD_EVENT_EXPRESSIONS);
};
