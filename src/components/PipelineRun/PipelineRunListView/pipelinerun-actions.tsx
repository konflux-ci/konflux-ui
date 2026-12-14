import { useLocation, useNavigate } from 'react-router-dom';
import { TrackEvents } from '~/analytics';
import { useTrackAnalyticsEvent } from '~/analytics/hooks';
import { createDetailsPageActions } from '~/components/DetailsPage/utils';
import { useViewVulnerabilitiesAction } from '~/components/PipelineRun/PipelineRunListView/useViewVulnerabilitiesAction';
import { useSnapshot } from '~/hooks/useSnapshots';
import { PIPELINE_RUNS_LIST_PATH } from '~/routes/paths';
import { useNamespace } from '~/shared/providers/Namespace';
import { downloadYamlAction } from '~/utils/common-utils';
import {
  PipelineRunEventType,
  PipelineRunLabel,
  PipelineRunType,
  runStatus,
} from '../../../consts/pipelinerun';
import { useComponent } from '../../../hooks/useComponents';
import { useComponentV2 } from '../../../hooks/useComponentsV2';
import { K8sQueryPatchResource, k8sQueryGetResource } from '../../../k8s';
import { ComponentModel, ComponentModelV2, PipelineRunModel, SnapshotModel } from '../../../models';
import { Action } from '../../../shared/components/action-menu/types';
import { useLazyActionMenu, composeLazyActions, LazyActionHookResult } from '../../../shared/hooks';
import { ComponentKind, PipelineRunKind } from '../../../types';
import { Snapshot } from '../../../types/coreBuildService';
import { startNewBuild, startNewBuildV2 } from '../../../utils/component-utils';
import { pipelineRunCancel, pipelineRunStop } from '../../../utils/pipeline-actions';
import { pipelineRunStatus } from '../../../utils/pipeline-utils';
import {
  getPipelineRunMetadata,
  inferPipelineRunMetadataStyle,
} from '../../../utils/pipelinerun-metadata';
import { isCancellableStatus } from '../../../utils/plr-status-config';
import { useAccessReviewForModel } from '../../../utils/rbac';
import type { Action as DetailsPageAction } from '../../DetailsPage/types';

export const BUILD_REQUEST_LABEL = 'test.appstudio.openshift.io/run';
const PIPELINE_RUN_CANCELLING_MESSAGE = 'Cannot rerun while the pipeline run is being cancelled';

// [TODO]: remove this once Snapshot details page is added

export const rerunTestPipeline = (snapshot: Snapshot, scenario) => {
  return K8sQueryPatchResource({
    model: SnapshotModel,
    queryOptions: {
      name: snapshot.metadata.name,
      ns: snapshot.metadata.namespace,
    },
    patches: [
      {
        op: 'add',
        path: `/metadata/labels/${BUILD_REQUEST_LABEL.replace('/', '~1')}`,
        value: scenario,
      },
    ],
  });
};

type RerunActionReturnType = {
  cta: () => Promise<void>;
  isDisabled: boolean;
  disabledTooltip: string | null;
  key: string;
  label: string;
};

const defaultEmptyAction: RerunActionReturnType = {
  cta: () => Promise.resolve(),
  isDisabled: true,
  disabledTooltip: 'Action not available for this build type',
  key: 'rerun',
  label: 'Rerun',
};

const NO_RERUN_ACCESS_TOOLTIP = "You don't have access to rerun";
const RETEST_PR_TOOLTIP =
  'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request';
const BUILD_NOT_SUPPORTED_TOOLTIP = 'Rerun of a specific build pipeline is not supported.';

/** PRs cover both GitHub pull requests and GitLab merge requests. */
const isPullRequestEvent = (eventType?: string): boolean =>
  eventType === PipelineRunEventType.PULL ||
  eventType === PipelineRunEventType.MERGE_REQUEST.toLowerCase();

