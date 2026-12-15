import { QueryClient } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { useWorkspaceConformaViolations } from '~/components/Issues/useWorkspaceConformaViolations';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { useIsOnFeatureFlag } from '~/feature-flags/hooks';
import { useComponents, useAllComponents } from '~/hooks/useComponents';
import { useTaskRunsV2 } from '~/hooks/useTaskRunsV2';
import { useNamespace } from '~/shared/providers/Namespace';
import type { ComponentKind, TaskRunKind } from '~/types';
import type { ConformaResult } from '~/types/conforma';
import {
  createK8sWatchResourceMock,
  createTestQueryClient,
  renderHookWithQueryClient,
} from '~/unit-test-utils';
import { useApplicationConformaResults } from '../useApplicationConformaResults';
import { useComponentsConformaResults } from '../useComponentsConformaResults';

jest.mock('~/hooks/useTaskRunsV2', () => ({ useTaskRunsV2: jest.fn() }));
jest.mock('~/hooks/useComponents', () => ({
  useComponents: jest.fn(),
  useAllComponents: jest.fn(),
}));
jest.mock('~/feature-flags/hooks', () => ({ useIsOnFeatureFlag: jest.fn() }));
jest.mock('~/shared/providers/Namespace', () => ({ useNamespace: jest.fn() }));
jest.mock('~/monitoring/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('~/kubearchive/conditional-checks', () => ({
  useIsKubeArchiveEnabled: () => ({ isKubearchiveEnabled: true }),
}));

const mockWatch = createK8sWatchResourceMock();
const actualUseTaskRunsV2 =
  jest.requireActual<typeof import('~/hooks/useTaskRunsV2')>('~/hooks/useTaskRunsV2').useTaskRunsV2;

const components: ComponentKind[] = Array.from({ length: 61 }, (_, i) => ({
  apiVersion: 'appstudio.redhat.com/v1alpha1',
  kind: 'Component',
  metadata: { name: `component-${i}`, namespace: 'large-ns' },
  spec: { application: 'acs', componentName: `component-${i}` },
}));

const taskRun = (name: string, namespace = 'large-ns'): TaskRunKind => ({
  apiVersion: 'tekton.dev/v1',
  kind: 'TaskRun',
  metadata: {
    name: `verify-${name}`,
    namespace,
    uid: `${namespace}-${name}`,
    creationTimestamp: '2026-12-01T00:00:00Z',
    labels: { [PipelineRunLabel.COMPONENT]: name },
    ownerReferences: [
      { apiVersion: 'tekton.dev/v1', kind: 'PipelineRun', uid: 'pipeline-uid', name: 'pipeline' },
    ],
  },
  spec: {},
  status: { podName: name },
});

const report: ConformaResult = {
  components: [
    {
      name: 'image-name',
      containerImage: 'quay.io/test/image@sha256:abc',
      success: true,
      warnings: [
        {
          msg: 'Policy exception expires soon',
          metadata: {
            code: 'policy.effective_on',
            title: 'Upcoming policy change',
            description: 'A policy will be enforced',
            collections: [],
            // eslint-disable-next-line camelcase
            effective_on: '2027-01-01',
          },
        },
      ],
    },
  ],
};

const watchMeta = { dataUpdatedAt: 1, isFetching: false, refetch: jest.fn() };
const batch = (runs: TaskRunKind[], loaded = true, error?: Error) =>
  [
    runs,
    loaded,
    error,
    undefined,
    { hasNextPage: false, isFetchingNextPage: false },
    watchMeta,
    error,
  ] as ReturnType<typeof useTaskRunsV2>;

