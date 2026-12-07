import { CheckCircleIcon } from '@patternfly/react-icons/dist/esm/icons/check-circle-icon';
import { ExclamationCircleIcon } from '@patternfly/react-icons/dist/esm/icons/exclamation-circle-icon';
import { ExclamationTriangleIcon } from '@patternfly/react-icons/dist/esm/icons/exclamation-triangle-icon';
import { RhUiPendingIcon } from '@patternfly/react-icons/dist/esm/icons/rh-ui-pending-icon';
import { RhUiSyncIcon } from '@patternfly/react-icons/dist/esm/icons/rh-ui-sync-icon';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { K8sQueryPatchResource } from '~/k8s';
import { ComponentModelV2 } from '~/models';
import { createStatusComponents } from '~/shared/components/StatusRegistry/StatusRegistryComponents';
import { createStatusRegistry } from '~/shared/utils/status-registry';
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

type VersionOnboardingInput = {
  component: ComponentKind | undefined | null;
  versionName: string | undefined;
  hasMergedPushBuild: boolean;
};

type VersionOnboardingContext = {
  versionStatus: ComponentVersionStatus | undefined;
  createConfig: ComponentCreatePipelineConfiguration | undefined;
  prUrl: string | undefined;
};

const resolveVersionOnboardingContext = ({
  component,
  versionName,
}: VersionOnboardingInput): VersionOnboardingContext => {
  const versionStatus = component?.status?.versions?.find((v) => v.name === versionName);
  return {
    versionStatus,
    createConfig: component?.spec?.actions?.['create-pipeline-configuration-pr'],
    prUrl: versionStatus?.['configuration-merge-url'],
  };
};

const warningIconColor = 'var(--pf-t--global--color--status--warning--default)';
const successIconColor = 'var(--pf-t--global--color--status--success--default)';
const dangerIconColor = 'var(--pf-t--global--color--status--danger--default)';
const orangeIconColor = 'var(--pf-t--global--color--nonstatus--orange--clicked)';
const blackIconColor = 'var(--pf-t--global--icon--color--nonstatus--on-gray--default)';

const syncIcon = <RhUiSyncIcon style={{ color: orangeIconColor }} />;
const pendingIcon = <RhUiPendingIcon style={{ color: blackIconColor }} />;

/**
 * Version onboarding status registry. Array position = predicate evaluation order
 * (first match wins); `weight` = display sort order (lower = more prominent).
 *
 * `hasMergedPushBuild` is computed by the caller (a push-type build PipelineRun for this
 * component+version, triggered by a non-bot actor, after the version's onboarding-time).
 * It can only prove a PR was merged, never that it was closed unmerged -- PrClosedWithoutMerge
 * and PrStateUnknown have no local-data proxy today and are never derived (see KFLUXUI-1935).
 */
export const VERSION_ONBOARDING_STATUS_REGISTRY = createStatusRegistry<
  VersionOnboardingState,
  VersionOnboardingInput,
  VersionOnboardingContext
