import * as React from 'react';
import { PUSH_BUILD_EVENT_TYPES, PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { ComponentKind } from '~/types';
import { buildPipelineRunListQueryPlan, PipelineRunQuery } from '~/utils/pipelinerun-metadata';
import {
  hasMergedPushBuildForVersion,
  needsMergeCheck,
  summarizeVersionsOnboarding,
  VersionsOnboardingSummary,
} from '~/utils/version-onboarding-utils';
import { useApplicationPipelineGitHubApp } from './useApplicationPipelineGitHubApp';
import { usePipelineRunsV2 } from './usePipelineRunsV2';

/**
 * Aggregate onboarding state across every version declared on a component-v2 Component
 * Fetches push-type build PipelineRuns once for the whole
 * component -- not once per version -- then matches each version client-side, the same way
 * useVersionOnboardingState does for a single version.
 *
 * @returns [summary, loaded, error] -- `error` is the merge-check query's error, if any; the
 * caller decides how to display it (the computed `summary` is not overridden here).
 */
export const useComponentVersionsOnboardingSummary = (
  component: ComponentKind | undefined,
): [VersionsOnboardingSummary, boolean, unknown] => {
  const versionStatuses = component?.status?.versions;
  const versionStatusByName = React.useMemo(
    () =>
      new Map((versionStatuses ?? []).map((versionStatus) => [versionStatus.name, versionStatus])),
    [versionStatuses],
  );
  const onboardingStatusNeedsMergeCheck = (component?.spec?.source?.versions ?? []).some(
    (version) => {
      const versionStatus = versionStatusByName.get(version.name);
      return needsMergeCheck(versionStatus);
    },
  );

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

  const summary = React.useMemo(
    () =>
      summarizeVersionsOnboarding(component, (versionName) => {
        if (!onboardingStatusNeedsMergeCheck || !pipelineRunsLoaded) {
          return false;
        }
        return hasMergedPushBuildForVersion(
          pipelineRuns ?? [],
          versionName,
          versionStatusByName.get(versionName)?.['onboarding-time'],
          prBotName,
        );
      }),
    [
      component,
      versionStatusByName,
      onboardingStatusNeedsMergeCheck,
      pipelineRunsLoaded,
      pipelineRuns,
      prBotName,
    ],
  );

  return [summary, onboardingStatusNeedsMergeCheck ? pipelineRunsLoaded : true, pipelineRunsError];
};
