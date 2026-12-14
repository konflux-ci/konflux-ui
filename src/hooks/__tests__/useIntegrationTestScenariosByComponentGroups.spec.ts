import { renderHook } from '@testing-library/react';
import { useK8sWatchResource } from '~/k8s';
import { IntegrationTestScenarioKind } from '~/types/coreBuildService';
import { useIntegrationTestScenariosByComponentGroups } from '../useIntegrationTestScenariosByComponentGroups';

jest.mock('~/k8s', () => ({
  useK8sWatchResource: jest.fn(),
}));

const useK8sWatchResourceMock = useK8sWatchResource as jest.Mock;

const scenario = (name: string, group: string): IntegrationTestScenarioKind =>
  ({
    apiVersion: 'appstudio.redhat.com/v1beta1',
    kind: 'IntegrationTestScenario',
    metadata: { name, namespace: 'test-ns' },
    spec: { componentGroup: group },
  }) as unknown as IntegrationTestScenarioKind;

describe('useIntegrationTestScenariosByComponentGroups', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('unions scenarios across all given groups', () => {
    useK8sWatchResourceMock.mockReturnValue({
      data: [scenario('s1', 'g1'), scenario('s2', 'g2'), scenario('s3', 'g3')],
      isLoading: false,
      error: null,
    });

    const { result } = renderHook(() =>
      useIntegrationTestScenariosByComponentGroups('test-ns', ['g1', 'g2']),
    );

    expect(result.current).toEqual([[scenario('s1', 'g1'), scenario('s2', 'g2')], true, null]);
  });

  it('returns an empty list for an empty group set', () => {
    useK8sWatchResourceMock.mockReturnValue({
      data: [scenario('s1', 'g1')],
      isLoading: false,
      error: null,
    });

    const { result } = renderHook(() =>
      useIntegrationTestScenariosByComponentGroups('test-ns', []),
    );

    expect(result.current).toEqual([[], true, null]);
  });

  it('reports loading while the group set is unresolved', () => {
    useK8sWatchResourceMock.mockReturnValue({
      data: [scenario('s1', 'g1')],
      isLoading: false,
      error: null,
    });

    const { result } = renderHook(() =>
      useIntegrationTestScenariosByComponentGroups('test-ns', undefined),
    );

    expect(result.current[1]).toBe(false);
  });

  it('surfaces query errors', () => {
    useK8sWatchResourceMock.mockReturnValue({
      data: [],
      isLoading: false,
      error: new Error('boom'),
    });

    const { result } = renderHook(() =>
      useIntegrationTestScenariosByComponentGroups('test-ns', ['g1']),
    );

    expect(result.current[2]).toEqual(new Error('boom'));
  });

  it('reports loaded once the initial fetch failed — no infinite loading', () => {
    // a completed-but-failed request must not read as still-loading; that is
    // the exact class that kept the visualization spinner running forever
    useK8sWatchResourceMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('boom'),
    });

    const { result } = renderHook(() =>
      useIntegrationTestScenariosByComponentGroups('test-ns', ['g1']),
    );

    expect(result.current[1]).toBe(true);
  });

  it('stays unloaded while groups are unresolved even after a failed fetch', () => {
    useK8sWatchResourceMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('boom'),
    });

    const { result } = renderHook(() =>
      useIntegrationTestScenariosByComponentGroups('test-ns', undefined),
    );

    expect(result.current[1]).toBe(false);
  });
});
