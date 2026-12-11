import '@testing-library/jest-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { renderHook, act } from '@testing-library/react-hooks';
import { DataState, testPipelineRuns } from '~/__data__/pipelinerun-data';
import { TrackEvents } from '~/analytics';
import { downloadYaml } from '~/utils/common-utils';
import { PipelineRunEventType, PipelineRunLabel, runStatus } from '../../../../consts/pipelinerun';
import { useComponent } from '../../../../hooks/useComponents';
import { useComponentV2 } from '../../../../hooks/useComponentsV2';
import { useSnapshot } from '../../../../hooks/useSnapshots';
import { K8sQueryPatchResource, k8sQueryGetResource } from '../../../../k8s';
import { ComponentModel, ComponentModelV2, SnapshotModel } from '../../../../models';
import { PipelineRunKind } from '../../../../types';
import { startNewBuild, startNewBuildV2 } from '../../../../utils/component-utils';
import { useAccessReviewForModel } from '../../../../utils/rbac';
import { createK8sWatchResourceMock } from '../../../../utils/test-utils';
import { mockComponent } from '../../../Components/ComponentDetails/__data__/mockComponentDetails';
import {
  buildStopCancelActions,
  useDownloadYamlActionLazy,
  usePipelinererunAction,
  usePipelinerunActions,
  usePipelinerunActionsLazy,
  usePipelineRunDetailsPageActions,
  useRerunActionLazy,
  useStopCancelActionsLazy,
} from '../pipelinerun-actions';

jest.mock('../../../../utils/rbac', () => ({
  useAccessReviewForModel: jest.fn(() => [true, true]),
}));

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    useNavigate: jest.fn(),
    useLocation: jest.fn(() => ({ pathname: '/ns/test-ns' })),
  };
});

jest.mock('../../../../utils/component-utils', () => {
  return {
    isPACEnabled: () => true,
    startNewBuild: jest.fn(() => Promise.resolve()),
    startNewBuildV2: jest.fn(() => Promise.resolve()),
  };
});

jest.mock('../../../../hooks/useSnapshots', () => ({
  useSnapshot: jest.fn(),
}));

jest.mock('../../../../hooks/useComponents', () => ({
  useComponent: jest.fn(),
}));

jest.mock('../../../../hooks/useComponentsV2', () => ({
  // no konflux component unless a test provides one
  useComponentV2: jest.fn(() => [undefined, true, undefined]),
}));

jest.mock('~/analytics/hooks', () => ({
  useTrackAnalyticsEvent: jest.fn(),
}));

const useTrackAnalyticsEventMock = jest.requireMock('~/analytics/hooks')
  .useTrackAnalyticsEvent as jest.Mock;

const useAccessReviewForModelMock = useAccessReviewForModel as jest.Mock;
const useNavigateMock = useNavigate as jest.Mock;
const mockUseSnapshots = useSnapshot as jest.Mock;
const useComponentMock = useComponent as jest.Mock;
const useComponentV2Mock = useComponentV2 as jest.Mock;

// Routes patch-access checks per model. Non-patch verbs are denied so verb
// drift in the hooks (e.g. checking 'get' instead of 'patch') fails these
// tests loudly; other patch models (e.g. PipelineRunModel for Stop/Cancel)
// stay permissive.
const mockRerunPatchAccess = (access: {
  legacyComponent: boolean;
  konfluxComponent: boolean;
  snapshot: boolean;
}) => {
  useAccessReviewForModelMock.mockImplementation((model: { kind?: string }, verb?: string) => {
    if (verb !== 'patch') return [false, true];
    if (model === ComponentModel) return [access.legacyComponent, true];
    if (model === ComponentModelV2) return [access.konfluxComponent, true];
    if (model === SnapshotModel) return [access.snapshot, true];
    return [true, true];
  });
};
const mockUseLocation = useLocation as jest.Mock;
const k8sQueryGetResourceMock = k8sQueryGetResource as jest.Mock;
const k8sQueryPatchResourceMock = K8sQueryPatchResource as jest.Mock;

// helper function to create location object
const createMockLocation = (pathname: string | undefined | null) => ({
  pathname: pathname || '',
  search: '',
  hash: '',
  state: {},
  key: 'test',
});

let trackEventMock: jest.Mock;

jest.mock('../../../../k8s', () => ({
  ...jest.requireActual('../../../../k8s'),
  K8sQueryPatchResource: jest.fn(() => Promise.resolve()),
  k8sQueryGetResource: jest.fn(),
}));

jest.mock('../../../../shared/providers/Namespace', () => ({
  useNamespace: jest.fn(() => 'test-ns'),
}));

jest.mock('~/utils/common-utils', () => {
  const actual = jest.requireActual('~/utils/common-utils');
  const mockDownloadYaml = jest.fn();
  return {
    ...actual,
    downloadYaml: mockDownloadYaml,
    downloadYamlAction: (obj: { kind?: string }) => ({
      cta: () => mockDownloadYaml(obj),
      id: `download-${(obj.kind ?? 'resource').toLowerCase()}-yaml`,
      label: 'Download YAML',
    }),
  };
});

const downloadYamlMock = downloadYaml as jest.Mock;

describe('useDownloadYamlActionLazy', () => {
  const mockPipelineRun = {
    kind: 'PipelineRun',
    metadata: { name: 'test-plr', namespace: 'test-ns' },
    spec: {},
    status: {},
  } as unknown as PipelineRunKind;

  beforeEach(() => {
    downloadYamlMock.mockImplementation(() => {});
  });

  it('should return one action with Download YAML id and label after onOpen', () => {
    const { result } = renderHook(() => useDownloadYamlActionLazy(mockPipelineRun));

    act(() => {
      result.current[1](true);
    });

    const actions = result.current[0];
    expect(actions).toHaveLength(1);
    expect(actions[0]).toEqual(
      expect.objectContaining({
        id: 'download-pipelinerun-yaml',
        label: 'Download YAML',
      }),
    );
    expect(typeof actions[0].cta).toBe('function');
  });

  it('should call downloadYaml with pipelineRun when Download YAML cta is invoked', () => {
    const { result } = renderHook(() => useDownloadYamlActionLazy(mockPipelineRun));

    act(() => {
      result.current[1](true);
    });

    const actions = result.current[0];
    (actions[0].cta as () => void)();

    expect(downloadYamlMock).toHaveBeenCalledTimes(1);
    expect(downloadYamlMock).toHaveBeenCalledWith(mockPipelineRun);
  });
});

