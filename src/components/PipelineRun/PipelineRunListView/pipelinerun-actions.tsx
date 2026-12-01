import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TrackEvents } from '~/analytics';
import { useTrackAnalyticsEvent } from '~/analytics/hooks';
import { createDetailsPageActions } from '~/components/DetailsPage/utils';
import { useViewVulnerabilitiesAction } from '~/components/PipelineRun/PipelineRunListView/useViewVulnerabilitiesAction';
import { useSnapshot } from '~/hooks/useSnapshots';
import { logger } from '~/monitoring/logger';
import { COMPONENT_ACTIVITY_V2_PATH, PIPELINE_RUNS_LIST_PATH } from '~/routes/paths';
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
import {
  getPipelineRunComponentName,
  getPipelineRunType,
  getPipelineRunVersion,
  pipelineRunStatus,
} from '../../../utils/pipeline-utils';
import { isCancellableStatus } from '../../../utils/plr-status-config';
import { useAccessReviewForModel } from '../../../utils/rbac';
import type { Action as DetailsPageAction } from '../../DetailsPage/types';

export const BUILD_REQUEST_LABEL = 'test.appstudio.openshift.io/run';
const PIPELINE_RUN_CANCELLING_MESSAGE = 'Cannot rerun while the pipeline run is being cancelled';
const NO_RERUN_ACCESS = "You don't have access to rerun";
const UNSUPPORTED_BUILD_RERUN = 'Rerun of a specific build pipeline is not supported.';
const COMPONENT_MODEL_PAGE = /\/ns\/[^/]+\/(?:components|groups)\//;

const isComponentModelPage = (pathname?: string): boolean =>
  Boolean(pathname && COMPONENT_MODEL_PAGE.test(pathname));

const isPullRequestEvent = (eventType?: string): boolean =>
  eventType === PipelineRunEventType.PULL ||
  eventType === PipelineRunEventType.MERGE_REQUEST.toLowerCase(); //gitlab

const isRevisedComponent = (component?: ComponentKind | null): boolean =>
  Boolean(component?.spec?.source?.versions?.length);

const componentVersionName = (pipelineRun: PipelineRunKind): string | undefined =>
  getPipelineRunVersion(pipelineRun);

const loadComponent = async (namespace: string, name: string): Promise<ComponentKind | null> => {
  for (const model of [ComponentModelV2, ComponentModel]) {
    try {
      return await k8sQueryGetResource<ComponentKind>({
        model,
        queryOptions: { ns: namespace, name },
      });
    } catch {
      // Revised components are konflux-ci.dev; older components stay on appstudio.redhat.com.
    }
  }
  return null;
};

const useRerunPatchAccess = (): { canPatchComponent: boolean; canPatchSnapshot: boolean } => {
  const [canPatchComponentV1] = useAccessReviewForModel(ComponentModel, 'patch');
  const [canPatchComponentV2] = useAccessReviewForModel(ComponentModelV2, 'patch');
  const [canPatchSnapshot] = useAccessReviewForModel(SnapshotModel, 'patch');
  return {
    canPatchComponent: canPatchComponentV1 || canPatchComponentV2,
    canPatchSnapshot,
  };
};

const hasComponentVersion = (component: ComponentKind, version?: string): boolean =>
  Boolean(version && component.spec.source?.versions?.some((item) => item.name === version));

const shouldStayAfterRerun = (
  pathname: string | undefined,
  stayForIntegrationTests: boolean,
  isIntegrationTestsPage: boolean,
  isSnapshotsPage: boolean,
): boolean =>
  isSnapshotsPage ||
  (stayForIntegrationTests && isIntegrationTestsPage) ||
  isComponentModelPage(pathname);

const getRerunDestination = (
  pipelineRun: PipelineRunKind,
  namespace: string,
  applicationName: string | undefined,
  redirectPath?: string,
): string | undefined => {
  if (redirectPath) return redirectPath;
  const componentName = getPipelineRunComponentName(pipelineRun);
  if (componentName && !applicationName) {
    return COMPONENT_ACTIVITY_V2_PATH.extend('pipelineruns').createPath({
      workspaceName: namespace,
      componentName,
    });
  }
  if (!applicationName) return undefined;
  return PIPELINE_RUNS_LIST_PATH.createPath({ workspaceName: namespace, applicationName });
};

