import * as React from 'react';
import { PUSH_BUILD_EVENT_TYPES, PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { ComponentKind } from '~/types';
import { buildPipelineRunListQueryPlan, PipelineRunQuery } from '~/utils/pipelinerun-metadata';
import {
  getVersionOnboardingState,
  hasMergedPushBuildForVersion,
  needsMergeCheck,
  VersionOnboardingInfo,
} from '~/utils/version-onboarding-utils';
import { useApplicationPipelineGitHubApp } from './useApplicationPipelineGitHubApp';
import { usePipelineRunsV2 } from './usePipelineRunsV2';

/**
 * Per-version onboarding state for a component-v2 Component.
 *
 * A push-type build PipelineRun for this component,
 * triggered by someone other than the PaC bot, can only exist if the version's config PR was
 * actually merged (the bot never pushes straight to the target branch) - see usePACState for the
 * legacy-model equivalent of this logic.
 *
 * @returns [info, loaded, error] -- `error` is the merge-check query's error, if any; the caller
 * decides how to display it (the computed `info` is not overridden here).
 */
export const useVersionOnboardingState = (
  component: ComponentKind | undefined | null,
  versionName: string | undefined,
): [VersionOnboardingInfo, boolean, unknown] => {
  const versionStatus = component?.status?.versions?.find((v) => v.name === versionName);
  const onboardingStatusNeedsMergeCheck = needsMergeCheck(versionStatus);

  const { name: prBotName } = useApplicationPipelineGitHubApp();

  const onboardingRunsQuery = React.useMemo<PipelineRunQuery>(
    () => ({
      style: 'konflux',
      filters: [
        { field: 'pipelineType', operator: 'equals', value: PipelineRunType.BUILD },
        { field: 'component', operator: 'equals', value: component?.metadata?.name ?? '' },
      ],
    }),
    [component?.metadata?.name],
  );
  const onboardingRunsPlan = React.useMemo(
    () =>
      buildPipelineRunListQueryPlan(onboardingRunsQuery, {
        matchExpressions: [
          {
            key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL,
            operator: 'In',
            values: PUSH_BUILD_EVENT_TYPES,
          },
        ],
      }),
    [onboardingRunsQuery],
  );
  const [pipelineRuns, pipelineRunsLoaded, pipelineRunsError] = usePipelineRunsV2(
    onboardingStatusNeedsMergeCheck ? (component?.metadata?.namespace ?? null) : null,
    {
      selector: onboardingRunsPlan.selector,
      filter: onboardingRunsPlan.tektonResultsFilter,
    },
  );

  const hasMergedPushBuild = React.useMemo(
    () =>
      onboardingStatusNeedsMergeCheck &&
      pipelineRunsLoaded &&
      hasMergedPushBuildForVersion(
        pipelineRuns ?? [],
        versionName,
        versionStatus?.['onboarding-time'],
        prBotName,
      ),
    [
      onboardingStatusNeedsMergeCheck,
      pipelineRunsLoaded,
      pipelineRuns,
      versionName,
      prBotName,
      versionStatus,
    ],
  );

  return [
    getVersionOnboardingState(component, versionName, hasMergedPushBuild),
    onboardingStatusNeedsMergeCheck ? pipelineRunsLoaded : true,
    pipelineRunsError,
  ];
};