describe('usePipelinerunActions', () => {
  let navigateMock: jest.Mock;
  const mockWatchResource = createK8sWatchResourceMock();

  beforeEach(() => {
    navigateMock = jest.fn();
    trackEventMock = jest.fn();
    useTrackAnalyticsEventMock.mockReturnValue(trackEventMock);
    useNavigateMock.mockImplementation(() => navigateMock);
    mockUseSnapshots.mockReturnValue([{ metadata: { name: 'snp1' } }, true]);
    mockWatchResource.mockReturnValue([[], false]);
    useComponentMock.mockReturnValue([mockComponent, true]);
  });

  it('should contain enabled actions', () => {
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: false,
        disabledTooltip: null,
      }),
    );

    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: false,
        disabledTooltip: undefined,
      }),
    );

    expect(actions[2]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: false,
        disabledTooltip: undefined,
      }),
    );
  });

  // eslint-disable-next-line @typescript-eslint/require-await
  it('should contain enabled actions for Gitlab pipeline run event type', async () => {
    const { result } = renderHook(() =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: 'Push',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: false,
        disabledTooltip: null,
      }),
    );

    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: false,
        disabledTooltip: undefined,
      }),
    );

    expect(actions[2]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: false,
        disabledTooltip: undefined,
      }),
    );
  });

  it('should contain disabled actions for Stop and Cancel', () => {
    useAccessReviewForModelMock.mockReturnValueOnce([true, true]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        status: { conditions: [{ type: 'Succeeded', status: 'True' }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
        disabledTooltip: undefined,
      }),
    );
    expect(actions[2]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: true,
        disabledTooltip: undefined,
      }),
    );
  });

  it('should enable Cancel but disable Stop for Pending PipelineRuns', () => {
    const pendingPipelineRun = testPipelineRuns[DataState.PIPELINE_RUN_PENDING];
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
        spec: pendingPipelineRun.spec,
        status: pendingPipelineRun.status,
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
      }),
    );
    expect(actions[2]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: false,
      }),
    );
  });

  it('should enable Cancel but disable Stop for Queued PipelineRuns', () => {
    const queuedPipelineRun = testPipelineRuns[DataState.PIPELINE_RUN_QUEUED_PAC];
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
        spec: queuedPipelineRun.spec,
        status: queuedPipelineRun.status,
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
      }),
    );
    expect(actions[2]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: false,
      }),
    );
  });

  it('should contain enabled rerun actions when PAC enabled', () => {
    useAccessReviewForModelMock.mockReturnValueOnce([true, true]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: 'True' }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: false,
        disabledTooltip: null,
      }),
    );
  });

  // eslint-disable-next-line @typescript-eslint/require-await
  it('should contain enabled rerun actions when PAC enabled for Gitlab pipeline run event type', async () => {
    useAccessReviewForModelMock.mockReturnValueOnce([true, true]);
    const { result } = renderHook(() =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: 'Push',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: 'True' }] },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: false,
        disabledTooltip: null,
      }),
    );
  });

  it('should contain disabled rerun actions for pull request builds', () => {
    useAccessReviewForModelMock.mockReturnValueOnce([true, true]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PULL,
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: 'True' }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: true,
        disabledTooltip:
          'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request',
      }),
    );
  });

  it('should contain disabled rerun actions for cancelling pipeline', () => {
    const testPipelineRun = testPipelineRuns[DataState.PIPELINE_RUN_CANCELLING];
    useAccessReviewForModelMock.mockReturnValueOnce([true, true]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        spec: testPipelineRun.spec,
        status: testPipelineRun.status,
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: true,
        disabledTooltip: 'Cannot rerun while the pipeline run is being cancelled',
      }),
    );
  });

  it('should contain disabled actions due to access', () => {
    useAccessReviewForModelMock.mockReturnValue([false, true]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: { labels: { 'pipelines.appstudio.openshift.io/type': 'build' } },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: true,
        disabledTooltip: "You don't have access to rerun",
      }),
    );

    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
        disabledTooltip: "You don't have access to stop this pipeline",
      }),
    );

    expect(actions[2]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: true,
        disabledTooltip: "You don't have access to cancel this pipeline",
      }),
    );
  });

  it('should contain enabled Rerun action for test pipelinerun if scenario & snapsht', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: false,
      }),
    );
  });

  it('should contain disabled Rerun action if scenario not specified', () => {
    useAccessReviewForModelMock.mockReturnValue([false, false]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: true,
        disabledTooltip: "You don't have access to rerun",
      }),
    );
  });

  it('should contain disabled Rerun action if test pipelinerun and not allowed to patch snapshot', () => {
    useAccessReviewForModelMock.mockReturnValue([false, false]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: { labels: { 'pipelines.appstudio.openshift.io/type': 'test' } },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const actions = result.current;

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Rerun',
        disabled: true,
        disabledTooltip: "You don't have access to rerun",
      }),
    );
  });
});

describe('usePipelinerunActionsLazy', () => {
  beforeEach(() => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    useNavigateMock.mockReturnValue(jest.fn());
    useComponentMock.mockReturnValue([mockComponent, true]);
    mockUseSnapshots.mockReturnValue([{ metadata: { name: 'snp1' } }, true]);
  });

  it('composes View vulnerabilities between Cancel and Download YAML', () => {
    const { result } = renderHook(() =>
      usePipelinerunActionsLazy({
        metadata: {
          name: 'pipeline-run-1',
          namespace: 'test-ns',
          labels: {
            [PipelineRunLabel.APPLICATION]: 'test-app',
            [PipelineRunLabel.PIPELINE_TYPE]: 'build',
          },
        },
        status: {
          completionTime: '2026-10-04T10:00:00Z',
          conditions: [{ type: 'Succeeded', status: 'True' }],
          pipelineSpec: { tasks: [{ name: 'roxctl-scan' }] },
        },
      } as unknown as PipelineRunKind),
    );

    expect(result.current[0].map((action) => action.label)).toEqual([
      'Rerun',
      'Stop',
      'Cancel',
      'View vulnerabilities',
      'Download YAML',
    ]);
  });
});

