import '@testing-library/jest-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { renderHook, act } from '@testing-library/react-hooks';
import { DataState, testPipelineRuns } from '~/__data__/pipelinerun-data';
import { TrackEvents } from '~/analytics';
import { downloadYaml } from '~/utils/common-utils';
import {
  PipelineRunEventType,
  PipelineRunLabel,
  PipelineRunType,
  runStatus,
} from '../../../../consts/pipelinerun';
import { useComponent } from '../../../../hooks/useComponents';
import { useComponentV2 } from '../../../../hooks/useComponentsV2';
import { useSnapshot } from '../../../../hooks/useSnapshots';
import { k8sQueryGetResource } from '../../../../k8s';
import { PipelineRunKind } from '../../../../types';
import { startNewBuild, triggerVersionPushBuild } from '../../../../utils/component-utils';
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
    triggerVersionPushBuild: jest.fn(() => Promise.resolve()),
  };
});

jest.mock('../../../../hooks/useComponentsV2', () => ({
  useComponentV2: jest.fn(() => [undefined, true, undefined]),
}));

jest.mock('../../../../hooks/useSnapshots', () => ({
  useSnapshot: jest.fn(),
}));

jest.mock('../../../../hooks/useComponents', () => ({
  useComponent: jest.fn(),
}));

jest.mock('~/analytics/hooks', () => ({
  useTrackAnalyticsEvent: jest.fn(),
}));

const useTrackAnalyticsEventMock = jest.requireMock('~/analytics/hooks')
  .useTrackAnalyticsEvent as jest.Mock;

const useAccessReviewForModelMock = useAccessReviewForModel as jest.Mock;

