import * as React from 'react';
import { PipelineRunType } from '~/consts/pipelinerun';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { GetNextPage, NextPageProps } from '~/hooks/useTektonResults';
import { PipelineRunKind } from '~/types';
import {
  pipelineRunMatchesMetadataFilters,
  toPipelineRunK8sQueryPlan,
  type PipelineRunMetadataFilter,
} from '~/utils/pipelinerun-metadata';

export const usePipelineRunsForComponentCommit = (
  namespace: string | null,
  componentName: string,
  commitName: string,
  plrType?: PipelineRunType,
): [PipelineRunKind[], boolean, unknown, GetNextPage, NextPageProps] => {
  const enabled = !!namespace && !!componentName && !!commitName;

  const queryPlan = React.useMemo(() => {
    const filters: PipelineRunMetadataFilter[] = [
      { field: 'component', operator: 'in', values: [componentName] },
    ];
    if (plrType) {
      filters.push({ field: 'pipelineType', operator: 'in', values: [plrType] });
    }
    return toPipelineRunK8sQueryPlan({ style: 'konflux', filters });
  }, [componentName, plrType]);

  const querySelector = React.useMemo(
    () => ({
      ...queryPlan.selectors[0],
      filterByCommit: commitName,
    }),
    [queryPlan, commitName],
  );

  const [pipelineRuns, loaded, error, getNextPage, nextPageProps] = usePipelineRunsV2(
    enabled ? namespace : null,
    {
      selector: querySelector,
    },
  );

  return React.useMemo(() => {
    if (!loaded || error) {
      return [[], loaded, error, undefined, { hasNextPage: false, isFetchingNextPage: false }];
    }

    return [
      pipelineRuns.filter((run) =>
        pipelineRunMatchesMetadataFilters(run, queryPlan.clientFilters, 'konflux'),
      ),
      loaded,
      error,
      getNextPage,
      nextPageProps,
    ];
  }, [pipelineRuns, loaded, error, getNextPage, nextPageProps, queryPlan.clientFilters]);
};