>()({
  createContext: resolveVersionOnboardingContext,
  statuses: [
    {
      status: VersionOnboardingState.StatusUnavailable,
      match: (v, ctx) =>
        !v.component ||
        !v.versionName ||
        (!!ctx.versionStatus &&
          ctx.versionStatus['onboarding-status'] !== 'failed' &&
          ctx.versionStatus['onboarding-status'] !== 'succeeded'),
      category: 'neutral',
      label: 'Status unavailable',
      icon: pendingIcon,
      description: 'The onboarding status could not be loaded for this version.',
      weight: 90,
    },
    {
      status: VersionOnboardingState.ConfigPrRequested,
      match: (v, ctx) =>
        !ctx.versionStatus && isVersionRequestedForConfigPr(ctx.createConfig, v.versionName),
      category: 'info',
      label: 'Config PR requested',
      icon: syncIcon,
      description: 'A config PR has been requested for this version and is being prepared.',
      weight: 30,
    },
    {
      status: VersionOnboardingState.PendingOnboarding,
      match: (v, ctx) =>
        !ctx.versionStatus && !isVersionRequestedForConfigPr(ctx.createConfig, v.versionName),
      category: 'info',
      label: 'Pending onboarding',
      icon: syncIcon,
      description:
        'No onboarding has happened yet for this version. Request a config PR to start setting it up.',
      weight: 40,
    },
    {
      status: VersionOnboardingState.SetupFailed,
      match: (_v, ctx) => ctx.versionStatus?.['onboarding-status'] === 'failed',
      category: 'danger',
      label: 'Setup failed',
      icon: <ExclamationCircleIcon style={{ color: dangerIconColor }} />,
      description: 'Onboarding failed. The label includes additional error details.',
      reason: (_v, ctx) => ctx.versionStatus?.message,
      weight: 50,
    },
    {
      status: VersionOnboardingState.Onboarded,
      match: (v, ctx) =>
        ctx.versionStatus?.['onboarding-status'] === 'succeeded' &&
        !!ctx.prUrl &&
        v.hasMergedPushBuild,
      category: 'success',
      label: 'Onboarded',
      icon: <CheckCircleIcon style={{ color: successIconColor }} />,
      description: 'The config PR was merged and this version is fully onboarded.',
      weight: 10,
    },
    {
      status: VersionOnboardingState.AwaitingPrMerge,
      match: (_v, ctx) => ctx.versionStatus?.['onboarding-status'] === 'succeeded' && !!ctx.prUrl,
      category: 'info',
      label: 'Awaiting PR merge',
      icon: syncIcon,
      description:
        'We could not confirm the config PR was merged. If it is still open, merge it to finish onboarding this version.',
      weight: 20,
    },
    {
      status: VersionOnboardingState.ConfigurationNotVerified,
      match: (_v, ctx) => ctx.versionStatus?.['onboarding-status'] === 'succeeded' && !ctx.prUrl,
      category: 'neutral',
      label: 'Configuration not verified',
      icon: pendingIcon,
      description:
        'Onboarding finished without creating a config PR, so no pipeline configuration was verified for this version.',
      weight: 70,
    },
    {
      status: VersionOnboardingState.PrClosedWithoutMerge,
      match: () => false,
      category: 'warning',
      label: 'PR closed without merge',
      icon: <ExclamationTriangleIcon style={{ color: warningIconColor }} />,
      description: 'The config PR was closed without being merged. Request a new one to retry.',
      weight: 60,
    },
    {
      status: VersionOnboardingState.PrStateUnknown,
      match: () => false,
      category: 'neutral',
      label: 'PR state unknown',
      icon: pendingIcon,
      description: "The state of this version's config PR could not be determined.",
      weight: 80,
    },
  ],
});

export const VersionOnboardingStatusComponents = createStatusComponents(
  VERSION_ONBOARDING_STATUS_REGISTRY,
);

/**
 * Derives the user-facing onboarding state for one Component version via
 * VERSION_ONBOARDING_STATUS_REGISTRY; see its doc comment for the state model.
 */
export const getVersionOnboardingState = (
  component: ComponentKind | undefined | null,
  versionName: string | undefined,
  hasMergedPushBuild: boolean,
): VersionOnboardingInfo => {
  const input: VersionOnboardingInput = { component, versionName, hasMergedPushBuild };
  const state = VERSION_ONBOARDING_STATUS_REGISTRY.deriveStatus(input);
  const message = VERSION_ONBOARDING_STATUS_REGISTRY.getReason(input);
  const { prUrl } = resolveVersionOnboardingContext(input);

  if (state === VersionOnboardingState.SetupFailed) {
    return { state, prUrl, message };
  }
  if (
    state === VersionOnboardingState.AwaitingPrMerge ||
    state === VersionOnboardingState.Onboarded
  ) {
    return { state, prUrl };
  }
  return { state };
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
