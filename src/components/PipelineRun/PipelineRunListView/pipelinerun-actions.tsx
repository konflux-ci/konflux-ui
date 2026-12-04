import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TrackEvents } from '~/analytics';
import { useTrackAnalyticsEvent } from '~/analytics/hooks';
import { createDetailsPageActions } from '~/components/DetailsPage/utils';
import { useViewVulnerabilitiesAction } from '~/components/PipelineRun/PipelineRunListView/useViewVulnerabilitiesAction';
import { useSnapshot } from '~/hooks/useSnapshots';
import { logger } from '~/monitoring/logger';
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
import { startNewBuild, triggerVersionPushBuild } from '../../../utils/component-utils';
import { pipelineRunCancel, pipelineRunStop } from '../../../utils/pipeline-actions';
import { pipelineRunStatus } from '../../../utils/pipeline-utils';
import { isCancellableStatus } from '../../../utils/plr-status-config';
import { useAccessReviewForModel } from '../../../utils/rbac';
import type { Action as DetailsPageAction } from '../../DetailsPage/types';

export const BUILD_REQUEST_LABEL = 'test.appstudio.openshift.io/run';
const PIPELINE_RUN_CANCELLING_MESSAGE = 'Cannot rerun while the pipeline run is being cancelled';
const NO_RERUN_ACCESS = "You don't have access to rerun";

const isPullRequestEvent = (eventType?: string): boolean =>
  eventType === PipelineRunEventType.PULL ||
  eventType === PipelineRunEventType.MERGE_REQUEST.toLowerCase();

const pipelineRunComponentName = (pipelineRun?: PipelineRunKind): string | undefined =>
  pipelineRun?.metadata?.labels?.[PipelineRunLabel.COMPONENT] ||
  pipelineRun?.metadata?.labels?.[PipelineRunLabel.BUILD_COMPONENT];

const pipelineRunVersionName = (pipelineRun?: PipelineRunKind): string | undefined =>
  pipelineRun?.metadata?.labels?.[PipelineRunLabel.COMPONENT_VERSION] ||
  pipelineRun?.metadata?.annotations?.[PipelineRunLabel.BUILD_VERSION_ANNOTATION];

const pipelineRunType = (pipelineRun?: PipelineRunKind): string | undefined =>
  pipelineRun?.metadata?.labels?.[PipelineRunLabel.PIPELINE_TYPE] ||
  pipelineRun?.metadata?.labels?.[PipelineRunLabel.PIPELINE_TYPE_KONFLUX];

const isRevisedComponent = (component?: ComponentKind | null): boolean =>
  Boolean(component?.spec?.source?.versions?.length);

const isKonfluxComponent = (component?: ComponentKind | null): boolean =>
  Boolean(component?.apiVersion?.startsWith(`${ComponentModelV2.apiGroup}/`));

const versionMatches = (component: ComponentKind | null | undefined, version?: string): boolean =>
  Boolean(version && component?.spec?.source?.versions?.some((item) => item.name === version));

const versionIsCurrent = (component: ComponentKind | null | undefined, version?: string): boolean =>
  isKonfluxComponent(component)
    ? versionMatches(component, version)
    : !isRevisedComponent(component) || versionMatches(component, version);

const requestCurrentSourceBuild = (component: ComponentKind, version?: string) => {
  if (isKonfluxComponent(component) || isRevisedComponent(component)) {
    return version ? triggerVersionPushBuild(component, version) : Promise.resolve();
  }
  return startNewBuild(component);
};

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

