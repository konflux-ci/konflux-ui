import { renderHook } from '@testing-library/react';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { ComponentKind, ComponentSpecs, ComponentStatus, PipelineRunKind } from '~/types';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import { useApplicationPipelineGitHubApp } from '../useApplicationPipelineGitHubApp';
import { usePipelineRunsV2 } from '../usePipelineRunsV2';
import { useVersionOnboardingState } from '../useVersionOnboardingState';

jest.mock('../usePipelineRunsV2');
jest.mock('../useApplicationPipelineGitHubApp');

const usePipelineRunsV2Mock = usePipelineRunsV2 as jest.Mock;
const useApplicationPipelineGitHubAppMock = useApplicationPipelineGitHubApp as jest.Mock;

const baseComponent = (
  overrides: {
    spec?: Partial<ComponentSpecs>;
    status?: ComponentStatus;
  } = {},
): ComponentKind =>
  ({
    metadata: { name: 'my-component', namespace: 'my-ns' },
    spec: {
      componentName: 'my-component',
      application: 'my-app',
      source: { versions: [{ name: 'main', revision: 'main' }] },
      ...overrides.spec,
    },
    status: overrides.status ?? {},
  }) as ComponentKind;

const mockPipelineRun = (overrides: Partial<PipelineRunKind> = {}): PipelineRunKind =>
  ({
    metadata: {
      name: 'a-build',
      creationTimestamp: '2026-01-02T00:00:00Z',
      labels: {},
      annotations: {
        [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human',
        'build.konflux-ci.dev/version': 'main',
      },
      ...overrides.metadata,
    },
  }) as PipelineRunKind;

describe('useVersionOnboardingState', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useApplicationPipelineGitHubAppMock.mockReturnValue({ name: 'konflux-staging' });
    usePipelineRunsV2Mock.mockReturnValue([[], true, undefined, jest.fn(), {}]);
  });

  it('degrades to StatusUnavailable instead of crashing when component is not yet loaded', () => {
    const { result } = renderHook(() => useVersionOnboardingState(undefined, 'main'));
    expect(result.current).toEqual([
      { state: VersionOnboardingState.StatusUnavailable },
      true,
      undefined,
    ]);
  });

  it('degrades to StatusUnavailable and skips the query when there is no resolvable version', () => {
    const component = baseComponent();
    const { result } = renderHook(() => useVersionOnboardingState(component, undefined));
    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(null, expect.anything());
    expect(result.current).toEqual([
      { state: VersionOnboardingState.StatusUnavailable },
      true,
      undefined,
    ]);
  });

  it('does not query PipelineRuns when there is no onboarding status yet', () => {
    const component = baseComponent();
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(null, expect.anything());
    expect(result.current).toEqual([
      { state: VersionOnboardingState.PendingOnboarding },
      true,
      undefined,
    ]);
  });

  it('does not query PipelineRuns when succeeded with no PR url (no-PR path)', () => {
    const component = baseComponent({
      status: { versions: [{ name: 'main', 'onboarding-status': 'succeeded' }] },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(null, expect.anything());
    expect(result.current).toEqual([
      { state: VersionOnboardingState.ConfigurationNotVerified },
      true,
      undefined,
    ]);
  });

  it('reports not loaded while the merge-check query is still loading', () => {
    usePipelineRunsV2Mock.mockReturnValue([[], false, undefined, jest.fn(), {}]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith('my-ns', expect.anything());
    const [, loaded] = result.current;
    expect(loaded).toBe(false);
  });

  it('reports AwaitingPrMerge when no matching non-bot push build is found', () => {
    usePipelineRunsV2Mock.mockReturnValue([[], true, undefined, jest.fn(), {}]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(result.current).toEqual([
      {
        state: VersionOnboardingState.AwaitingPrMerge,
        prUrl: 'https://github.com/org/repo/pull/2',
      },
      true,
      undefined,
    ]);
  });

  it('reports the merge-check error as the 3rd tuple value without hiding the computed state', () => {
    const mergeCheckError = new Error('network request failed');
    usePipelineRunsV2Mock.mockReturnValue([[], true, mergeCheckError, jest.fn(), {}]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(result.current).toEqual([
      {
        state: VersionOnboardingState.AwaitingPrMerge,
        prUrl: 'https://github.com/org/repo/pull/2',
      },
      true,
      mergeCheckError,
    ]);
  });

  it('reports Onboarded when a non-bot push build matches the version by label', () => {
    usePipelineRunsV2Mock.mockReturnValue([[mockPipelineRun()], true, undefined, jest.fn(), {}]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
            'onboarding-time': '2026-01-01T00:00:00Z',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(result.current).toEqual([
      { state: VersionOnboardingState.Onboarded, prUrl: 'https://github.com/org/repo/pull/2' },
      true,
      undefined,
    ]);
  });

  it('reports Onboarded when the version is only carried as an annotation (not a label)', () => {
    usePipelineRunsV2Mock.mockReturnValue([
      [
        mockPipelineRun({
          metadata: {
            name: 'a-build',
            creationTimestamp: '2026-01-02T00:00:00Z',
            labels: {},
            annotations: {
              [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human',
              'build.konflux-ci.dev/version': 'main',
            },
          },
        }),
      ],
      true,
      undefined,
      jest.fn(),
      {},
    ]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(result.current[0].state).toBe(VersionOnboardingState.Onboarded);
  });

  it('ignores push builds triggered by the PaC bot itself', () => {
    usePipelineRunsV2Mock.mockReturnValue([
      [
        mockPipelineRun({
          metadata: {
            name: 'bot-build',
            creationTimestamp: '2026-01-02T00:00:00Z',
            labels: {},
            annotations: {
              [PipelineRunLabel.COMMIT_USER_LABEL]: 'konflux-staging[bot]',
              'build.konflux-ci.dev/version': 'main',
            },
          },
        }),
      ],
      true,
      undefined,
      jest.fn(),
      {},
    ]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(result.current[0].state).toBe(VersionOnboardingState.AwaitingPrMerge);
  });

  it('ignores push builds from other versions of the same component', () => {
    usePipelineRunsV2Mock.mockReturnValue([
      [
        mockPipelineRun({
          metadata: {
            name: 'other-version-build',
            creationTimestamp: '2026-01-02T00:00:00Z',
            labels: {},
            annotations: {
              [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human',
              'build.konflux-ci.dev/version': 'other-branch',
            },
          },
        }),
      ],
      true,
      undefined,
      jest.fn(),
      {},
    ]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(result.current[0].state).toBe(VersionOnboardingState.AwaitingPrMerge);
  });

  it('ignores push builds that happened before onboarding time', () => {
    usePipelineRunsV2Mock.mockReturnValue([
      [mockPipelineRun({ metadata: { creationTimestamp: '2020-01-01T00:00:00Z' } })],
      true,
      undefined,
      jest.fn(),
      {},
    ]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
            'onboarding-time': '2026-01-01T00:00:00Z',
          },
        ],
      },
    });
    const { result } = renderHook(() => useVersionOnboardingState(component, 'main'));

    expect(result.current[0].state).toBe(VersionOnboardingState.AwaitingPrMerge);
  });
});
