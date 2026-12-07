import { renderHook } from '@testing-library/react';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { ComponentKind, ComponentSpecs, ComponentStatus, PipelineRunKind } from '~/types';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import { useApplicationPipelineGitHubApp } from '../useApplicationPipelineGitHubApp';
import { useComponentVersionsOnboardingSummary } from '../useComponentVersionsOnboardingSummary';
import { usePipelineRunsV2 } from '../usePipelineRunsV2';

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

const mockPipelineRun = (versionName: string, creationTimestamp = '2026-01-02T00:00:00Z') =>
  ({
    metadata: {
      name: `${versionName}-build`,
      creationTimestamp,
      labels: {},
      annotations: {
        [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human',
        'build.konflux-ci.dev/version': versionName,
      },
    },
  }) as unknown as PipelineRunKind;

describe('useComponentVersionsOnboardingSummary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useApplicationPipelineGitHubAppMock.mockReturnValue({ name: 'konflux-staging' });
    usePipelineRunsV2Mock.mockReturnValue([[], true, undefined, jest.fn(), {}]);
  });

  it('returns 0/0 and skips the PipelineRuns query when there are no versions', () => {
    const component = baseComponent({ spec: { source: { versions: [] } } });
    const { result } = renderHook(() => useComponentVersionsOnboardingSummary(component));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(null, expect.anything());
    expect(result.current).toEqual([
      { total: 0, onboardedCount: 0, secondaryCounts: {} },
      true,
      undefined,
    ]);
  });

  it('skips the query when no version is in the ambiguous succeeded+PR-url state', () => {
    const component = baseComponent({
      status: { versions: [{ name: 'main', 'onboarding-status': 'failed' }] },
    });
    const { result } = renderHook(() => useComponentVersionsOnboardingSummary(component));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(null, expect.anything());
    expect(result.current).toEqual([
      { total: 1, onboardedCount: 0, secondaryCounts: { [VersionOnboardingState.SetupFailed]: 1 } },
      true,
      undefined,
    ]);
  });

  it('queries once for the whole component when at least one version needs a merge check', () => {
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/1',
          },
        ],
      },
    });
    renderHook(() => useComponentVersionsOnboardingSummary(component));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith('my-ns', expect.anything());
  });

  it('reports not loaded while the merge-check query is still loading', () => {
    usePipelineRunsV2Mock.mockReturnValue([[], false, undefined, jest.fn(), {}]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/1',
          },
        ],
      },
    });
    const { result } = renderHook(() => useComponentVersionsOnboardingSummary(component));
    const [, loaded] = result.current;
    expect(loaded).toBe(false);
  });

  it('reports the merge-check error as the 3rd tuple value without hiding the computed summary', () => {
    const mergeCheckError = new Error('network request failed');
    usePipelineRunsV2Mock.mockReturnValue([[], true, mergeCheckError, jest.fn(), {}]);
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/1',
          },
        ],
      },
    });
    const { result } = renderHook(() => useComponentVersionsOnboardingSummary(component));

    expect(result.current).toEqual([
      {
        total: 1,
        onboardedCount: 0,
        secondaryCounts: { [VersionOnboardingState.AwaitingPrMerge]: 1 },
      },
      true,
      mergeCheckError,
    ]);
  });

  it('aggregates across multiple versions using a single shared PipelineRuns query', () => {
    usePipelineRunsV2Mock.mockReturnValue([
      [mockPipelineRun('main')],
      true,
      undefined,
      jest.fn(),
      {},
    ]);
    const component = baseComponent({
      spec: {
        source: {
          versions: [
            { name: 'main', revision: 'main' },
            { name: 'release-9.0', revision: 'release-9.0' },
            { name: 'release-9.1', revision: 'release-9.1' },
          ],
        },
      },
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/1',
          },
          {
            name: 'release-9.0',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
          // release-9.1 has no status entry -> PendingOnboarding
        ],
      },
    });

    const { result } = renderHook(() => useComponentVersionsOnboardingSummary(component));

    // only one PipelineRuns query for the whole component, not one per version
    expect(usePipelineRunsV2Mock).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual([
      {
        total: 3,
        onboardedCount: 1,
        secondaryCounts: {
          [VersionOnboardingState.AwaitingPrMerge]: 1,
          [VersionOnboardingState.PendingOnboarding]: 1,
        },
      },
      true,
      undefined,
    ]);
  });
});