/** The version identified by the run must still exist on the component. */
const versionIsCurrent = (component: ComponentKind | null, version?: string): boolean =>
  Boolean(version && component?.spec?.source?.versions?.some((v) => v.name === version));

/** Context shared by both rerun styles: navigation, snapshot, scenario, state. */
type RerunBase = {
  navigate: ReturnType<typeof useNavigate>;
  namespace?: string;
  snapshot: Snapshot | undefined;
  snapshotError: unknown;
  scenario: string | undefined;
  isPushBuildType: boolean;
  isPR: boolean;
  isCancelling: boolean;
  canPatchSnapshot: boolean;
  trackEvent: ReturnType<typeof useTrackAnalyticsEvent>;
  isIntegrationTestsPage: boolean;
  isSnapshotsPage: boolean;
};

const useRerunBase = (pipelineRun: PipelineRunKind): RerunBase => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const namespace = useNamespace();
  const [canPatchSnapshot] = useAccessReviewForModel(SnapshotModel, 'patch');
  const trackEvent = useTrackAnalyticsEvent();

  const snapShotLabel = pipelineRun?.metadata?.labels?.[PipelineRunLabel.SNAPSHOT];
  const [snapshot, , snapshotError] = useSnapshot(namespace, snapShotLabel);
  const scenario = pipelineRun?.metadata?.labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO];

  const eventType = pipelineRun?.metadata?.labels?.[
    PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL
  ]?.toLowerCase() as PipelineRunEventType;
  const isPR = isPullRequestEvent(eventType);
  if (!isPR && eventType !== PipelineRunEventType.RETEST) {
    // eslint-disable-next-line no-console
    console.warn(`Unknown event type: ${eventType}. Assuming not a PR.`);
  }

  return {
    navigate,
    namespace,
    snapshot,
    snapshotError,
    scenario,
    isPushBuildType: [PipelineRunEventType.PUSH, PipelineRunEventType.INCOMING].includes(eventType),
    isPR,
    isCancelling: pipelineRunStatus(pipelineRun) === runStatus.Cancelling,
    canPatchSnapshot,
    trackEvent,
    isIntegrationTestsPage: pathname?.includes('integrationtests') ?? false,
    isSnapshotsPage: pathname?.includes('snapshots') ?? false,
  };
};

/** Shared unsupported-type outcome. */
const unsupportedRerunOutcome = (runType: string): RerunActionReturnType => ({
  ...defaultEmptyAction,
  disabledTooltip: `Cannot re-run pipeline run for the type ${runType}`,
});

/**
 * Shared test-rerun outcome: the scenario is requested again through the run's
 * Snapshot in both models. `getNavigatePath` yields the return destination
 * lazily — the legacy application-list fallback reads `snapshot.spec.application`,
 * which may not exist on dismissed lookups; konflux callers pass only the explicit
 * redirect path and otherwise stay in place.
 */
const buildTestRerunOutcome = (
  base: RerunBase,
  getNavigatePath: () => string | undefined,
): RerunActionReturnType => {
  if (!base.canPatchSnapshot) {
    return { ...defaultEmptyAction, disabledTooltip: NO_RERUN_ACCESS_TOOLTIP };
  }
  if (!base.snapshot || !base.scenario || base.snapshotError) {
    return { ...defaultEmptyAction, disabledTooltip: 'Missing snapshot or scenario' };
  }
  return {
    ...defaultEmptyAction,
    cta: () => {
      base.trackEvent(TrackEvents.integration_test_rerun_triggered_event, {});
      return rerunTestPipeline(base.snapshot, base.scenario).then(() => {
        if (base.isIntegrationTestsPage || base.isSnapshotsPage) return;
        const navigatePath = getNavigatePath();
        if (!navigatePath) return;
        base.navigate(navigatePath);
      });
    },
    isDisabled: base.isCancelling,
    disabledTooltip: base.isCancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
  };
};