const mockRerunPatchAccess = (access: { component: boolean; snapshot: boolean }) => {
  useAccessReviewForModelMock.mockImplementation((model: { kind?: string }) => {
    if (model.kind === 'Component') return [access.component, true];
    if (model.kind === 'Snapshot') return [access.snapshot, true];
    return [true, true];
  });
};
const useNavigateMock = useNavigate as jest.Mock;
const mockUseSnapshots = useSnapshot as jest.Mock;
const useComponentMock = useComponent as jest.Mock;
const useComponentV2Mock = useComponentV2 as jest.Mock;
const mockUseLocation = useLocation as jest.Mock;
const k8sQueryGetResourceMock = k8sQueryGetResource as jest.Mock;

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

  it('shows the retest message for a GitLab merge request build', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinerunActions({
        metadata: {
          labels: {
            'pipelines.appstudio.openshift.io/type': 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.MERGE_REQUEST,
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: 'True' }] },
      } as unknown as PipelineRunKind),
    );

    expect(result.current[0]).toEqual(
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

  it('requests trigger-push-build for the version identified by the pipeline run', async () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const revisedComponent = {
      ...mockComponent,
      spec: {
        ...mockComponent.spec,
        source: { versions: [{ name: 'main', revision: 'abc' }] },
      },
    };
    useComponentMock.mockReturnValue([undefined, true, { code: 404 }]);
    useComponentV2Mock.mockReturnValue([revisedComponent, true, undefined]);
    const run = {
      metadata: {
        name: 'build-1',
        labels: {
          [PipelineRunLabel.PIPELINE_TYPE_KONFLUX]: PipelineRunType.BUILD,
          [PipelineRunLabel.BUILD_COMPONENT]: 'human-resources',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
        annotations: {
          [PipelineRunLabel.BUILD_VERSION_ANNOTATION]: 'main',
        },
      },
    } as unknown as PipelineRunKind;

    const { result } = renderHook(() => usePipelinererunAction(run, '/activity'));

    expect(result.current.isDisabled).toBe(false);
    await act(async () => result.current.cta());
    expect(triggerVersionPushBuild).toHaveBeenCalledWith(revisedComponent, 'main');
    expect(startNewBuild).not.toHaveBeenCalled();
  });

  it.each([
    ['with an empty versions list', { versions: [] }],
    ['without versions', {}],
  ])('disables build rerun for a versionless konflux component %s', (_label, source) => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const versionless = {
      ...mockComponent,
      apiVersion: 'konflux-ci.dev/v1alpha1',
      spec: { ...mockComponent.spec, source },
    };
    useComponentMock.mockReturnValue([mockComponent, true, undefined]);
    useComponentV2Mock.mockReturnValue([versionless, true, undefined]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE_KONFLUX]: PipelineRunType.BUILD,
            [PipelineRunLabel.BUILD_COMPONENT]: 'human-resources',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
          annotations: { [PipelineRunLabel.BUILD_VERSION_ANNOTATION]: 'main' },
        },
      } as unknown as PipelineRunKind),
    );

    expect(result.current).toEqual(
      expect.objectContaining({
        isDisabled: true,
        disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
      }),
    );
    expect(startNewBuild).not.toHaveBeenCalled();
    expect(triggerVersionPushBuild).not.toHaveBeenCalled();
  });

  it('keeps pull request build reruns on /retest guidance', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    useComponentV2Mock.mockReturnValue([
      {
        ...mockComponent,
        spec: {
          ...mockComponent.spec,
          source: { versions: [{ name: 'main', revision: 'abc' }] },
        },
      },
      true,
      undefined,
    ]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE_KONFLUX]: PipelineRunType.BUILD,
            [PipelineRunLabel.BUILD_COMPONENT]: 'human-resources',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PULL,
          },
          annotations: { [PipelineRunLabel.BUILD_VERSION_ANNOTATION]: 'main' },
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

  it('leaves unsupported run types unavailable', () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE_KONFLUX]: PipelineRunType.RELEASE,
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
      } as unknown as PipelineRunKind),
    );

    expect(result.current.isDisabled).toBe(true);
    expect(result.current.disabledTooltip).toBe('Cannot re-run pipeline run for the type release');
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
    useComponentV2Mock.mockReturnValue([undefined, true, undefined]);
    (startNewBuild as jest.Mock).mockClear();
    (triggerVersionPushBuild as jest.Mock).mockClear();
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

  it('reruns a legacy push build from the V1 component when a same-named V2 component exists', async () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    useComponentMock.mockReturnValue([mockComponent, true, undefined]);
    useComponentV2Mock.mockReturnValue([
      {
        ...mockComponent,
        apiVersion: 'konflux-ci.dev/v1alpha1',
        spec: {
          ...mockComponent.spec,
          source: { versions: [{ name: 'main', revision: 'abc' }] },
        },
      },
      true,
      undefined,
    ]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE]: PipelineRunType.BUILD,
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            [PipelineRunLabel.COMPONENT]: 'human-resources',
          },
        },
      } as unknown as PipelineRunKind),
    );

    expect(useComponentMock).toHaveBeenCalledWith('test-ns', 'human-resources');
    expect(useComponentV2Mock).toHaveBeenCalledWith('test-ns', '');
    expect(result.current.isDisabled).toBe(false);
    await act(async () => result.current.cta());
    expect(startNewBuild).toHaveBeenCalledWith(mockComponent);
    expect(triggerVersionPushBuild).not.toHaveBeenCalled();
  });

  it('enables a build rerun when the user can patch the component but not a snapshot', () => {
    mockRerunPatchAccess({ component: true, snapshot: false });
    useComponentMock.mockReturnValue([mockComponent, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE]: 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            [PipelineRunLabel.COMPONENT]: 'human-resources',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );

    expect(result.current).toEqual(
      expect.objectContaining({ isDisabled: false, disabledTooltip: null }),
    );
  });

  it('enables a test rerun when the user can patch the snapshot but not a component', () => {
    mockRerunPatchAccess({ component: false, snapshot: true });
    mockUseSnapshots.mockReturnValue([{ metadata: { name: 'snp1' } }, true]);
    const { result } = renderHook(() =>
      usePipelinererunAction({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE]: 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );

    expect(result.current).toEqual(
      expect.objectContaining({ isDisabled: false, disabledTooltip: null }),
    );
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

  it('enables a build rerun when the user can patch the component but not a snapshot', async () => {
    mockRerunPatchAccess({ component: true, snapshot: false });
    k8sQueryGetResourceMock.mockResolvedValue(mockComponent);
    const { result } = renderHook(() =>
      useRerunActionLazy({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE]: 'build',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
            [PipelineRunLabel.COMPONENT]: 'test-component',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );

    await act(async () => {
      result.current[1](true);
      await Promise.resolve();
    });

    expect(result.current[0][0]).toEqual(
      expect.objectContaining({ disabled: false, disabledTooltip: null }),
    );
  });

  it('enables a test rerun when the user can patch the snapshot but not a component', async () => {
    mockRerunPatchAccess({ component: false, snapshot: true });
    k8sQueryGetResourceMock.mockResolvedValue(mockSnapshot);
    const { result } = renderHook(() =>
      useRerunActionLazy({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE]: 'test',
            [PipelineRunLabel.SNAPSHOT]: 'snp1',
            [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 'scn1',
          },
        },
        status: { conditions: [{ type: 'Succeeded', status: runStatus.Running }] },
      } as unknown as PipelineRunKind),
    );

    await act(async () => {
      result.current[1](true);
      await Promise.resolve();
    });

    expect(result.current[0][0]).toEqual(
      expect.objectContaining({ disabled: false, disabledTooltip: null }),
    );
  });

  it('disables lazy build rerun for a versionless konflux component', async () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    k8sQueryGetResourceMock.mockResolvedValueOnce({
      ...mockComponent,
      apiVersion: 'konflux-ci.dev/v1alpha1',
      spec: { ...mockComponent.spec, source: { versions: [] } },
    });
    const { result } = renderHook(() =>
      useRerunActionLazy({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE_KONFLUX]: PipelineRunType.BUILD,
            [PipelineRunLabel.BUILD_COMPONENT]: 'human-resources',
            [PipelineRunLabel.COMPONENT]: 'human-resources',
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
          annotations: { [PipelineRunLabel.BUILD_VERSION_ANNOTATION]: 'main' },
        },
      } as unknown as PipelineRunKind),
    );

    await act(async () => {
      result.current[1](true);
      await Promise.resolve();
    });

    expect(k8sQueryGetResourceMock).toHaveBeenCalledTimes(1);
    expect(k8sQueryGetResourceMock).toHaveBeenCalledWith({
      model: expect.objectContaining({ apiGroup: 'konflux-ci.dev' }),
      queryOptions: { ns: 'test-ns', name: 'human-resources' },
    });
    expect(result.current[0][0]).toEqual(
      expect.objectContaining({
        disabled: true,
        disabledTooltip: 'Rerun of a specific build pipeline is not supported.',
      }),
    );
    await act(async () => {
      await (result.current[0][0].cta as () => Promise<void>)();
    });
    expect(startNewBuild).not.toHaveBeenCalled();
    expect(triggerVersionPushBuild).not.toHaveBeenCalled();
  });

  it('requests trigger-push-build for the pipeline run version and keeps other build types unavailable', async () => {
    useAccessReviewForModelMock.mockReturnValue([true, true]);
    const revisedComponent = {
      ...mockComponent,
      spec: {
        ...mockComponent.spec,
        actions: { 'trigger-push-build': 'previous' },
        source: { versions: [{ name: '1.0', revision: 'def' }] },
      },
    };
    k8sQueryGetResourceMock.mockResolvedValueOnce(revisedComponent);
    const run = {
      metadata: {
        labels: {
          [PipelineRunLabel.PIPELINE_TYPE_KONFLUX]: PipelineRunType.BUILD,
          [PipelineRunLabel.BUILD_COMPONENT]: 'human-resources',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          [PipelineRunLabel.APPLICATION]: 'test-app',
        },
        annotations: { [PipelineRunLabel.BUILD_VERSION_ANNOTATION]: '1.0' },
      },
    } as unknown as PipelineRunKind;

    const { result } = renderHook(() => useRerunActionLazy(run));
    await act(async () => {
      result.current[1](true);
      await Promise.resolve();
    });

    expect(k8sQueryGetResourceMock).toHaveBeenCalledWith({
      model: expect.objectContaining({ apiGroup: 'konflux-ci.dev' }),
      queryOptions: { ns: 'test-ns', name: 'human-resources' },
    });
    await act(async () => {
      await (result.current[0][0].cta as () => Promise<void>)();
    });
    expect(triggerVersionPushBuild).toHaveBeenCalledWith(revisedComponent, '1.0');
    expect(startNewBuild).not.toHaveBeenCalled();

    const unsupported = renderHook(() =>
      useRerunActionLazy({
        metadata: {
          labels: {
            [PipelineRunLabel.PIPELINE_TYPE]: PipelineRunType.TENANT,
            [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
          },
        },
      } as unknown as PipelineRunKind),
    );
    await act(async () => {
      unsupported.result.current[1](true);
      await Promise.resolve();
    });
    expect(unsupported.result.current[0][0]).toEqual(
      expect.objectContaining({
        disabled: true,
        disabledTooltip: 'Cannot re-run pipeline run for the type tenant',
      }),
    );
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

  it('includes View vulnerabilities before Download YAML for a completed scanned build', () => {
    const pipelineRun = {
      metadata: {
        name: 'pipeline-run-1',
        namespace: 'test-ns',
        labels: {
          [PipelineRunLabel.APPLICATION]: 'test-app',
          [PipelineRunLabel.PIPELINE_TYPE]: 'build',
          [PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL]: PipelineRunEventType.PUSH,
        },
      },
      status: {
        completionTime: '2026-10-04T10:00:00Z',
        conditions: [{ type: 'Succeeded', status: 'True' }],
        pipelineSpec: { tasks: [{ name: 'roxctl-scan' }] },
      },
    } as unknown as PipelineRunKind;

    const { result } = renderHook(() => usePipelineRunDetailsPageActions(pipelineRun));

    expect(result.current.map((action) => action.label)).toEqual([
      'Rerun',
      'Stop',
      'Cancel',
      'View vulnerabilities',
      'Download YAML',
    ]);
  });
});