describe('usePipelinererunAction', () => {
  let navigateMock: jest.Mock;

  it('disables rerun when the pipeline run has no labels', () => {
    useComponentMock.mockReturnValue([undefined, true, undefined]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        ...testPipelineRuns[DataState.SUCCEEDED],
        metadata: { name: 'unlabelled-run' },
      }),
    );
    expect(result.current.isDisabled).toBe(true);
  });

  it('returns to the supplied destination after rerunning a build without an application', async () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    useComponentMock.mockReturnValue([
      { ...mockComponent, spec: { ...mockComponent.spec, application: undefined } },
      true,
    ]);
    mockUseLocation.mockReturnValue(createMockLocation('/ns/test-ns/pipelineruns/build-1'));
    const run = {
      ...testPipelineRuns[DataState.SUCCEEDED],
      metadata: {
        name: 'build-1',
        labels: {
          [PipelineRunLabel.PIPELINE_TYPE]: 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
    };
    const { result } = renderHook(() =>
      usePipelinererunAction(run, '/ns/test-ns/components/api/activity/pipelineruns'),
    );
    await act(async () => result.current.cta());
    expect(navigateMock).toHaveBeenCalledWith('/ns/test-ns/components/api/activity/pipelineruns');
  });

  beforeEach(() => {
    navigateMock = jest.fn();
    trackEventMock = jest.fn();
    useTrackAnalyticsEventMock.mockReturnValue(trackEventMock);
    useNavigateMock.mockImplementation(() => navigateMock);
    mockUseSnapshots.mockReturnValue([[{ metadata: { name: 'snp1' } }], true, null]);
  });

  it('should contain disabled rerurn action & tooltip for build plr without access', () => {
    useAccessReviewForModelMock.mockReturnValue([false, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: { labels: { 'pipelines.appstudio.openshift.io/type': 'build' } },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: "You don't have access to rerun",
      }),
    );

    expect(action.cta).toBeDefined();
  });

  it('should contain enabled rerun action & tooltip for test plr', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: false,
        disabledTooltip: null,
      }),
    );

    expect(action.cta).toBeDefined();
  });

  it('should track integration_test_rerun_triggered event when test pipeline rerun cta is called', async () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    mockUseSnapshots.mockReturnValue([
      {
        metadata: { name: 'snp1', namespace: 'test-ns' },
        spec: { application: 'test-app' },
      },
      true,
      null,
    ]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );

    await act(async () => {
      await result.current.cta();
    });

    expect(trackEventMock).toHaveBeenCalledTimes(1);
    expect(trackEventMock).toHaveBeenCalledWith(
      TrackEvents.integration_test_rerun_triggered_event,
      {},
    );
  });

  it('should contain disabled rerun action when scenario missing', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: 'Missing snapshot or scenario',
      }),
    );

    expect(action.cta).toBeDefined();
  });

  it('should contain disabled rerun action when snapshot missing', () => {
    mockUseSnapshots.mockReturnValue([undefined, true, null]);
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: 'Missing snapshot or scenario',
      }),
    );

    expect(action.cta).toBeDefined();
  });

  it('should contain correct key', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        key: 'rerun',
      }),
    );
  });

  it('should contain correct label', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        label: 'Rerun',
      }),
    );
  });

  it('should contain disabled rerun action if run type is "tenant"', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'tenant',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: 'Cannot re-run pipeline run for the type tenant',
      }),
    );
  });

  it('should contain disabled rerun action if run type is "managed"', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'managed',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: 'Cannot re-run pipeline run for the type managed',
      }),
    );
  });

  it('should contain disabled rerun action if run type is "release"', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'release',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: 'Cannot re-run pipeline run for the type release',
      }),
    );
  });

  it('should contain disabled rerun action if run type is "final"', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'final',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );
    const action = result.current;

    expect(action).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: 'Cannot re-run pipeline run for the type final',
      }),
    );
  });

  describe('model-aware rerun', () => {
    const konfluxComponent = {
      ...mockComponent,
      apiVersion: 'konflux-ci.dev/v1alpha1',
      spec: { ...mockComponent.spec, source: { versions: [{ name: 'main', revision: 'abc' }] } },
    };
    const konfluxBuildRun = {
      metadata: {
        name: 'konflux-build-1',
        labels: {
          'pipelines.konflux-ci.dev/type': 'build',
          'build.konflux-ci.dev/component': 'my-component',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
        annotations: { 'build.konflux-ci.dev/version': 'main' },
      },
    } as unknown as PipelineRunKind;

    beforeEach(() => {
      jest.clearAllMocks();
      // re-establish defaults after the clear (implementations survive, but
      // per-test overrides from earlier cases may linger via mockReturnValue)
      useAccessReviewForModelMock.mockReturnValue([true, true]);
      useComponentMock.mockReturnValue([undefined, true, undefined]);
      useComponentV2Mock.mockReturnValue([undefined, true, undefined]);
      mockUseSnapshots.mockReturnValue([
        { metadata: { name: 'snp1', namespace: 'test-ns' } },
        true,
        null,
      ]);
      mockUseLocation.mockReturnValue(createMockLocation('/ns/test-ns'));
      useNavigateMock.mockImplementation(() => navigateMock);
    });

    it('requests the version-specific trigger-push-build for a konflux build', async () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() => usePipelinererunAction(konfluxBuildRun));

      expect(result.current.isDisabled).toBe(false);
      await act(async () => result.current.cta());
      expect(startNewBuildV2).toHaveBeenCalledWith(konfluxComponent, ['main']);
      expect(startNewBuild).not.toHaveBeenCalled();
    });

    it('does not navigate after a konflux build rerun without a redirect path', async () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() => usePipelinererunAction(konfluxBuildRun));

      await act(async () => result.current.cta());
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it('navigates to the provided redirect path after a konflux build rerun', async () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction(konfluxBuildRun, '/ns/test-ns/components/my-component/activity'),
      );

      await act(async () => result.current.cta());
      expect(navigateMock).toHaveBeenCalledWith('/ns/test-ns/components/my-component/activity');
    });

    it('disables the build rerun for a versionless konflux component', () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([
        { ...konfluxComponent, spec: { ...konfluxComponent.spec, source: { versions: [] } } },
        true,
        undefined,
      ]);
      const { result } = renderHook(() => usePipelinererunAction(konfluxBuildRun));

      expect(result.current).toEqual(
        expect.objectContaining({
          isDisabled: true,
          disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
        }),
      );
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('disables the build rerun when the run version no longer exists on the component', () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([
        {
          ...konfluxComponent,
          spec: {
            ...konfluxComponent.spec,
            source: { versions: [{ name: 'release', revision: 'x' }] },
          },
        },
        true,
        undefined,
      ]);
      const { result } = renderHook(() => usePipelinererunAction(konfluxBuildRun));

      expect(result.current).toEqual(
        expect.objectContaining({
          isDisabled: true,
          disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
        }),
      );
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('keeps pull request builds on /retest guidance', () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction({
          ...konfluxBuildRun,
          metadata: {
            ...konfluxBuildRun.metadata,
            labels: {
              ...konfluxBuildRun.metadata?.labels,
              [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PULL,
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current).toEqual(
        expect.objectContaining({
          isDisabled: true,
          disabledTooltip:
            'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request',
        }),
      );
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('keeps GitLab merge request builds on /retest guidance', () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction({
          ...konfluxBuildRun,
          metadata: {
            ...konfluxBuildRun.metadata,
            labels: {
              ...konfluxBuildRun.metadata?.labels,
              [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.MERGE_REQUEST,
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current).toEqual(
        expect.objectContaining({
          isDisabled: true,
          disabledTooltip:
            'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request',
        }),
      );
    });

    it('leaves unsupported konflux run types unavailable', () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.konflux-ci.dev/type': 'release',
              'build.konflux-ci.dev/component': 'my-component',
              [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current).toEqual(
        expect.objectContaining({
          isDisabled: true,
          disabledTooltip: 'Cannot re-run pipeline run for the type release',
        }),
      );
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('reruns a legacy build through the v1 component even when a same-named V2 exists', async () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentMock.mockReturnValue([mockComponent, true, undefined]);
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            name: 'legacy-build-1',
            labels: {
              [PipelineRunLabel.PIPELINE_TYPE]: 'build',
              [PipelineRunLabel.COMPONENT]: 'my-component',
              [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current.isDisabled).toBe(false);
      await act(async () => result.current.cta());
      expect(startNewBuild).toHaveBeenCalledWith(mockComponent);
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('enables the konflux build rerun with only component patch access', () => {
      mockRerunPatchAccess({ legacyComponent: false, konfluxComponent: true, snapshot: false });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() => usePipelinererunAction(konfluxBuildRun));

      expect(result.current).toEqual(
        expect.objectContaining({ isDisabled: false, disabledTooltip: null }),
      );
    });

    it('enables the konflux test rerun with only snapshot patch access', () => {
      mockRerunPatchAccess({ legacyComponent: false, konfluxComponent: false, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            name: 'konflux-test-1',
            labels: {
              'pipelines.konflux-ci.dev/type': 'test',
              'build.konflux-ci.dev/component': 'my-component',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current).toEqual(
        expect.objectContaining({ isDisabled: false, disabledTooltip: null }),
      );
    });

    it('reruns the konflux test scenario through its snapshot without navigating', async () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            name: 'konflux-test-1',
            labels: {
              'pipelines.konflux-ci.dev/type': 'test',
              'build.konflux-ci.dev/component': 'my-component',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current.isDisabled).toBe(false);
      await act(async () => result.current.cta());
      expect(trackEventMock).toHaveBeenCalledWith(
        TrackEvents.integration_test_rerun_triggered_event,
        {},
      );
      // the scenario is requested again through the run's Snapshot
      expect(k8sQueryPatchResourceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model: SnapshotModel,
          queryOptions: { name: 'snp1', ns: 'test-ns' },
          patches: [
            {
              op: 'add',
              path: '/metadata/labels/test.appstudio.openshift.io~1run',
              value: 'scn1',
            },
          ],
        }),
      );
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it('keeps the rerun for a partially-keyed run whose type is only in the legacy label', () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: true, snapshot: true });
      useComponentV2Mock.mockReturnValue([konfluxComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            name: 'partial-keyed-test',
            labels: {
              // konflux component binding but the type only in the legacy label
              'build.konflux-ci.dev/component': 'my-component',
              [PipelineRunLabel.PIPELINE_TYPE]: 'test',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current).toEqual(
        expect.objectContaining({ isDisabled: false, disabledTooltip: null }),
      );
    });

    it('enables the legacy build rerun with only v1 component patch access', () => {
      mockRerunPatchAccess({ legacyComponent: true, konfluxComponent: false, snapshot: false });
      useComponentMock.mockReturnValue([mockComponent, true, undefined]);
      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            name: 'legacy-build-1',
            labels: {
              [PipelineRunLabel.PIPELINE_TYPE]: 'build',
              [PipelineRunLabel.COMPONENT]: 'my-component',
              [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            },
          },
        } as unknown as PipelineRunKind),
      );

      expect(result.current).toEqual(
        expect.objectContaining({ isDisabled: false, disabledTooltip: null }),
      );
    });
  });

  describe('Integration Tests Page Navigation', () => {
    beforeEach(() => {
      navigateMock = jest.fn();
      useNavigateMock.mockImplementation(() => navigateMock);
      mockUseSnapshots.mockReturnValue([
        {
          metadata: { name: 'snp1', labels: { 'appstudio.redhat.com/component': 'test-comp' } },
          spec: { application: 'test-app' },
        },
        true,
        null,
      ]);
      useAccessReviewForModelMock.mockReturnValue([true, true]);
      useComponentMock.mockReturnValue([mockComponent, true]);
    });

    it('should skip navigation when rerunning test from integration tests page', async () => {
      // mock location to simulate being on integration tests page
      mockUseLocation.mockReturnValue(
        createMockLocation('/ns/test-ns/applications/app/integrationtests'),
      );

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'test',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      const action = result.current;
      expect(action.isDisabled).toBe(false);

      await action.cta();

      expect(mockUseLocation).toHaveBeenCalled();

      // verify navigation was not called
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it('should navigate normally when rerunning test from non-integration tests page', async () => {
      // mock location to simulate being on pipeline runs page
      mockUseLocation.mockReturnValue(
        createMockLocation('/ns/test-ns/applications/activity/pipelineruns'),
      );

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'test',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      const action = result.current;
      expect(action.isDisabled).toBe(false);

      await action.cta();

      expect(mockUseLocation).toHaveBeenCalled();

      // verify navigation was called with correct path
      expect(navigateMock).toHaveBeenCalledWith(
        expect.stringContaining('/applications/test-app/activity/pipelineruns'),
      );
    });

    it('should still navigate for build pipeline runs regardless of page', async () => {
      // mock location to be on integration tests page
      mockUseLocation.mockReturnValue(
        createMockLocation('/ns/test-ns/applications/app/integrationtests'),
      );

      useComponentMock.mockReturnValue([mockComponent, true]);

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'build',
              [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      const action = result.current;
      expect(action.isDisabled).toBe(false);

      expect(mockUseLocation).toHaveBeenCalled();

      await action.cta();

      // verify navigation was called (build pipelines should always navigate)
      expect(navigateMock).toHaveBeenCalledWith(
        expect.stringContaining('/applications/test-application/activity/pipelineruns'),
      );
    });

    it('should handle edge case where pathname is undefined', async () => {
      // mock location with undefined pathname
      mockUseLocation.mockReturnValue(createMockLocation(undefined));

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'test',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      const action = result.current;
      expect(action.isDisabled).toBe(false);

      await action.cta();

      expect(mockUseLocation).toHaveBeenCalled();

      // should navigate normally when pathname is undefined (not integration tests page)
      expect(navigateMock).toHaveBeenCalledWith(
        expect.stringContaining('/applications/test-app/activity/pipelineruns'),
      );
    });

    it('should explicitly cover useLocation destructuring with different scenarios', () => {
      // Test multiple pathname scenarios to ensure the `const { pathname } = useLocation();` line gets covered
      const testScenarios = [
        '/ns/test-ns/applications/app/integrationtests',
        '/ns/test-ns/applications/app/pipelineruns',
        undefined,
        null,
        '',
      ];

      for (const pathname of testScenarios) {
        mockUseLocation.mockClear();

        mockUseLocation.mockReturnValue(createMockLocation(pathname));

        const { result } = renderHook(() =>
          usePipelinererunAction({
            metadata: {
              labels: {
                'pipelines.appstudio.openshift.io/type': 'test',
                [PipelineRunLabel.SNAPSHOT]: 'snp1',
                [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
              },
            },
            status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
          } as unknown as PipelineRunKind),
        );

        // verify the hook executed and returned a valid result
        expect(mockUseLocation).toHaveBeenCalled();
        expect(result.current).toBeDefined();
        expect(result.current.key).toBe('rerun');
      }
    });
  });

  describe('Snapshots Page Navigation', () => {
    // extract pipeline run objects to reduce nesting
    const buildPipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    const testPipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'test',
          [PipelineRunLabel.SNAPSHOT]: 'snp1',
          [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    beforeEach(() => {
      navigateMock = jest.fn();
      useNavigateMock.mockImplementation(() => navigateMock);
      mockUseSnapshots.mockReturnValue([
        {
          metadata: { name: 'snp1', labels: { 'appstudio.redhat.com/component': 'test-comp' } },
          spec: { application: 'test-app' },
        },
        true,
        null,
      ]);
      useAccessReviewForModelMock.mockReturnValue([true, true]);
      useComponentMock.mockReturnValue([mockComponent, true]);
    });

    it('should skip navigation when rerunning BUILD pipeline from snapshots page', async () => {
      mockUseLocation.mockReturnValue(createMockLocation('/ns/test-ns/applications/app/snapshots'));

      const { result } = renderHook(() => usePipelinererunAction(buildPipelineRun));
      const action = result.current;

      expect(action.isDisabled).toBe(false);
      expect(mockUseLocation).toHaveBeenCalled();

      await action.cta();
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it('should skip navigation when rerunning TEST pipeline from snapshots page', async () => {
      mockUseLocation.mockReturnValue(createMockLocation('/ns/test-ns/applications/app/snapshots'));

      const { result } = renderHook(() => usePipelinererunAction(testPipelineRun));
      const action = result.current;

      expect(action.isDisabled).toBe(false);
      expect(mockUseLocation).toHaveBeenCalled();

      await action.cta();
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it('should navigate normally when rerunning BUILD pipeline from non-snapshots page', async () => {
      // mock location to simulate being on pipeline runs page
      mockUseLocation.mockReturnValue(
        createMockLocation('/ns/test-ns/applications/app/pipelineruns'),
      );

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'build',
              [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      const action = result.current;
      expect(action.isDisabled).toBe(false);

      expect(mockUseLocation).toHaveBeenCalled();

      await action.cta();

      // verify navigation was called with correct path
      expect(navigateMock).toHaveBeenCalledWith(
        expect.stringContaining('/applications/test-application/activity/pipelineruns'),
      );
    });

    it('should navigate normally when rerunning TEST pipeline from non-snapshots page', async () => {
      // mock location to simulate being on pipeline runs page
      mockUseLocation.mockReturnValue(
        createMockLocation('/ns/test-ns/applications/app/pipelineruns'),
      );

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'test',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      const action = result.current;
      expect(action.isDisabled).toBe(false);

      expect(mockUseLocation).toHaveBeenCalled();

      await action.cta();

      // verify navigation was called with correct path
      expect(navigateMock).toHaveBeenCalledWith(
        expect.stringContaining('/applications/test-app/activity/pipelineruns'),
      );
    });

    it('should skip navigation for standard snapshots page', async () => {
      navigateMock.mockClear();
      mockUseLocation.mockReturnValue(createMockLocation('/ns/test-ns/applications/app/snapshots'));

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'test',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      await result.current.cta();
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it('should navigate normally for pipeline runs page', async () => {
      navigateMock.mockClear();
      mockUseLocation.mockReturnValue(
        createMockLocation('/ns/test-ns/applications/app/pipelineruns'),
      );

      const { result } = renderHook(() =>
        usePipelinererunAction({
          metadata: {
            labels: {
              'pipelines.appstudio.openshift.io/type': 'test',
              [PipelineRunLabel.SNAPSHOT]: 'snp1',
              [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            },
          },
          status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
        } as unknown as PipelineRunKind),
      );

      await result.current.cta();
      expect(navigateMock).toHaveBeenCalled();
    });
  });
});

describe('useStopCancelActionsLazy', () => {
  beforeEach(() => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
  });

  it('should enable Cancel but disable Stop for Pending PipelineRuns', () => {
    const pendingPipelineRun = testPipelineRuns[DataState.PIPELINE_RUN_PENDING];
    const { result } = renderHook(() =>
      useStopCancelActionsLazy({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
        spec: pendingPipelineRun.spec,
        status: pendingPipelineRun.status,
      } as unknown as PipelineRunKind),
    );

    // Open the lazy menu to trigger action building
    act(() => {
      result.current[1](true);
    });

    const actions = result.current[0];
    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
      }),
    );
    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: false,
      }),
    );
  });

  it('should enable Cancel but disable Stop for Queued PipelineRuns', () => {
    const queuedPipelineRun = testPipelineRuns[DataState.PIPELINE_RUN_QUEUED_PAC];
    const { result } = renderHook(() =>
      useStopCancelActionsLazy({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
        spec: queuedPipelineRun.spec,
        status: queuedPipelineRun.status,
      } as unknown as PipelineRunKind),
    );

    // Open the lazy menu to trigger action building
    act(() => {
      result.current[1](true);
    });

    const actions = result.current[0];
    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
      }),
    );
    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: false,
      }),
    );
  });
});

describe('useRerunActionLazy', () => {
  const mockSnapshot = {
    metadata: { name: 'snp1', namespace: 'test-ns' },
    spec: { application: 'test-app' },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    trackEventMock = jest.fn();
    useTrackAnalyticsEventMock.mockReturnValue(trackEventMock);
    mockUseLocation.mockReturnValue(
      createMockLocation('/ns/test-ns/applications/app/pipelineruns'),
    );
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    k8sQueryGetResourceMock.mockReset();
  });

  describe('model-aware rerun', () => {
    const konfluxComponent = {
      ...mockComponent,
      apiVersion: 'konflux-ci.dev/v1alpha1',
      spec: { ...mockComponent.spec, source: { versions: [{ name: 'main', revision: 'abc' }] } },
    };
    const konfluxBuildRun = {
      metadata: {
        name: 'konflux-build-1',
        labels: {
          'pipelines.konflux-ci.dev/type': 'build',
          'build.konflux-ci.dev/component': 'my-component',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
        annotations: { 'build.konflux-ci.dev/version': 'main' },
      },
    } as unknown as PipelineRunKind;

    const openMenuAndGetActions = async (
      pipelineRun: PipelineRunKind,
    ): Promise<{ rerun: Record<string, unknown>; actions: unknown[] }> => {
      const result = renderHook(() => useRerunActionLazy(pipelineRun));
      await act(async () => {
        const [, onOpen] = result.result.current;
        onOpen?.(true);
        await Promise.resolve();
      });
      const [actions] = result.result.current;
      return { rerun: actions[0] as Record<string, unknown>, actions };
    };

    it('fetches the component with the v2 model and triggers the version build', async () => {
      k8sQueryGetResourceMock.mockResolvedValue(konfluxComponent);
      const { rerun, actions } = await openMenuAndGetActions(konfluxBuildRun);

      expect(k8sQueryGetResourceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model: expect.objectContaining({ apiGroup: 'konflux-ci.dev' }),
          queryOptions: { ns: 'test-ns', name: 'my-component' },
        }),
      );
      expect(rerun).toEqual(expect.objectContaining({ disabled: false, disabledTooltip: null }));
      await act(async () => {
        await (actions[0] as { cta: () => Promise<void> }).cta();
      });
      expect(startNewBuildV2).toHaveBeenCalledWith(konfluxComponent, ['main']);
      expect(startNewBuild).not.toHaveBeenCalled();
    });

    it('disables the konflux build rerun for a versionless component', async () => {
      k8sQueryGetResourceMock.mockResolvedValue({
        ...konfluxComponent,
        spec: { ...konfluxComponent.spec, source: { versions: [] } },
      });
      const { rerun } = await openMenuAndGetActions(konfluxBuildRun);

      expect(rerun).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
        }),
      );
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('disables the konflux build rerun when the run version is gone from the component', async () => {
      k8sQueryGetResourceMock.mockResolvedValue({
        ...konfluxComponent,
        spec: {
          ...konfluxComponent.spec,
          source: { versions: [{ name: 'release', revision: 'x' }] },
        },
      });
      const { rerun } = await openMenuAndGetActions(konfluxBuildRun);

      expect(rerun).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
        }),
      );
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('falls back to Component not available when the v2 fetch fails', async () => {
      k8sQueryGetResourceMock.mockRejectedValue(new Error('not found'));
      const { rerun } = await openMenuAndGetActions(konfluxBuildRun);

      expect(rerun).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Component not available',
        }),
      );
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('keeps GitLab merge requests on /retest guidance', async () => {
      k8sQueryGetResourceMock.mockResolvedValue(konfluxComponent);
      const { rerun } = await openMenuAndGetActions({
        ...konfluxBuildRun,
        metadata: {
          ...konfluxBuildRun.metadata,
          labels: {
            ...konfluxBuildRun.metadata?.labels,
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.MERGE_REQUEST,
          },
        },
      } as unknown as PipelineRunKind);

      expect(rerun).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip:
            'To rerun the build pipeline for the latest commit in this PR, comment `/retest` on the pull request',
        }),
      );
      expect(k8sQueryGetResourceMock).not.toHaveBeenCalled();
    });

    it('leaves unsupported konflux run types unavailable', async () => {
      const { rerun } = await openMenuAndGetActions({
        metadata: {
          labels: {
            'pipelines.konflux-ci.dev/type': 'release',
            'build.konflux-ci.dev/component': 'my-component',
          },
        },
      } as unknown as PipelineRunKind);

      expect(rerun).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Cannot re-run pipeline run for the type release',
        }),
      );
    });

    it('fetches the component with the v1 model for legacy runs', async () => {
      k8sQueryGetResourceMock.mockResolvedValue(mockComponent);
      const { rerun, actions } = await openMenuAndGetActions({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE]: 'build',
            [PipelineRunLabel.COMPONENT]: 'test-component',
            [PipelineRunLabel.APPLICATION]: 'test-app',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
      } as unknown as PipelineRunKind);

      expect(k8sQueryGetResourceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model: expect.not.objectContaining({ apiGroup: 'konflux-ci.dev' }),
          queryOptions: { ns: 'test-ns', name: 'test-component' },
        }),
      );
      expect(rerun).toEqual(expect.objectContaining({ disabled: false, disabledTooltip: null }));
      await act(async () => {
        await (actions[0] as { cta: () => Promise<void> }).cta();
      });
      expect(startNewBuild).toHaveBeenCalledWith(mockComponent);
      expect(startNewBuildV2).not.toHaveBeenCalled();
    });

    it('enables the konflux test rerun through the shared snapshot path', async () => {
      k8sQueryGetResourceMock.mockResolvedValue(mockSnapshot);
      const { rerun, actions } = await openMenuAndGetActions({
        metadata: {
          labels: {
            'pipelines.konflux-ci.dev/type': 'test',
            'build.konflux-ci.dev/component': 'my-component',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
      } as unknown as PipelineRunKind);

      expect(rerun).toEqual(expect.objectContaining({ disabled: false, disabledTooltip: null }));
      await act(async () => {
        await (actions[0] as { cta: () => Promise<void> }).cta();
      });
      expect(trackEventMock).toHaveBeenCalledWith(
        TrackEvents.integration_test_rerun_triggered_event,
        {},
      );
      // the scenario is requested again through the run's Snapshot
      expect(k8sQueryPatchResourceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model: SnapshotModel,
          queryOptions: { name: 'snp1', ns: 'test-ns' },
          patches: [
            {
              op: 'add',
              path: '/metadata/labels/test.appstudio.openshift.io~1run',
              value: 'scn1',
            },
          ],
        }),
      );
    });

    it('enables the konflux build rerun with only v2 component patch access', async () => {
      mockRerunPatchAccess({ legacyComponent: false, konfluxComponent: true, snapshot: false });
      k8sQueryGetResourceMock.mockResolvedValue(konfluxComponent);
      const { rerun } = await openMenuAndGetActions(konfluxBuildRun);

      expect(rerun).toEqual(expect.objectContaining({ disabled: false, disabledTooltip: null }));
    });

    it('enables the konflux test rerun with only snapshot patch access', async () => {
      mockRerunPatchAccess({ legacyComponent: false, konfluxComponent: false, snapshot: true });
      k8sQueryGetResourceMock.mockResolvedValue(mockSnapshot);
      const { rerun } = await openMenuAndGetActions({
        metadata: {
          labels: {
            'pipelines.konflux-ci.dev/type': 'test',
            'build.konflux-ci.dev/component': 'my-component',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
      } as unknown as PipelineRunKind);

      expect(rerun).toEqual(expect.objectContaining({ disabled: false, disabledTooltip: null }));
    });

    it('keeps the rerun for a partially-keyed run whose type is only in the legacy label', async () => {
      k8sQueryGetResourceMock.mockResolvedValue(mockSnapshot);
      const { rerun } = await openMenuAndGetActions({
        metadata: {
          labels: {
            'build.konflux-ci.dev/component': 'my-component',
            [PipelineRunLabel.PIPELINE_TYPE]: 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
      } as unknown as PipelineRunKind);

      expect(rerun).toEqual(expect.objectContaining({ disabled: false, disabledTooltip: null }));
    });

    it('re-reads the component before patching and acts on the fresh object', async () => {
      // useLazyActionMenu caches the first load for the row's lifetime; the
      // patch must not clobber spec.actions from that stale copy. The fresh
      // object carries an extra action entry so the assertion below fails
      // if the cta ever patches the stale object.
      const staleComponent = { ...konfluxComponent, metadata: { ...konfluxComponent.metadata } };
      const freshComponent = {
        ...konfluxComponent,
        spec: {
          ...konfluxComponent.spec,
          actions: { 'create-pipeline-configuration-pr': 'pr-123' },
        },
      };
      k8sQueryGetResourceMock
        .mockResolvedValueOnce(staleComponent) // loadContext on menu open
        .mockResolvedValueOnce(freshComponent); // cta re-read

      const { actions } = await openMenuAndGetActions(konfluxBuildRun);
      await act(async () => {
        await (actions[0] as { cta: () => Promise<void> }).cta();
      });

      expect(k8sQueryGetResourceMock).toHaveBeenCalledTimes(2);
      expect(startNewBuildV2).toHaveBeenCalledWith(freshComponent, ['main']);
      expect(startNewBuildV2).not.toHaveBeenCalledWith(staleComponent, ['main']);
    });

    it('skips the rerun when the version was removed after the menu was opened', async () => {
      const versionGoneComponent = {
        ...konfluxComponent,
        spec: {
          ...konfluxComponent.spec,
          source: { versions: [{ name: 'release', revision: 'x' }] },
        },
      };
      k8sQueryGetResourceMock
        .mockResolvedValueOnce(konfluxComponent) // loadContext: version still there
        .mockResolvedValueOnce(versionGoneComponent); // cta re-read: version gone

      const { actions } = await openMenuAndGetActions(konfluxBuildRun);
      await act(async () => {
        await (actions[0] as { cta: () => Promise<void> }).cta();
      });

      expect(startNewBuildV2).not.toHaveBeenCalled();
    });
  });

  describe('snapshot fetch error handling', () => {
    it('should catch snapshot fetch error and set snapshot to null', async () => {
      const pipelineRun = {
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            [PipelineRunLabel.APPLICATION]: 'test-app',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind;

      k8sQueryGetResourceMock.mockRejectedValueOnce(new Error('Snapshot not found'));

      const { result } = renderHook(() => useRerunActionLazy(pipelineRun));

      // open menu to trigger lazy loading (loadContext will be called)
      await act(async () => {
        const [, onOpen] = result.current;
        onOpen(true);
        await Promise.resolve();
      });

      // after error is caught in try-catch, snapshot should be null and action should be disabled
      const [actions] = result.current;
      expect(actions[0]).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Missing snapshot or scenario',
        }),
      );

      // verify snapshot fetch was attempted
      expect(k8sQueryGetResourceMock).toHaveBeenCalledWith({
        model: expect.any(Object),
        queryOptions: { ns: 'test-ns', name: 'snp1' },
      });
      expect(k8sQueryGetResourceMock).toHaveBeenCalledTimes(1);
    });

    it('should catch 404 error when snapshot is not found', async () => {
      const pipelineRun = {
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'missing-snapshot',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            [PipelineRunLabel.APPLICATION]: 'test-app',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind;

      const httpError = new Error('Not Found') as Error & { code?: number };
      httpError.code = 404;
      k8sQueryGetResourceMock.mockRejectedValueOnce(httpError);

      const { result } = renderHook(() => useRerunActionLazy(pipelineRun));

      await act(async () => {
        const [, onOpen] = result.current;
        onOpen(true);
        await Promise.resolve();
      });

      const [actions] = result.current;
      expect(actions[0]).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Missing snapshot or scenario',
        }),
      );
    });

    it('should work correctly when snapshot fetch succeeds (no error)', async () => {
      const pipelineRun = {
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
            [PipelineRunLabel.APPLICATION]: 'test-app',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind;

      k8sQueryGetResourceMock.mockResolvedValueOnce(mockSnapshot);

      const { result } = renderHook(() => useRerunActionLazy(pipelineRun));

      await act(async () => {
        const [, onOpen] = result.current;
        onOpen(true);
        await Promise.resolve();
      });

      // after successful fetch, snapshot should be set and action enabled
      const [actions] = result.current;
      expect(actions[0]).toEqual(
        expect.objectContaining({
          disabled: false,
          disabledTooltip: null,
        }),
      );

      // verify snapshot fetch was called successfully
      expect(k8sQueryGetResourceMock).toHaveBeenCalledWith({
        model: expect.any(Object),
        queryOptions: { ns: 'test-ns', name: 'snp1' },
      });
    });
  });

  it('should track integration_test_rerun_triggered event when test pipeline rerun cta is called via lazy hook', async () => {
    const pipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'test',
          [PipelineRunLabel.SNAPSHOT]: 'snp1',
          [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          [PipelineRunLabel.APPLICATION]: 'test-app',
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    k8sQueryGetResourceMock.mockResolvedValueOnce(mockSnapshot);

    const { result } = renderHook(() => useRerunActionLazy(pipelineRun));

    await act(async () => {
      const [, onOpen] = result.current;
      onOpen(true);
      await Promise.resolve();
    });

    const [actions] = result.current;
    await act(async () => {
      await (actions[0].cta as () => Promise<void>)();
    });

    expect(trackEventMock).toHaveBeenCalledTimes(1);
    expect(trackEventMock).toHaveBeenCalledWith(
      TrackEvents.integration_test_rerun_triggered_event,
      {},
    );
  });

  describe('component fetch error handling', () => {
    it('should catch component fetch error and set component to null', async () => {
      const pipelineRun = {
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMPONENT]: 'test-component',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            [PipelineRunLabel.APPLICATION]: 'test-app',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind;

      k8sQueryGetResourceMock.mockRejectedValueOnce(new Error('Component not found'));

      const { result } = renderHook(() => useRerunActionLazy(pipelineRun));

      // open menu to trigger lazy loading
      await act(async () => {
        const [, onOpen] = result.current;
        onOpen(true);
        await Promise.resolve();
      });

      // after error is caught in try-catch, component should be null and action should be disabled
      const [actions] = result.current;
      expect(actions[0]).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Component not available',
        }),
      );

      // verify component fetch was attempted
      expect(k8sQueryGetResourceMock).toHaveBeenCalledWith({
        model: expect.any(Object),
        queryOptions: { ns: 'test-ns', name: 'test-component' },
      });
      expect(k8sQueryGetResourceMock).toHaveBeenCalledTimes(1);
    });

    it('should catch 404 error when component is not found', async () => {
      const pipelineRun = {
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMPONENT]: 'missing-component',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            [PipelineRunLabel.APPLICATION]: 'test-app',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind;

      const httpError = new Error('Not Found') as Error & { code?: number };
      httpError.code = 404;
      k8sQueryGetResourceMock.mockRejectedValueOnce(httpError);

      const { result } = renderHook(() => useRerunActionLazy(pipelineRun));

      await act(async () => {
        const [, onOpen] = result.current;
        onOpen(true);
        await Promise.resolve();
      });

      // error should be caught, component set to null, action disabled
      const [actions] = result.current;
      expect(actions[0]).toEqual(
        expect.objectContaining({
          disabled: true,
          disabledTooltip: 'Component not available',
        }),
      );
    });

    it('should work correctly when component fetch succeeds (no error)', async () => {
      const pipelineRun = {
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMPONENT]: 'test-component',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            [PipelineRunLabel.APPLICATION]: 'test-app',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind;

      k8sQueryGetResourceMock.mockResolvedValueOnce(mockComponent);

      const { result } = renderHook(() => useRerunActionLazy(pipelineRun));

      await act(async () => {
        const [, onOpen] = result.current;
        onOpen(true);
        await Promise.resolve();
      });

      // after successful fetch, component should be set and action enabled
      const [actions] = result.current;
      expect(actions[0]).toEqual(
        expect.objectContaining({
          disabled: false,
          disabledTooltip: null,
        }),
      );

      // verify component fetch was called successfully
      expect(k8sQueryGetResourceMock).toHaveBeenCalledWith({
        model: expect.any(Object),
        queryOptions: { ns: 'test-ns', name: 'test-component' },
      });
    });
  });
});