/** Legacy (application) rerun: v1 Component lookup and PAC build request. */
const useLegacyRerunAction = (
  base: RerunBase,
  pipelineRun: PipelineRunKind,
  redirectPath: string | undefined,
): RerunActionReturnType => {
  const [canPatchComponent] = useAccessReviewForModel(ComponentModel, 'patch');
  const [component, componentLoaded, componentError] = useComponent(
    base.namespace,
    pipelineRun?.metadata?.labels?.[PipelineRunLabel.COMPONENT],
  );
  const runType = pipelineRun?.metadata?.labels?.[PipelineRunLabel.PIPELINE_TYPE];

  switch (runType) {
    case PipelineRunType.BUILD: {
      if (!canPatchComponent) {
        return { ...defaultEmptyAction, disabledTooltip: NO_RERUN_ACCESS_TOOLTIP };
      }
      if (!base.isPushBuildType || !componentLoaded || componentError) {
        return {
          ...defaultEmptyAction,
          disabledTooltip: base.isPR ? RETEST_PR_TOOLTIP : BUILD_NOT_SUPPORTED_TOOLTIP,
        };
      }
      return {
        ...defaultEmptyAction,
        cta: () =>
          startNewBuild(component).then(() => {
            if (base.isSnapshotsPage) return;
            base.navigate(
              redirectPath ??
                PIPELINE_RUNS_LIST_PATH.createPath({
                  workspaceName: base.namespace,
                  applicationName: component.spec.application,
                }),
            );
          }),
        isDisabled: base.isCancelling,
        disabledTooltip: base.isCancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
      };
    }
    case PipelineRunType.TEST:
      return buildTestRerunOutcome(base, () => {
        if (redirectPath) return redirectPath;
        return base.snapshot
          ? PIPELINE_RUNS_LIST_PATH.createPath({
              workspaceName: base.namespace,
              applicationName: base.snapshot.spec.application,
            })
          : undefined;
      });
    case PipelineRunType.TENANT:
    case PipelineRunType.MANAGED:
    case PipelineRunType.RELEASE:
    case PipelineRunType.FINAL:
      return unsupportedRerunOutcome(runType);
    default:
      return defaultEmptyAction;
  }
};

/**
 * New Component model rerun: resolves the ComponentV2 by the run's konflux
 * component label and requests a build of the version identified by the run
 * through the version-specific `trigger-push-build` action — from the
 * version's current source, not a replay of the historical run. Without a
 * redirect path the user stays in the component/group context.
 */
const useKonfluxRerunAction = (
  base: RerunBase,
  pipelineRun: PipelineRunKind,
  redirectPath: string | undefined,
): RerunActionReturnType => {
  const [canPatchComponentV2] = useAccessReviewForModel(ComponentModelV2, 'patch');
  const [component, componentLoaded, componentError] = useComponentV2(
    base.namespace,
    getPipelineRunMetadata(pipelineRun, 'component', 'konflux') ?? '',
  );
  const runType = getPipelineRunMetadata(pipelineRun, 'pipelineType');
  const version = getPipelineRunMetadata(pipelineRun, 'componentVersion', 'konflux');

  switch (runType) {
    case PipelineRunType.BUILD: {
      if (!canPatchComponentV2) {
        return { ...defaultEmptyAction, disabledTooltip: NO_RERUN_ACCESS_TOOLTIP };
      }
      if (
        !base.isPushBuildType ||
        !componentLoaded ||
        componentError ||
        !component ||
        !versionIsCurrent(component, version)
      ) {
        return {
          ...defaultEmptyAction,
          disabledTooltip: base.isPR ? RETEST_PR_TOOLTIP : BUILD_NOT_SUPPORTED_TOOLTIP,
        };
      }
      return {
        ...defaultEmptyAction,
        cta: () =>
          startNewBuildV2(component, [version])?.then(() => {
            if (base.isSnapshotsPage || !redirectPath) return;
            base.navigate(redirectPath);
          }),
        isDisabled: base.isCancelling,
        disabledTooltip: base.isCancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
      };
    }
    case PipelineRunType.TEST:
      return buildTestRerunOutcome(base, () => redirectPath);
    case PipelineRunType.TENANT:
    case PipelineRunType.MANAGED:
    case PipelineRunType.RELEASE:
    case PipelineRunType.FINAL:
      return unsupportedRerunOutcome(runType);
    default:
      return defaultEmptyAction;
  }
};