const navigateAfterRerun = (
  navigate: (path: string) => void,
  pathname: string | undefined,
  options: {
    stayForIntegrationTests: boolean;
    isIntegrationTestsPage: boolean;
    isSnapshotsPage: boolean;
    pipelineRun: PipelineRunKind;
    namespace: string;
    applicationName?: string;
    redirectPath?: string;
  },
) => {
  if (
    shouldStayAfterRerun(
      pathname,
      options.stayForIntegrationTests,
      options.isIntegrationTestsPage,
      options.isSnapshotsPage,
    )
  ) {
    return;
  }
  const destination = getRerunDestination(
    options.pipelineRun,
    options.namespace,
    options.applicationName,
    options.redirectPath,
  );
  if (destination) navigate(destination);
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
  const { canPatchComponent, canPatchSnapshot } = useRerunPatchAccess();
  const trackEvent = useTrackAnalyticsEvent();
  const componentName = getPipelineRunComponentName(pipelineRun);
  const [componentV2, componentV2Loaded, componentV2Error] = useComponentV2(
    namespace,
    componentName,
  );
  const [componentV1, componentV1Loaded, componentV1Error] = useComponent(namespace, componentName);
  const componentV2Found = Boolean(componentV2Loaded && !componentV2Error && componentV2);
  const component = componentV2Found ? componentV2 : componentV1;
  const componentLoaded = componentV2Found || (componentV2Loaded && componentV1Loaded);
  const componentError = componentV2Found
    ? undefined
    : componentV2Loaded
      ? componentV1Error
      : undefined;

  const snapShotLabel = pipelineRun?.metadata?.labels?.[PipelineRunLabel.SNAPSHOT];
  const status = pipelineRunStatus(pipelineRun);

  const [snapshot, , snapshotError] = useSnapshot(namespace, snapShotLabel);

  const isPushBuildType = [PipelineRunEventType.PUSH, PipelineRunEventType.INCOMING].includes(
    pipelineRun?.metadata?.labels?.[
      PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL
    ]?.toLowerCase() as PipelineRunEventType,
  );
  const runType = getPipelineRunType(pipelineRun);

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
        if (!isPushBuildType || !componentLoaded || componentError) {
          return {
            ...defaultEmptyAction,
            disabledTooltip: isPR
              ? 'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request'
              : UNSUPPORTED_BUILD_RERUN,
          };
        }

        const version = componentVersionName(pipelineRun);
        if (isRevisedComponent(component) && !hasComponentVersion(component, version)) {
          return { ...defaultEmptyAction, disabledTooltip: UNSUPPORTED_BUILD_RERUN };
        }

        return {
          ...defaultEmptyAction,
          cta: () => {
            const request =
              isRevisedComponent(component) && version
                ? triggerVersionPushBuild(component, version)
                : startNewBuild(component);
            return request.then(() =>
              navigateAfterRerun(navigate, pathname, {
                stayForIntegrationTests: false,
                isIntegrationTestsPage,
                isSnapshotsPage,
                pipelineRun,
                namespace,
                applicationName: isRevisedComponent(component)
                  ? undefined
                  : component.spec.application,
                redirectPath,
              }),
            );
          },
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
            return rerunTestPipeline(snapshot, scenario).then(() =>
              navigateAfterRerun(navigate, pathname, {
                stayForIntegrationTests: true,
                isIntegrationTestsPage,
                isSnapshotsPage,
                pipelineRun,
                namespace,
                applicationName: snapshot.spec.application,
                redirectPath,
              }),
            );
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
    pipelineRun,
    canPatchComponent,
    canPatchSnapshot,
    runType,
    isPushBuildType,
    componentLoaded,
    componentError,
    component,
    navigate,
    namespace,
    snapshot,
    scenario,
    snapshotError,
    isIntegrationTestsPage,
    isSnapshotsPage,
    pathname,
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
  const { canPatchComponent, canPatchSnapshot } = useRerunPatchAccess();
  const trackEvent = useTrackAnalyticsEvent();

  const labels = pipelineRun?.metadata?.labels ?? {};
  const runType = getPipelineRunType(pipelineRun);
  const scenario = labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO];
  const componentName = getPipelineRunComponentName(pipelineRun);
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
        component = await loadComponent(namespace, componentName);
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
                  : UNSUPPORTED_BUILD_RERUN,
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
          const componentResource = rerunCtx.component;
          const version = componentVersionName(pipelineRun);
          if (
            isRevisedComponent(componentResource) &&
            !hasComponentVersion(componentResource, version)
          ) {
            return [
              {
                id: 'rerun',
                label: 'Rerun',
                cta: () => Promise.resolve(),
                disabled: true,
                disabledTooltip: UNSUPPORTED_BUILD_RERUN,
              },
            ];
          }
          return [
            {
              id: 'rerun',
              label: 'Rerun',
              cta: () => {
                const request =
                  isRevisedComponent(componentResource) && version
                    ? triggerVersionPushBuild(componentResource, version)
                    : startNewBuild(componentResource);
                return request.then(() =>
                  navigateAfterRerun(navigate, pathname, {
                    stayForIntegrationTests: false,
                    isIntegrationTestsPage,
                    isSnapshotsPage,
                    pipelineRun,
                    namespace,
                    applicationName: isRevisedComponent(componentResource)
                      ? undefined
                      : applicationName,
                  }),
                );
              },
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
                return rerunTestPipeline(rerunCtx.snapshot, scenario).then(() =>
                  navigateAfterRerun(navigate, pathname, {
                    stayForIntegrationTests: true,
                    isIntegrationTestsPage,
                    isSnapshotsPage,
                    pipelineRun,
                    namespace,
                    applicationName: rerunCtx.snapshot?.spec.application,
                  }),
                );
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