describe('buildStopCancelActions', () => {
  it('should return enabled Stop and Cancel for a running pipelinerun with patch access', () => {
    const pipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    const actions = buildStopCancelActions(pipelineRun, true);

    expect(actions).toHaveLength(2);
    expect(actions[0]).toEqual(
      expect.objectContaining({
        id: 'pipelinerun-stop',
        label: 'Stop',
        disabled: false,
        disabledTooltip: undefined,
      }),
    );
    expect(actions[1]).toEqual(
      expect.objectContaining({
        id: 'pipelinerun-cancel',
        label: 'Cancel',
        disabled: false,
        disabledTooltip: undefined,
      }),
    );
  });

  it('should disable Stop and Cancel when user lacks patch permission', () => {
    const pipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    const actions = buildStopCancelActions(pipelineRun, false);

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
        disabledTooltip: "You don't have access to stop this pipeline",
      }),
    );
    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: true,
        disabledTooltip: "You don't have access to cancel this pipeline",
      }),
    );
  });

  it('should disable Stop for non-running pipeline but enable Cancel for cancellable status', () => {
    const pendingPipelineRun = testPipelineRuns[DataState.PIPELINE_RUN_PENDING];
    const pipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      spec: pendingPipelineRun.spec,
      status: pendingPipelineRun.status,
    } as unknown as PipelineRunKind;

    const actions = buildStopCancelActions(pipelineRun, true);

    expect(actions[0]).toEqual(
      expect.objectContaining({
        label: 'Stop',
        disabled: true,
      }),
    );
    expect(actions[1]).toEqual(
      expect.objectContaining({
        label: 'Cancel',
        disabled: false,
      }),
    );
  });
});