export const usePipelinererunAction = (
  pipelineRun: PipelineRunKind,
  redirectPath?: string,
): RerunActionReturnType => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isIntegrationTestsPage = pathname?.includes('integrationtests') ?? false;
  const isSnapshotsPage = pathname?.includes('snapshots') ?? false;
  const namespace = useNamespace();
  const [canPatchLegacyComponent] = useAccessReviewForModel(ComponentModel, 'patch');
  const [canPatchRevisedComponent] = useAccessReviewForModel(ComponentModelV2, 'patch');
  const canPatchComponent = canPatchLegacyComponent || canPatchRevisedComponent;
  const [canPatchSnapshot] = useAccessReviewForModel(SnapshotModel, 'patch');
  const trackEvent = useTrackAnalyticsEvent();

  const version = pipelineRunVersionName(pipelineRun);
  const legacyName = pipelineRun?.metadata?.labels?.[PipelineRunLabel.COMPONENT];
  const revisedName = pipelineRun?.metadata?.labels?.[PipelineRunLabel.BUILD_COMPONENT];
  const [componentV1, componentV1Loaded, componentV1Error] = useComponent(
    namespace,
    legacyName ?? '',
  );
  const [componentV2, componentV2Loaded, componentV2Error] = useComponentV2(
    namespace,
    revisedName ?? '',
  );
  const component = revisedName ? componentV2 : componentV1;
  const componentLoaded = revisedName ? componentV2Loaded : componentV1Loaded;
  const componentError = component ? undefined : revisedName ? componentV2Error : componentV1Error;

  const snapShotLabel = pipelineRun?.metadata?.labels?.[PipelineRunLabel.SNAPSHOT];
  const status = pipelineRunStatus(pipelineRun);

  const [snapshot, , snapshotError] = useSnapshot(namespace, snapShotLabel);

  const isPushBuildType = [PipelineRunEventType.PUSH, PipelineRunEventType.INCOMING].includes(
    pipelineRun?.metadata?.labels?.[
      PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL
    ]?.toLowerCase() as PipelineRunEventType,
  );
  const runType = pipelineRunType(pipelineRun);

  const scenario = pipelineRun?.metadata?.labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO];
  const isCancelling = status === runStatus.Cancelling;

  const eventType = pipelineRun?.metadata?.labels?.[
    PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL
  ]?.toLowerCase() as PipelineRunEventType;
  const isPR = isPullRequestEvent(eventType);
  if (!isPR && eventType !== PipelineRunEventType.RETEST) {
    logger.warn(`Unknown event type: ${eventType}. Assuming not a PR.`);
  }

  return React.useMemo<RerunActionReturnType>(() => {
    switch (runType) {
      case PipelineRunType.BUILD: {
        if (!canPatchComponent) {
          return { ...defaultEmptyAction, disabledTooltip: NO_RERUN_ACCESS };
        }
        if (!isPushBuildType || !componentLoaded || componentError || !component) {
          return {
            ...defaultEmptyAction,
            disabledTooltip: isPR
              ? 'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request'
              : 'Rerun of a specific build pipeline is not supported.',
          };
        }
        if (!versionIsCurrent(component, version)) {
          return {
            ...defaultEmptyAction,
            disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
          };
        }

        return {
          ...defaultEmptyAction,
          cta: () =>
            requestCurrentSourceBuild(component, version).then(() => {
              if (isSnapshotsPage) return;
              navigate(
                redirectPath ??
                  PIPELINE_RUNS_LIST_PATH.createPath({
                    workspaceName: namespace,
                    applicationName: component.spec.application,
                  }),
              );
            }),
          isDisabled: isCancelling,
          disabledTooltip: isCancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
        };
      }

      case PipelineRunType.TEST: {
        if (!canPatchSnapshot) {
          return { ...defaultEmptyAction, disabledTooltip: NO_RERUN_ACCESS };
        }
        if (!snapshot || !scenario || snapshotError) {
          return {
            ...defaultEmptyAction,
            disabledTooltip: 'Missing snapshot or scenario',
          };
        }

        return {
          ...defaultEmptyAction,
          cta: () => {
            trackEvent(TrackEvents.integration_test_rerun_triggered_event, {});
            return rerunTestPipeline(snapshot, scenario).then(() => {
              if (isIntegrationTestsPage || isSnapshotsPage) return;
              navigate(
                redirectPath ??
                  PIPELINE_RUNS_LIST_PATH.createPath({
                    workspaceName: namespace,
                    applicationName: snapshot.spec.application,
                  }),
              );
            });
          },
          isDisabled: isCancelling,
          disabledTooltip: isCancelling ? PIPELINE_RUN_CANCELLING_MESSAGE : null,
        };
      }

      case PipelineRunType.TENANT:
      case PipelineRunType.MANAGED:
      case PipelineRunType.RELEASE:
      case PipelineRunType.FINAL: {
        return {
          ...defaultEmptyAction,
          disabledTooltip: `Cannot re-run pipeline run for the type ${runType}`,
        };
      }

      default: {
        return defaultEmptyAction;
      }
    }
  }, [
    redirectPath,
    canPatchComponent,
    canPatchSnapshot,
    runType,
    isPushBuildType,
    componentLoaded,
    componentError,
    component,
    version,
    navigate,
    namespace,
    snapshot,
    scenario,
    snapshotError,
    isIntegrationTestsPage,
    isSnapshotsPage,
    isPR,
    isCancelling,
    trackEvent,
  ]);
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

