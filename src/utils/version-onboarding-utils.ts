import { PipelineRunLabel } from '~/consts/pipelinerun';
import { K8sQueryPatchResource } from '~/k8s';
import { ComponentModelV2 } from '~/models';
import {
  ComponentCreatePipelineConfiguration,
  ComponentKind,
  ComponentVersionStatus,
} from '~/types/component';
import { PipelineRunKind } from '~/types/pipeline-run';

// per-version onboarding / config-PR status, shown on the Components list,
// a Component's Versions list, and a ComponentGroup's Components list.
export enum VersionOnboardingState {
  PendingOnboarding = 'pending-onboarding',
  ConfigPrRequested = 'config-pr-requested',
  AwaitingPrMerge = 'awaiting-pr-merge',
  Onboarded = 'onboarded',
  PrClosedWithoutMerge = 'pr-closed-without-merge',
  SetupFailed = 'setup-failed',
  ConfigurationNotVerified = 'configuration-not-verified',
  PrStateUnknown = 'pr-state-unknown',
  StatusUnavailable = 'status-unavailable',
}

export type VersionOnboardingInfo = {
  state: VersionOnboardingState;
  prUrl?: string;
  message?: string;
};

const isVersionRequestedForConfigPr = (
  createConfig: ComponentCreatePipelineConfiguration | undefined,
  versionName: string,
): boolean =>
  !!createConfig &&
  (createConfig['all-versions'] === true ||
    createConfig.version === versionName ||
    (createConfig.versions ?? []).includes(versionName));

/**
 * Derives the user-facing onboarding state for one Component version.
 *
 * `hasMergedPushBuild` must be computed by the caller (a push-type build PipelineRun for this
 * component+version, triggered by a non-bot actor, after the version's onboarding-time) -- this
 * function stays framework-free and only combines signals it's given.
 *
 * `hasMergedPushBuild` can only prove a PR was merged, never that it was closed
 * unmerged -- that state (PrClosedWithoutMerge) and PrStateUnknown have no local-data proxy today
 * and are never returned.
 */
export const getVersionOnboardingState = (
  component: ComponentKind | undefined | null,
  versionName: string | undefined,
  hasMergedPushBuild: boolean,
): VersionOnboardingInfo => {
  if (!component || !versionName) {
    return { state: VersionOnboardingState.StatusUnavailable };
  }

  const versionStatus = component.status?.versions?.find((v) => v.name === versionName);
  const createConfig = component.spec?.actions?.['create-pipeline-configuration-pr'];

  if (!versionStatus) {
    return isVersionRequestedForConfigPr(createConfig, versionName)
      ? { state: VersionOnboardingState.ConfigPrRequested }
      : { state: VersionOnboardingState.PendingOnboarding };
  }

  const prUrl = versionStatus['configuration-merge-url'];

  if (versionStatus['onboarding-status'] === 'failed') {
    return { state: VersionOnboardingState.SetupFailed, prUrl, message: versionStatus.message };
  }

  if (versionStatus['onboarding-status'] === 'succeeded') {
    if (!prUrl) {
      return { state: VersionOnboardingState.ConfigurationNotVerified };
    }
    return hasMergedPushBuild
      ? { state: VersionOnboardingState.Onboarded, prUrl }
      : { state: VersionOnboardingState.AwaitingPrMerge, prUrl };
  }

  return { state: VersionOnboardingState.StatusUnavailable };
};

// component-v2's generated PipelineRuns carry the version under V2_COMPONENT_VERSION -- usually as
// an annotation, sometimes also as a label
// TODO: we might need to refactor this as part of the epic ticket: https://redhat.atlassian.net/browse/KFLUXUI-1935
export const matchesVersion = (plr: PipelineRunKind, versionName: string): boolean =>
  (plr.metadata?.labels?.[PipelineRunLabel.V2_COMPONENT_VERSION] ??
    plr.metadata?.annotations?.[PipelineRunLabel.V2_COMPONENT_VERSION]) === versionName;

/**
 * Whether `pipelineRuns` (already fetched by the caller, scoped to one component's push-type
 * build runs) contains proof that `versionName`'s config PR was merged: see
 * `getVersionOnboardingState`'s doc comment for why a push build is used as that proof.
 */
export const hasMergedPushBuildForVersion = (
  pipelineRuns: PipelineRunKind[],
  versionName: string,
  onboardingTime: string | undefined,
  prBotName: string,
): boolean =>
  pipelineRuns.some(
    (plr) =>
      matchesVersion(plr, versionName) &&
      !plr.metadata?.annotations?.[PipelineRunLabel.COMMIT_USER_LABEL]?.includes(prBotName) &&
      (!onboardingTime ||
        new Date(plr.metadata?.creationTimestamp ?? '') > new Date(onboardingTime)),
  );

export type VersionsOnboardingSummary = {
  total: number;
  onboardedCount: number;
  secondaryCounts: Partial<Record<VersionOnboardingState, number>>;
};

/**
 * Aggregates every declared version's onboarding state for the Components list column (e.g.
 * "2/3 onboarded · 1 awaiting PR merge").
 */
export const summarizeVersionsOnboarding = (
  component: ComponentKind | undefined,
  hasMergedPushBuildForVersionName: (versionName: string) => boolean,
): VersionsOnboardingSummary => {
  const versions = component?.spec?.source?.versions ?? [];
  const summary: VersionsOnboardingSummary = {
    total: versions.length,
    onboardedCount: 0,
    secondaryCounts: {},
  };

  for (const version of versions) {
    const { state } = getVersionOnboardingState(
      component,
      version.name,
      hasMergedPushBuildForVersionName(version.name),
    );
    if (state === VersionOnboardingState.Onboarded) {
      summary.onboardedCount += 1;
    } else {
      summary.secondaryCounts[state] = (summary.secondaryCounts[state] ?? 0) + 1;
    }
  }

  return summary;
};

/**
 * Requests a config PR for exactly one version, preserving any versions already queued by an
 * earlier request.
 */
export const requestConfigPr = (
  component: ComponentKind | undefined | null,
  versionName: string,
) => {
  const current = component?.spec?.actions?.['create-pipeline-configuration-pr'];
  const queuedVersions = new Set(current?.versions ?? []);
  if (current?.version) {
    queuedVersions.add(current.version);
  }
  queuedVersions.add(versionName);

  return K8sQueryPatchResource({
    model: ComponentModelV2,
    queryOptions: {
      name: component?.metadata?.name,
      ns: component?.metadata?.namespace,
    },
    patches: [
      // JSON Patch 'add' requires the parent path to exist; spec.actions is optional and may not
      // have been set yet (e.g. a version just added to spec, before the controller's next
      // reconcile populates it).
      ...(component?.spec?.actions
        ? []
        : [{ op: 'add' as const, path: '/spec/actions', value: {} }]),
      {
        op: 'add',
        path: '/spec/actions/create-pipeline-configuration-pr',
        // an all-versions request already covers every version - keep it instead of narrowing
        // the request to named versions
        value:
          current?.['all-versions'] === true
            ? { 'all-versions': true }
            : { versions: Array.from(queuedVersions) },
      },
    ],
  });
};

// Whether a version's config PR request needs a merge check (i.e. whether the version is in the
// ambiguous succeeded+PR-url state that requires a push-type build to prove the PR was merged)
export const needsMergeCheck = (versionStatus: ComponentVersionStatus | undefined) =>
  versionStatus?.['onboarding-status'] === 'succeeded' &&
  !!versionStatus['configuration-merge-url'];