describe('usePipelineRunDetailsPageActions', () => {
  let navigateMock: jest.Mock;

  beforeEach(() => {
    navigateMock = jest.fn();
    useNavigateMock.mockImplementation(() => navigateMock);
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    useComponentMock.mockReturnValue([mockComponent, true]);
    mockUseSnapshots.mockReturnValue([{ metadata: { name: 'snp1' } }, true]);
    mockUseLocation.mockReturnValue({
      pathname: '/ns/test-ns',
      search: '',
      hash: '',
      state: {},
      key: 'test',
    });
  });

  it('should return DetailsPage-shaped actions with key, label, onClick', () => {
    const pipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    const { result } = renderHook(() => usePipelineRunDetailsPageActions(pipelineRun));

    const actions = result.current;
    // Should have at least: Rerun, Stop, Cancel, Download YAML
    expect(actions.length).toBeGreaterThanOrEqual(4);
    expect(actions[0]).toEqual(
      expect.objectContaining({
        key: 'rerun',
        label: 'Rerun',
      }),
    );
    expect(actions[1]).toEqual(
      expect.objectContaining({
        key: 'pipelinerun-stop',
        label: 'Stop',
      }),
    );
    expect(actions[2]).toEqual(
      expect.objectContaining({
        key: 'pipelinerun-cancel',
        label: 'Cancel',
      }),
    );
    // Download YAML is last
    const downloadAction = actions.find((a) => a.label === 'Download YAML');
    expect(downloadAction).toBeDefined();
    // All actions should have onClick
    for (const action of actions) {
      expect(typeof action.onClick).toBe('function');
    }
  });

  it('should disable stop/cancel when user lacks patch permission', () => {
    useAccessReviewForModelMock.mockReturnValue([false, true]);
    const pipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    const { result } = renderHook(() => usePipelineRunDetailsPageActions(pipelineRun));

    const actions = result.current;
    const stopAction = actions.find((a) => a.key === 'pipelinerun-stop');
    const cancelAction = actions.find((a) => a.key === 'pipelinerun-cancel');
    expect(stopAction?.isDisabled).toBe(true);
    expect(cancelAction?.isDisabled).toBe(true);
  });

  it('should map tooltip to tooltipProps for stop and cancel actions', () => {
    const pipelineRun = {
      metadata: {
        labels: {
          'pipelines.appstudio.openshift.io/type': 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
    } as unknown as PipelineRunKind;

    const { result } = renderHook(() => usePipelineRunDetailsPageActions(pipelineRun));

    const actions = result.current;
    const stopAction = actions.find((a) => a.key === 'pipelinerun-stop');
    const cancelAction = actions.find((a) => a.key === 'pipelinerun-cancel');
    expect(stopAction?.tooltipProps).toEqual({
      content: 'Let the running tasks complete, then execute "finally" tasks',
    });
    expect(cancelAction?.tooltipProps).toEqual({
      content: 'Cancel this pipeline run',
    });
  });
});
