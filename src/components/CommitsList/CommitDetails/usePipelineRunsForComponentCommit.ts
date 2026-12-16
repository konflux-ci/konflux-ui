import * as React from 'react';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { PipelineRunKind } from '~/types';
import {
  pipelineRunMatchesMetadataFilters,
  toPipelineRunK8sQueryPlan,
} from '~/utils/pipelinerun-metadata';

/**
 * Returns every PipelineRun of a component for one commit SHA, using Konflux-style metadata.
 *
 * KubeArchive filters by SHA only after fetching component-wide pages, so a matching run can
 * sit on any page. When `fetchAllPages` is set, the hook keeps fetching until pagination ends
 * and reports `loaded` only afterwards. Other callers with the same arguments share the cached
 * pages, so only the outermost consumer needs to set it.
 *
 * @returns `[pipelineRuns, loaded, error]`
 */
export const usePipelineRunsForComponentCommit = (
  namespace: string | null,
  componentName: string,
  commitName: string,
  fetchAllPages = false,
): [PipelineRunKind[], boolean, unknown] => {
  const enabled = !!namespace && !!componentName && !!commitName;

  const queryPlan = React.useMemo(
    () =>
      toPipelineRunK8sQueryPlan({
        style: 'konflux',
        filters: [{ field: 'component', operator: 'equals', value: componentName }],
      }),
    [componentName],
  );

  const querySelector = React.useMemo(
    () => ({
      ...queryPlan.selectors[0],
      filterByCommit: commitName,
    }),
    [queryPlan, commitName],
  );

  const [pipelineRuns, loaded, error, getNextPage, { hasNextPage, isFetchingNextPage }] =
    usePipelineRunsV2(enabled ? namespace : null, { selector: querySelector });

  const isFetchingRemainingPages = fetchAllPages && loaded && !error && !!hasNextPage;

  React.useEffect(() => {
    if (isFetchingRemainingPages && !isFetchingNextPage) {
      getNextPage?.();
    }
  }, [isFetchingRemainingPages, isFetchingNextPage, getNextPage]);

  return React.useMemo(() => {
    if (!loaded || error || isFetchingRemainingPages) {
      return [[], loaded && !isFetchingRemainingPages, error];
    }

    return [
      pipelineRuns.filter((run) =>
        pipelineRunMatchesMetadataFilters(run, queryPlan.clientFilters, 'konflux'),
      ),
      loaded,
      error,
    ];
  }, [pipelineRuns, loaded, error, isFetchingRemainingPages, queryPlan.clientFilters]);
};
