import * as React from 'react';
import { PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import {
  buildPipelineRunListQueryPlan,
  getPipelineRunMetadata,
  MetadataStyle,
  PipelineRunMetadataFilter,
  PipelineRunQuery,
} from '~/utils/pipelinerun-metadata';
import { PipelineRunKind } from '../types';
import { useApplication } from './useApplications';
import { useComponents } from './useComponents';
import { usePipelineRunsV2 } from './usePipelineRunsV2';
import { GetNextPage, NextPageProps } from './useTektonResults';

const COMMIT_LABEL_FOR_PLR_TYPE = {
  [PipelineRunType.TEST]: PipelineRunLabel.TEST_SERVICE_COMMIT,
  [PipelineRunType.BUILD]: PipelineRunLabel.COMMIT_LABEL,
};

export const usePipelineRunsForCommitV2 = (
  namespace: string,
  applicationName: string,
  commit: string,
  limit?: number,
  filterByComponents = true,
  plrType?: PipelineRunType,
  style: MetadataStyle = 'legacy',
): [PipelineRunKind[], boolean, unknown, GetNextPage, NextPageProps] => {
  const [components, componentsLoaded] = useComponents(namespace, applicationName);
  const [application] = useApplication(namespace, applicationName);

  const componentNames = React.useMemo(
    () => (componentsLoaded ? components.map((c) => c.metadata?.name) : []),
    [components, componentsLoaded],
  );

  const enabled = !!namespace && !!applicationName && !!commit;
  const commitLabelKey = plrType ? COMMIT_LABEL_FOR_PLR_TYPE[plrType] : undefined;

  const query = React.useMemo<PipelineRunQuery>(
    () => ({
      style,
      filters: plrType
        ? [
            {
              field: 'pipelineType',
              operator: 'equals',
              value: plrType,
            } satisfies PipelineRunMetadataFilter,
          ]
        : [],
    }),
    [style, plrType],
  );

  const options = React.useMemo(() => {
    const plan = buildPipelineRunListQueryPlan(query, {
      filterByCreationTimestampAfter: application?.metadata?.creationTimestamp,
      matchLabels: {
        [PipelineRunLabel.APPLICATION]: applicationName,
        // Server-side commit filter when type is known
        ...(commitLabelKey && { [commitLabelKey]: commit }),
      },
      // Client-side commit filter when type is unknown (handles OR logic)
      ...(!commitLabelKey && { filterByCommit: commit }),
    });
    return {
      selector: plan.selector,
      filter: plan.tektonResultsFilter,
      ...(limit && { limit }),
    };
  }, [query, applicationName, commit, application, limit, commitLabelKey]);

  const [pipelineRuns, plrsLoaded, plrError, getNextPage, nextPageProps] = usePipelineRunsV2(
    enabled ? namespace : null,
    options,
  );

  // Gate loaded on both data sources when filtering by components — prevents
  // a race where pipeline runs resolve before components, causing the filter
  // to drop every run and the page to show a false 404. When there is an
  // error we surface it immediately regardless of component state.
  const effectivelyLoaded =
    filterByComponents && !plrError ? plrsLoaded && componentsLoaded : plrsLoaded;

  return React.useMemo(() => {
    if (!effectivelyLoaded || plrError) {
      return [
        [],
        effectivelyLoaded,
        plrError,
        undefined,
        { hasNextPage: false, isFetchingNextPage: false },
      ];
    }
    return [
      pipelineRuns.filter((plr) =>
        filterByComponents
          ? componentNames.includes(getPipelineRunMetadata(plr, 'component', style))
          : true,
      ),
      effectivelyLoaded,
      plrError,
      getNextPage,
      nextPageProps,
    ];
  }, [
    pipelineRuns,
    effectivelyLoaded,
    plrError,
    getNextPage,
    nextPageProps,
    filterByComponents,
    componentNames,
    style,
  ]);
};