/**
 * Model-aware rerun action. The run's own metadata bindings (ADR 0001 §7)
 * decide which component model handles it: konflux-keyed runs go through
 * ComponentV2's version-specific trigger, legacy-keyed runs keep the v1 PAC
 * path. Both sub-actions are mounted — a run carries only its own model's
 * name binding, so the other lookup stays a disabled no-op — and the inferred
 * style selects the result.
 */
export const usePipelinererunAction = (
  pipelineRun: PipelineRunKind,
  redirectPath?: string,
): RerunActionReturnType => {
  const base = useRerunBase(pipelineRun);
  const style = inferPipelineRunMetadataStyle(pipelineRun);
  const legacyAction = useLegacyRerunAction(base, pipelineRun, redirectPath);
  const konfluxAction = useKonfluxRerunAction(base, pipelineRun, redirectPath);
  return style === 'konflux' ? konfluxAction : legacyAction;
};

/** Shared stop/cancel action definitions used by list and details views. */
export const buildStopCancelActions = (
  pipelineRun: PipelineRunKind,
  canPatch: boolean,
): Action[] => {
  const status = pipelineRunStatus(pipelineRun);
  const isRunning = status === runStatus.Running;
  return [
    {
      cta: () => pipelineRunStop(pipelineRun),
      id: 'pipelinerun-stop',
      label: 'Stop',
      tooltip: 'Let the running tasks complete, then execute "finally" tasks',
      disabled: !isRunning || !canPatch,
      disabledTooltip: !canPatch ? "You don't have access to stop this pipeline" : undefined,
    },
    {
      cta: () => pipelineRunCancel(pipelineRun),
      id: 'pipelinerun-cancel',
      label: 'Cancel',
      tooltip: 'Cancel this pipeline run',
      disabled: !isCancellableStatus(pipelineRun) || !canPatch,
      disabledTooltip: !canPatch ? "You don't have access to cancel this pipeline" : undefined,
    },
  ];
};

/**
 * @deprecated use usePipelinerunActionsLazy instead
 */
export const usePipelinerunActions = (pipelineRun: PipelineRunKind): Action[] => {
  const { cta, isDisabled, disabledTooltip, key, label } = usePipelinererunAction(pipelineRun);

  const [canPatchPipelineRun] = useAccessReviewForModel(PipelineRunModel, 'patch');

  return [
    {
      id: key,
      label,
      disabled: isDisabled,
      disabledTooltip,
      cta,
    },
    ...buildStopCancelActions(pipelineRun, canPatchPipelineRun),
  ];
};

/**
 * Model-aware lazy rerun. The run's own metadata bindings decide which
 * component model to load and which build trigger to use: konflux-keyed
 * runs resolve a ComponentV2 and request the version-specific
 * trigger-push-build (staying in the component/group context); legacy-keyed
 * runs keep the v1 PAC path and application-list navigation. The test-rerun
 * path is shared: the scenario is requested again through the snapshot in
 * both models.
 */