export const useRerunActionLazy = (pipelineRun: PipelineRunKind): LazyActionHookResult<Action> => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const namespace = useNamespace();
  const isIntegrationTestsPage = pathname?.includes('integrationtests') ?? false;
  const isSnapshotsPage = pathname?.includes('snapshots') ?? false;
  const [canPatchLegacyComponent] = useAccessReviewForModel(ComponentModel, 'patch');
  const [canPatchRevisedComponent] = useAccessReviewForModel(ComponentModelV2, 'patch');
  const canPatchComponent = canPatchLegacyComponent || canPatchRevisedComponent;
  const [canPatchSnapshot] = useAccessReviewForModel(SnapshotModel, 'patch');
  const trackEvent = useTrackAnalyticsEvent();

  const labels = pipelineRun?.metadata?.labels ?? {};
  const runType = pipelineRunType(pipelineRun);
  const version = pipelineRunVersionName(pipelineRun);
  const scenario = labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO];
  const componentName = pipelineRunComponentName(pipelineRun);
  const snapshotName = labels?.[PipelineRunLabel.SNAPSHOT];
  const applicationName = labels?.[PipelineRunLabel.APPLICATION];
  const eventType = labels?.[PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]?.toLowerCase() as
    PipelineRunEventType | undefined;
  const isPR = isPullRequestEvent(eventType);
  const isPushBuildType =
    eventType === PipelineRunEventType.PUSH || eventType === PipelineRunEventType.INCOMING;
  const status = pipelineRunStatus(pipelineRun);
  const isCancelling = status === runStatus.Cancelling;

  return useLazyActionMenu({
    loadContext: async () => {
      // Only load resources lazily - permissions are already checked upfront
      let component: ComponentKind | null = null;
      let snapshot: Snapshot | null = null;

      if (runType === PipelineRunType.BUILD && isPushBuildType && componentName) {
        const revisedName = labels[PipelineRunLabel.BUILD_COMPONENT];
        const legacyName = labels[PipelineRunLabel.COMPONENT];
        if (revisedName) {
          try {
            component = await k8sQueryGetResource<ComponentKind>({
              model: ComponentModelV2,
              queryOptions: { ns: namespace, name: revisedName },
            });
          } catch {
            component = null;
          }
        } else if (legacyName) {
          try {
            component = await k8sQueryGetResource<ComponentKind>({
              model: ComponentModel,
              queryOptions: { ns: namespace, name: legacyName },
            });
          } catch {
            component = null;
          }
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

      const noAccess: Action[] = [
        {
          id: 'rerun',
          label: 'Rerun',
          cta: () => Promise.resolve(),
          disabled: true,
          disabledTooltip: NO_RERUN_ACCESS,
        },
      ];

      switch (runType) {
        case PipelineRunType.BUILD: {
          if (!canPatchComponent) return noAccess;
          if (!isPushBuildType || isPR) {
            return [
              {
                id: 'rerun',
                label: 'Rerun',
                cta: () => Promise.resolve(),
                disabled: true,
                disabledTooltip: isPR
                  ? 'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request'
                  : 'Rerun of a specific build pipeline is not supported.',
              },
            ];
          }
          if (!rerunCtx?.component) {
            return [
              {
                id: 'rerun',
                label: 'Rerun',
                cta: () => Promise.resolve(),
                disabled: true,
                disabledTooltip: 'Component not available',
              },
            ];
          }
          if (!versionIsCurrent(rerunCtx.component, version)) {
            return [
              {
                id: 'rerun',
                label: 'Rerun',
                cta: () => Promise.resolve(),
                disabled: true,
                disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
              },
            ];
          }
          return [
            {
              id: 'rerun',
              label: 'Rerun',
              cta: () =>
                requestCurrentSourceBuild(rerunCtx.component, version).then(() => {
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
          if (!canPatchSnapshot) return noAccess;
          if (!rerunCtx?.snapshot || !scenario) {
            return [
              {
                id: 'rerun',
                label: 'Rerun',
                cta: () => Promise.resolve(),
                disabled: true,
                disabledTooltip: 'Missing snapshot or scenario',
              },
            ];
          }
          return [
            {
              id: 'rerun',
              label: 'Rerun',
              cta: () => {
                trackEvent(TrackEvents.integration_test_rerun_triggered_event, {});
                return rerunTestPipeline(rerunCtx.snapshot, scenario).then(() => {
                  if (isIntegrationTestsPage || isSnapshotsPage) return;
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
          return [
            {
              id: 'rerun',
              label: 'Rerun',
              cta: () => Promise.resolve(),
              disabled: true,
              disabledTooltip: `Cannot re-run pipeline run for the type ${runType}`,
            },
          ];
        default:
          return [
            {
              id: 'rerun',
              label: 'Rerun',
              cta: () => Promise.resolve(),
              disabled: true,
              disabledTooltip: 'Action not available for this build type',
            },
          ];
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
  const vulnerabilityActions = useViewVulnerabilitiesAction(pipelineRun);

  const sharedActions: Action[] = [
    {
      id: rerun.key,
      label: rerun.label,
      disabled: rerun.isDisabled,
      disabledTooltip: rerun.disabledTooltip ?? undefined,
      cta: rerun.cta,
    },
    ...buildStopCancelActions(pipelineRun, canPatchPipelineRun),
    ...vulnerabilityActions,
    ...(pipelineRun ? [downloadYamlAction(pipelineRun)] : []),
  ];

  return createDetailsPageActions(sharedActions, navigate);
};