describe('large namespace Conforma loading', () => {
  let client: QueryClient;
  let active: number;
  let peak: number;
  let requests: string[];
  let aborted: string[];
  let logBackend: 'KubeArchive' | 'Tekton Results';
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    client = createTestQueryClient();
    active = 0;
    peak = 0;
    requests = [];
    aborted = [];
    logBackend = 'KubeArchive';
    jest.mocked(useIsOnFeatureFlag).mockReturnValue(true);
    jest.mocked(useNamespace).mockReturnValue('large-ns');
    jest.mocked(useComponents).mockReturnValue([components, true, undefined]);
    jest.mocked(useAllComponents).mockReturnValue([components, true, undefined]);
    jest.mocked(useTaskRunsV2).mockReturnValue(batch([taskRun('component-0')]));
    mockWatch.mockReturnValue({
      data: [taskRun('component-0')],
      isLoading: false,
      error: undefined,
      dataUpdatedAt: 1,
      isFetching: false,
      refetch: jest.fn(),
    });

    global.fetch = jest.fn((input: string, init?: RequestInit) => {
      const url = new URL(input, 'http://localhost');
      const isTekton = url.pathname.includes('/tekton-results/');
      const isLog = url.pathname.endsWith('/log') || url.pathname.includes('/logs/');
      const name = isLog
        ? /component-\d+|unrelated/.exec(url.pathname)?.[0]
        : isTekton
          ? /component"\] == "([^"]+)"/.exec(url.searchParams.get('filter'))?.[1]
          : /appstudio.openshift.io\/component=([^,]+)/.exec(
              url.searchParams.get('labelSelector'),
            )?.[1];
      requests.push(
        `${isLog ? `log-${isTekton ? 'tekton' : 'kubearchive'}` : 'lookup'}:${name ?? 'batch'}`,
      );
      active++;
      peak = Math.max(peak, active);
      return new Promise<Response>((resolve, reject) => {
        let done = false;
        const finish = () => {
          if (done) return false;
          done = true;
          active--;
          return true;
        };
        init?.signal?.addEventListener(
          'abort',
          () => {
            if (finish()) {
              aborted.push(name);
              reject(init.signal.reason);
            }
          },
          { once: true },
        );
        // Exercise a stalled lookup and log. When Tekton times out, the KubeArchive
        // fallback fails quickly so the failed item settles without a second full timeout.
        if (name === 'component-1' || (isLog && name === 'component-2')) {
          if (isLog && logBackend === 'Tekton Results' && !isTekton) {
            setTimeout(() => {
              if (finish()) reject(new Error('KubeArchive unavailable'));
            }, 20);
          }
          return;
        }
        setTimeout(
          () => {
            if (!finish()) return;
            if (name === 'component-3') {
              reject(new Error('Service unavailable'));
              return;
            }
            const runs = [taskRun(name ?? 'component-0')];
            const body = isLog
              ? report
              : isTekton
                ? { records: runs.map((run) => ({ data: { value: btoa(JSON.stringify(run)) } })) }
                : { items: runs, metadata: {} };
            const text =
              isLog && isTekton
                ? `step-report-json :-\n${JSON.stringify(body)}`
                : JSON.stringify(body);
            resolve({ ok: true, text: () => Promise.resolve(text) } as Response);
          },
          name ? 20 : 200,
        );
      });
    }) as jest.Mock;
  });

  afterEach(async () => {
    client.clear();
    await jest.advanceTimersByTimeAsync(60_001);
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  const advance = async (ms: number) => {
    for (let remaining = ms; remaining > 0; remaining -= 1000) {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(Math.min(remaining, 1000));
      });
    }
  };

  it.each(['KubeArchive', 'Tekton Results'] as const)(
    'bounds %s fan-out, publishes early successes and settles with 61 components and partial failures',
    async (backend) => {
      logBackend = backend;
      jest.mocked(useIsOnFeatureFlag).mockReturnValue(backend === 'KubeArchive');
      jest
        .mocked(useTaskRunsV2)
        .mockReturnValue(batch([taskRun('component-0'), taskRun('component-2')]));
      const { result } = renderHookWithQueryClient(
        () => ({
          first: useComponentsConformaResults('large-ns', components),
          second: useComponentsConformaResults('large-ns', components),
        }),
        { client },
      );

      await advance(100);
      expect(peak).toBeLessThanOrEqual(6);
      expect(result.current.first.conformaByComponent.has('component-0')).toBe(true);
      expect(result.current.first.logsSettled && result.current.first.fillInSettled).toBe(false);
      expect(result.current.first.aggregatedLogError).toMatchObject({
        message: 'Service unavailable',
      });

      await advance(65_000);
      expect(result.current.first.fillInSettled).toBe(true);
      expect(result.current.first.logsSettled).toBe(true);
      expect(result.current.first.aggregatedLogError).toBeInstanceOf(Error);
      expect(result.current.first.conformaByComponent.size).toBe(58);
      expect(result.current.second.conformaByComponent.size).toBe(58);
      expect(new Set(requests).size).toBe(requests.length);
      expect(active).toBe(0);
      expect(aborted).toEqual(expect.arrayContaining(['component-1', 'component-2']));
      expect(peak).toBeLessThanOrEqual(6);
    },
  );

  it.each(['KubeArchive', 'Tekton Results'] as const)(
    'loads progressively through the complete %s batch, fill-in and log path',
    async (backend) => {
      logBackend = backend;
      jest.mocked(useIsOnFeatureFlag).mockReturnValue(backend === 'KubeArchive');
      jest.mocked(useTaskRunsV2).mockImplementation(actualUseTaskRunsV2);
      const { result } = renderHookWithQueryClient(() => useApplicationConformaResults('acs'), {
        client,
      });
      await advance(100);
      expect(result.current.loaded).toBe(true);
      expect(result.current.settling).toBe(true);
      expect(result.current.allResults).toHaveLength(1);
      await advance(65_000);
      expect(result.current.allResults).toHaveLength(58);
      expect(result.current.settling).toBe(false);
      expect(result.current.partialLogError).toBeInstanceOf(Error);
      expect(peak).toBeLessThanOrEqual(6);
      expect(requests.filter((request) => request === 'lookup:batch')).toHaveLength(1);
      expect(active).toBe(0);
    },
  );

  it('keeps the application view open and shows fallback results after the TaskRun batch times out', async () => {
    const batchError = new Error('Gateway Timeout');
    jest.mocked(useIsOnFeatureFlag).mockReturnValue(true);
    jest.mocked(useTaskRunsV2).mockReturnValue(batch([], true, batchError));

    const { result } = renderHookWithQueryClient(
      () => ({
        application: useApplicationConformaResults('acs'),
        workspace: useWorkspaceConformaViolations(),
      }),
      { client },
    );

    await advance(1);
    expect(result.current.application.loaded).toBe(true);
    expect(result.current.application.settling).toBe(true);
    expect(result.current.application.error).toBeUndefined();
    expect(result.current.application.partialLogError).toBe(batchError);
    expect(result.current.workspace.loaded).toBe(true);
    expect(result.current.workspace.settling).toBe(true);
    expect(result.current.workspace.error).toBeUndefined();
    expect(result.current.workspace.partialError).toBe(batchError);

    for (
      let attempt = 0;
      attempt < 20 && result.current.application.allResults.length === 0;
      attempt++
    ) {
      await advance(20);
    }
    expect(result.current.application.allResults.length).toBeGreaterThan(0);
    expect(result.current.application.error).toBeUndefined();
    expect(result.current.application.settling).toBe(true);
    expect(result.current.workspace.totalWarnings).toBeGreaterThan(0);
    expect(result.current.workspace.error).toBeUndefined();
    expect(result.current.workspace.settling).toBe(true);
    expect(peak).toBeLessThanOrEqual(6);
    expect(new Set(requests).size).toBe(requests.length);

    await advance(65_000);
    expect(result.current.application.settling).toBe(false);
    expect(result.current.application.allResults.length).toBeGreaterThan(0);
    expect(result.current.application.partialLogError).toBeInstanceOf(Error);
    expect(result.current.workspace.settling).toBe(false);
    expect(result.current.workspace.totalWarnings).toBeGreaterThan(0);
    expect(result.current.workspace.partialError).toBeInstanceOf(Error);
    expect(active).toBe(0);
  });

  it('shows available application and workspace results before archive discovery finishes, then preserves them on discovery failure', async () => {
    jest.mocked(useTaskRunsV2).mockReturnValue(batch([taskRun('component-0')], false));
    const { result, rerender } = renderHookWithQueryClient(
      () => ({
        application: useApplicationConformaResults('acs'),
        workspace: useWorkspaceConformaViolations(),
      }),
      { client },
    );
    await advance(100);
    expect(result.current.application.loaded).toBe(true);
    expect(result.current.application.settling).toBe(true);
    expect(result.current.application.allResults).toHaveLength(1);
    expect(result.current.workspace.totalWarnings).toBe(1);
    expect(result.current.workspace.settling).toBe(true);

    jest
      .mocked(useTaskRunsV2)
      .mockReturnValue(batch([taskRun('component-0')], true, new Error('Archive unavailable')));
    rerender();
    await advance(65_000);
    expect(result.current.application.error).toBeUndefined();
    expect(result.current.workspace.error).toBeUndefined();
    expect(result.current.application.partialLogError).toBeInstanceOf(Error);
    expect(result.current.workspace.partialError).toBeInstanceOf(Error);
    expect(result.current.workspace.totalWarnings).toBe(58);
    expect(result.current.application.allResults).toHaveLength(58);
    expect(result.current.application.settling).toBe(false);
  });

  it('cancels active and queued obsolete work on namespace navigation', async () => {
    const { result, rerender } = renderHookWithQueryClient(
      ({ namespace }) => useComponentsConformaResults(namespace, components),
      { client, initialProps: { namespace: 'large-ns' } },
    );
    await advance(1);
    jest.mocked(useTaskRunsV2).mockReturnValue(batch([taskRun('component-0', 'other-ns')]));
    rerender({ namespace: 'other-ns' });
    expect(result.current.conformaByComponent.size).toBe(0);
    await advance(100);
    expect(aborted.length).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(6);
    expect(result.current.conformaByComponent.has('component-0')).toBe(true);
  });

  it('does not fetch logs for components outside the requested application', async () => {
    jest
      .mocked(useTaskRunsV2)
      .mockReturnValue(batch([taskRun('component-0'), taskRun('unrelated')]));
    const { result } = renderHookWithQueryClient(
      () => useComponentsConformaResults('large-ns', components.slice(0, 1)),
      { client },
    );
    await advance(100);
    expect([...result.current.conformaByComponent.keys()]).toEqual(['component-0']);
    expect(requests).toEqual(['log-kubearchive:component-0']);
  });

  it('waits for components before starting the batch request', async () => {
    renderHookWithQueryClient(() => useComponentsConformaResults('large-ns', []), { client });
    await advance(100);
    expect(useTaskRunsV2).toHaveBeenCalledWith(null, expect.anything(), expect.anything());
    expect(requests).toHaveLength(0);
  });

  it.each(['KubeArchive', 'Tekton Results'] as const)(
    'starts the %s log request when required TaskRun metadata arrives',
    async (backend) => {
      logBackend = backend;
      jest.mocked(useIsOnFeatureFlag).mockReturnValue(backend === 'KubeArchive');
      const pending = taskRun('component-0');
      if (backend === 'KubeArchive') pending.status = {};
      else pending.metadata.ownerReferences = [];
      jest.mocked(useTaskRunsV2).mockReturnValue(batch([pending]));
      const { result, rerender } = renderHookWithQueryClient(
        () => useComponentsConformaResults('large-ns', components.slice(0, 1)),
        { client },
      );
      await advance(100);
      expect(result.current.aggregatedLogError).toBeUndefined();
      expect(requests).toHaveLength(0);

      jest.mocked(useTaskRunsV2).mockReturnValue(batch([taskRun('component-0')]));
      rerender();
      await advance(100);
      expect(result.current.conformaByComponent.size).toBe(1);
      expect(requests).toEqual([
        `log-${backend === 'KubeArchive' ? 'kubearchive' : 'tekton'}:component-0`,
      ]);
    },
  );

  it.each(['KubeArchive', 'Tekton Results'])(
    'recovers an early %s log 404 when the same TaskRun completes',
    async (backend) => {
      jest.mocked(useIsOnFeatureFlag).mockReturnValue(backend === 'KubeArchive');
      jest.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        headers: new Headers(),
      } as Response);
      const { result, rerender } = renderHookWithQueryClient(
        () => useComponentsConformaResults('large-ns', components.slice(0, 1)),
        { client },
      );
      await advance(100);
      expect(result.current.aggregatedLogError).toMatchObject({ code: 404 });
      expect(result.current.logsSettled).toBe(true);

      const completed = taskRun('component-0');
      completed.status.completionTime = '2026-12-01T00:01:00Z';
      jest.mocked(useTaskRunsV2).mockReturnValue(batch([completed]));
      rerender();
      await advance(100);
      expect(result.current.conformaByComponent.size).toBe(1);
      expect(result.current.aggregatedLogError).toBeUndefined();
      expect(global.fetch).toHaveBeenCalledTimes(2);
    },
  );

  it.each(['KubeArchive', 'Tekton Results'])(
    'preserves an already available %s report when its TaskRun completes',
    async (backend) => {
      jest.mocked(useIsOnFeatureFlag).mockReturnValue(backend === 'KubeArchive');
      const { result, rerender } = renderHookWithQueryClient(
        () => useComponentsConformaResults('large-ns', components.slice(0, 1)),
        { client },
      );
      await advance(100);
      expect(result.current.conformaByComponent.size).toBe(1);

      const completed = taskRun('component-0');
      completed.status.completionTime = '2026-12-01T00:01:00Z';
      jest.mocked(useTaskRunsV2).mockReturnValue(batch([completed]));
      rerender();
      expect(result.current.conformaByComponent.size).toBe(1);
      await advance(100);
      expect(global.fetch).toHaveBeenCalledTimes(1);
    },
  );

  it('retries failed logs on refresh while preserving successful reports', async () => {
    jest
      .mocked(useTaskRunsV2)
      .mockReturnValue(batch([taskRun('component-0'), taskRun('component-3')]));
    const { result } = renderHookWithQueryClient(
      () => useComponentsConformaResults('large-ns', [components[0], components[3]]),
      { client },
    );
    await advance(100);
    expect(result.current.conformaByComponent.size).toBe(1);
    expect(result.current.aggregatedLogError).toBeInstanceOf(Error);

    jest.mocked(global.fetch).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                ok: true,
                text: () => Promise.resolve(JSON.stringify(report)),
              } as Response),
            20,
          );
        }),
    );
    act(() => result.current.refresh.onRefresh());
    await advance(1);
    expect(result.current.logsSettled).toBe(false);
    expect(result.current.conformaByComponent.size).toBe(1);
    await advance(100);
    expect(result.current.conformaByComponent.size).toBe(2);
    expect(result.current.aggregatedLogError).toBeUndefined();
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps a shared request active when one consumer unmounts and reuses successful logs on navigation', async () => {
    const first = renderHookWithQueryClient(
      () => useComponentsConformaResults('large-ns', components.slice(0, 1)),
      { client },
    );
    const second = renderHookWithQueryClient(
      () => useComponentsConformaResults('large-ns', components.slice(0, 1)),
      { client },
    );
    await advance(1);
    first.unmount();
    await advance(100);
    expect(aborted).toHaveLength(0);
    expect(second.result.current.conformaByComponent.size).toBe(1);
    second.unmount();
    const application = renderHookWithQueryClient(
      () =>
        useComponentsConformaResults('large-ns', components.slice(0, 1), {
          applicationName: 'acs',
        }),
      { client },
    );
    await advance(100);
    expect(application.result.current.conformaByComponent.size).toBe(1);
    expect(requests).toEqual(['log-kubearchive:component-0']);
  });
});