export const useRerunActionLazy = (pipelineRun: PipelineRunKind): LazyActionHookResult<Action> => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const namespace = useNamespace();
  const isIntegrationTestsPage = pathname?.includes('integrationtests') ?? false;
  const isSnapshotsPage = pathname?.includes('snapshots') ?? false;
  const [canPatchLegacyComponent] = useAccessReviewForModel(ComponentModel, 'patch');
  const [canPatchKonfluxComponent] = useAccessReviewForModel(ComponentModelV2, 'patch');
  const [canPatchSnapshot] = useAccessReviewForModel(SnapshotModel, 'patch');
  const trackEvent = useTrackAnalyticsEvent();

  const labels = pipelineRun?.metadata?.labels ?? {};
  const style = inferPipelineRunMetadataStyle(pipelineRun);
  const runType = getPipelineRunMetadata(pipelineRun, 'pipelineType');
  const scenario = labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO];
  const componentName = getPipelineRunMetadata(pipelineRun, 'component', style);
  const version = getPipelineRunMetadata(pipelineRun, 'componentVersion', style);
  const snapshotName = labels?.[PipelineRunLabel.SNAPSHOT];
  const applicationName = labels?.[PipelineRunLabel.APPLICATION];
  const eventType = labels?.[PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]?.toLowerCase() as
    PipelineRunEventType | undefined;
  const isPR = isPullRequestEvent(eventType);
  const isPushBuildType =
    eventType === PipelineRunEventType.PUSH || eventType === PipelineRunEventType.INCOMING;
  const status = pipelineRunStatus(pipelineRun);
  const isCancelling = status === runStatus.Cancelling;

  const componentModel = style === 'konflux' ? ComponentModelV2 : ComponentModel;
  const canPatchComponent =
    style === 'konflux' ? canPatchKonfluxComponent : canPatchLegacyComponent;

  return useLazyActionMenu({
    loadContext: async () => {
      // Only load resources lazily - permissions are already checked upfront
      let component: ComponentKind | null = null;
      let snapshot: Snapshot | null = null;

      if (runType === PipelineRunType.BUILD && isPushBuildType && componentName) {
        try {
          component = await k8sQueryGetResource<ComponentKind>({
            model: componentModel,
            queryOptions: { ns: namespace, name: componentName },
          });
        } catch {
          component = null;
        }
      }

      if (runType === PipelineRunType.TEST && snapshotName) {
        try {
          snapshot = await k8sQueryGetResource<Snapshot>({
            model: SnapshotModel,
            queryOptions: { ns: namespace, name: snapshotName },
          });
        } catch {
          snapshot = null;
        }
      }

      return { component, snapshot };
    },
    buildActions: (ctx): Action[] => {
      const rerunCtx = ctx as { component: ComponentKind | null; snapshot: Snapshot | null } | null;

      const disabledRerun = (disabledTooltip: string): Action => ({
        id: 'rerun',
        label: 'Rerun',
        cta: () => Promise.resolve(),
        disabled: true,
        disabledTooltip,
      });

      switch (runType) {
        case PipelineRunType.BUILD: {
          if (!canPatchComponent) {
            return [disabledRerun(NO_RERUN_ACCESS_TOOLTIP)];
          }
          if (!isPushBuildType || isPR) {
            return [disabledRerun(isPR ? RETEST_PR_TOOLTIP : BUILD_NOT_SUPPORTED_TOOLTIP)];
          }
          if (!rerunCtx?.component) {
            return [disabledRerun('Component not available')];
          }
          if (style === 'konflux') {
            if (!versionIsCurrent(rerunCtx.component, version)) {
              return [disabledRerun(BUILD_NOT_SUPPORTED_TOOLTIP)];
            }
            return [
              {
                id: 'rerun',
                label: 'Rerun',
                cta: async () => {
                  const fresh = await k8sQueryGetResource<ComponentKind>({
                    model: ComponentModelV2,
                    queryOptions: { ns: namespace, name: componentName },
                  });
                  if (!versionIsCurrent(fresh, version)) return;
                  await startNewBuildV2(fresh, [version]);
                },
                disabled: isCancelling,
                disabledTooltip: isCancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
              },
            ];
          }
          return [
            {
              id: 'rerun',
              label: 'Rerun',
              cta: () =>
                startNewBuild(rerunCtx.component).then(() => {
                  if (isSnapshotsPage) return;
                  navigate(
                    PIPELINE_RUNS_LIST_PATH.createPath({
                      workspaceName: namespace,
                      applicationName,
                    }),
                  );
                }),
              disabled: isCancelling,
              disabledTooltip: isCancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
            },
          ];
        }
        case PipelineRunType.TEST: {
          if (!canPatchSnapshot) {
            return [disabledRerun(NO_RERUN_ACCESS_TOOLTIP)];
          }
          if (!rerunCtx?.snapshot || !scenario) {
            return [disabledRerun('Missing snapshot or scenario')];
          }
          return [
            {
              id: 'rerun',
              label: 'Rerun',
              cta: () => {
                trackEvent(TrackEvents.integration_test_rerun_triggered_event, {});
                return rerunTestPipeline(rerunCtx.snapshot, scenario).then(() => {
                  if (isIntegrationTestsPage || isSnapshotsPage) return;
                  if (style === 'konflux') return; // stay in the group context
                  navigate(
                    PIPELINE_RUNS_LIST_PATH.createPath({
                      workspaceName: namespace,
                      applicationName: rerunCtx.snapshot?.spec.application,
                    }),
                  );
                });
              },
              disabled: isCancelling,
              disabledTooltip:
                status === runStatus.Cancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
            },
          ];
        }
        case PipelineRunType.TENANT:
        case PipelineRunType.MANAGED:
        case PipelineRunType.RELEASE:
        case PipelineRunType.FINAL:
          return [disabledRerun(`Cannot re-run pipeline run for the type ${runType}`)];
        default:
          return [disabledRerun('Action not available for this build type')];
      }
    },
  });
};

export const useStopCancelActionsLazy = (
  pipelineRun: PipelineRunKind,
): LazyActionHookResult<Action> => {
  const [canPatchPipelineRun] = useAccessReviewForModel(PipelineRunModel, 'patch');

  return useLazyActionMenu({
    buildActions: () => buildStopCancelActions(pipelineRun, canPatchPipelineRun),
  });
};

export const useDownloadYamlActionLazy = (
  pipelineRun: PipelineRunKind,
): LazyActionHookResult<Action> => {
  return useLazyActionMenu({
    buildActions: () => {
      return [downloadYamlAction(pipelineRun)];
    },
  });
};

export const usePipelinerunActionsLazy = (
  pipelineRun: PipelineRunKind,
): LazyActionHookResult<Action> => {
  const rerunHook = useRerunActionLazy(pipelineRun);
  const stopCancelHook = useStopCancelActionsLazy(pipelineRun);
  const viewVulnerabilitiesActions: LazyActionHookResult<Action> = [
    useViewVulnerabilitiesAction(pipelineRun),
  ];
  const downloadYamlHook = useDownloadYamlActionLazy(pipelineRun);

  return composeLazyActions(
    rerunHook,
    stopCancelHook,
    viewVulnerabilitiesActions,
    downloadYamlHook,
  );
};

/** Returns all PipelineRun actions converted to the DetailsPage action shape. */
export const usePipelineRunDetailsPageActions = (
  pipelineRun: PipelineRunKind,
  redirectPath?: string,
): DetailsPageAction[] => {
  const navigate = useNavigate();
  const rerun = usePipelinererunAction(pipelineRun, redirectPath);
  const [canPatchPipelineRun] = useAccessReviewForModel(PipelineRunModel, 'patch');

  const sharedActions: Action[] = [
    {
      id: rerun.key,
      label: rerun.label,
      disabled: rerun.isDisabled,
      disabledTooltip: rerun.disabledTooltip ?? undefined,
      cta: rerun.cta,
    },
    ...buildStopCancelActions(pipelineRun, canPatchPipelineRun),
    ...(pipelineRun ? [downloadYamlAction(pipelineRun)] : []),
  ];

  return createDetailsPageActions(sharedActions, navigate);
};
