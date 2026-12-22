import { extractConformaResultsFromTaskRunLogs } from '~/components/Conforma/utils';
import { commonFetchJSON, getK8sResourceURL, k8sListResource } from '~/k8s';
import { KUBEARCHIVE_PATH_PREFIX } from '~/kubearchive/const';
import {
  convertToKubearchiveQueryParams,
  withKubearchivePathPrefix,
} from '~/kubearchive/fetch-utils';
import { PodModel } from '~/models/pod';
import type { TaskRunKind } from '~/types';
import {
  CONFORMA_RESULT_STATUS,
  type ComponentConformaResult,
  type ConformaResult,
} from '~/types/conforma';
import { getPipelineRunFromTaskRunOwnerRef } from '~/utils/common-utils';
import { getTaskRunLog, getTaskRuns } from '~/utils/tekton-results';
import {
  fetchConformaLogFromKubearchive,
  fetchConformaLogFromTektonResults,
  fetchLatestSecurityTaskRunForComponent,
  filterInvalidImageConformaRows,
  mapConformaResultData,
  resolveConformaResultFromTaskRun,
} from '../conforma-fetchers';
import { buildConformaSecurityTaskRunSelector } from '../conforma-taskrun-query';
import '@testing-library/jest-dom';

jest.mock('~/k8s', () => ({
  commonFetch: jest.fn().mockResolvedValue({}),
  commonFetchJSON: jest.fn(),
  getK8sResourceURL: jest.fn(() => '/fake-url'),
  k8sListResource: jest.fn(),
}));
jest.mock('~/utils/tekton-results', () => ({ getTaskRunLog: jest.fn(), getTaskRuns: jest.fn() }));
jest.mock('~/kubearchive/fetch-utils', () => ({
  convertToKubearchiveQueryParams: jest.fn(),
  withKubearchivePathPrefix: jest.fn((opts: unknown) => opts),
}));
jest.mock('~/components/Conforma/utils', () => ({
  extractConformaResultsFromTaskRunLogs: jest.fn(),
}));
jest.mock('~/utils/common-utils', () => ({
  getPipelineRunFromTaskRunOwnerRef: jest.fn(),
}));

const createTaskRun = (name: string, podName?: string, creationTimestamp?: string): TaskRunKind =>
  ({
    apiVersion: 'tekton.dev/v1',
    kind: 'TaskRun',
    metadata: {
      name,
      namespace: 'test-ns',
      uid: `uid-${name}`,
      ownerReferences: [{ kind: 'PipelineRun', uid: 'pr-uid-1' }],
      ...(creationTimestamp ? { creationTimestamp } : {}),
    },
    status: podName ? { podName } : {},
  }) as unknown as TaskRunKind;

const mockConformaResult: ConformaResult = {
  components: [
    {
      containerImage: 'quay.io/test/image@sha256:abc',
      name: 'comp-a',
      success: false,
      violations: [
        {
          metadata: {
            title: 'Missing CVE scan',
            description: 'No CVE scan found',
            collections: ['slsa3'],
            code: 'cve_scan.missing',
          },
          msg: 'CVE scan is missing',
        },
      ],
      warnings: [],
      successes: [],
    },
  ],
};

const NAMESPACE = 'test-ns';

describe('buildConformaSecurityTaskRunSelector', () => {
  it('builds application-wide selector without component label', () => {
    expect(buildConformaSecurityTaskRunSelector('test-app')).toEqual({
      matchLabels: {
        'appstudio.openshift.io/application': 'test-app',
        'pipelines.appstudio.openshift.io/type': 'test',
      },
      matchExpressions: [
        {
          key: 'tekton.dev/pipelineTask',
          operator: 'In',
          values: ['verify', 'verify-conforma'],
        },
      ],
    });
  });

  it('adds component label when componentName is provided', () => {
    expect(buildConformaSecurityTaskRunSelector('test-app', 'comp-a')).toEqual(
      expect.objectContaining({
        matchLabels: expect.objectContaining({
          'appstudio.openshift.io/application': 'test-app',
          'appstudio.openshift.io/component': 'comp-a',
        }),
      }),
    );
  });
});

describe('fetchLatestSecurityTaskRunForComponent', () => {
  const taskRun = createTaskRun('tr-1', 'pod-1');

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(convertToKubearchiveQueryParams).mockReturnValue({
      ns: NAMESPACE,
      queryParams: { labelSelector: buildConformaSecurityTaskRunSelector('test-app', 'comp-a') },
    });
  });

  it('fetches via Tekton Results when kubearchive taskruns flag is OFF', async () => {
    jest.mocked(getTaskRuns).mockResolvedValue([[taskRun], { nextPageToken: null, records: [] }]);

    const result = await fetchLatestSecurityTaskRunForComponent(
      NAMESPACE,
      'test-app',
      'comp-a',
      false,
    );

    expect(getTaskRuns).toHaveBeenCalledWith(
      NAMESPACE,
      expect.objectContaining({
        selector: buildConformaSecurityTaskRunSelector('test-app', 'comp-a'),
        limit: 1,
      }),
    );
    expect(k8sListResource).not.toHaveBeenCalled();
    expect(result).toBe(taskRun);
  });

  it('fetches via KubeArchive requesting limit: 1 (server orders by creationTimestamp desc) when kubearchive taskruns flag is ON', async () => {
    jest.mocked(k8sListResource).mockResolvedValue({ items: [taskRun] } as never);

    const result = await fetchLatestSecurityTaskRunForComponent(
      NAMESPACE,
      'test-app',
      'comp-a',
      true,
    );

    expect(convertToKubearchiveQueryParams).toHaveBeenCalledWith(
      expect.objectContaining({
        namespace: NAMESPACE,
        selector: buildConformaSecurityTaskRunSelector('test-app', 'comp-a'),
      }),
    );
    expect(withKubearchivePathPrefix).toHaveBeenCalledWith(
      expect.objectContaining({
        queryOptions: expect.objectContaining({
          queryParams: expect.objectContaining({ limit: 1 }),
        }),
      }),
    );
    expect(k8sListResource).toHaveBeenCalled();
    expect(getTaskRuns).not.toHaveBeenCalled();
    expect(result).toBe(taskRun);
  });

  it('returns items[0] from KubeArchive without client-side re-sorting', async () => {
    const serverFirst = createTaskRun('tr-1', 'pod-1', '2024-01-01T00:00:00Z');
    const newerInTimeButSecondInArray = createTaskRun('tr-2', 'pod-2', '2024-03-01T00:00:00Z');
    jest.mocked(k8sListResource).mockResolvedValue({
      items: [serverFirst, newerInTimeButSecondInArray],
    } as never);

    const result = await fetchLatestSecurityTaskRunForComponent(
      NAMESPACE,
      'test-app',
      'comp-a',
      true,
    );

    expect(result).toBe(serverFirst);
  });

  it('returns null when no TaskRun is found', async () => {
    jest.mocked(getTaskRuns).mockResolvedValue([[], { nextPageToken: null, records: [] }]);

    await expect(
      fetchLatestSecurityTaskRunForComponent(NAMESPACE, 'test-app', 'comp-a', false),
    ).resolves.toBeNull();
  });

  it('returns null when KubeArchive returns no TaskRuns', async () => {
    jest.mocked(k8sListResource).mockResolvedValue({ items: [] } as never);

    await expect(
      fetchLatestSecurityTaskRunForComponent(NAMESPACE, 'test-app', 'comp-a', true),
    ).resolves.toBeNull();
  });
});

describe('fetchConformaLogFromKubearchive', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getK8sResourceURL).mockReturnValue('/fake-url');
  });

  it('fetches pod log via kubearchive pathPrefix', async () => {
    jest.mocked(commonFetchJSON).mockResolvedValue(mockConformaResult);

    const result = await fetchConformaLogFromKubearchive(NAMESPACE, createTaskRun('tr-1', 'pod-1'));

    expect(getK8sResourceURL).toHaveBeenCalledWith(
      PodModel,
      undefined,
      expect.objectContaining({
        ns: NAMESPACE,
        name: 'pod-1',
        path: 'log',
        queryParams: { container: 'step-report-json' },
      }),
    );
    expect(commonFetchJSON).toHaveBeenCalledWith('/fake-url', {
      pathPrefix: KUBEARCHIVE_PATH_PREFIX,
    });
    expect(result).toEqual(mockConformaResult);
  });

  it('throws when TaskRun has no podName', async () => {
    await expect(fetchConformaLogFromKubearchive(NAMESPACE, createTaskRun('tr-1'))).rejects.toThrow(
      'TaskRun has no podName',
    );

    expect(commonFetchJSON).not.toHaveBeenCalled();
  });

  it('throws when the fetch fails', async () => {
    jest.mocked(commonFetchJSON).mockRejectedValue(new Error('kubearchive down'));

    await expect(
      fetchConformaLogFromKubearchive(NAMESPACE, createTaskRun('tr-1', 'pod-1')),
    ).rejects.toThrow('kubearchive down');
  });
});

describe('fetchConformaLogFromTektonResults', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getPipelineRunFromTaskRunOwnerRef).mockReturnValue({ uid: 'pr-uid-1' } as never);
  });

  it('fetches and parses logs via tekton-results', async () => {
    jest.mocked(getTaskRunLog).mockResolvedValue('tekton-logs');
    jest.mocked(extractConformaResultsFromTaskRunLogs).mockReturnValue(mockConformaResult);

    const result = await fetchConformaLogFromTektonResults(
      NAMESPACE,
      createTaskRun('tr-1', 'pod-1'),
    );

    expect(getTaskRunLog).toHaveBeenCalledWith('test-ns', 'uid-tr-1', 'pr-uid-1');
    expect(extractConformaResultsFromTaskRunLogs).toHaveBeenCalledWith('tekton-logs');
    expect(result).toEqual(mockConformaResult);
  });

  it('throws when TaskRun is missing uid', async () => {
    const bareboneTaskRun = {
      apiVersion: 'tekton.dev/v1',
      kind: 'TaskRun',
      metadata: { name: 'tr-bare', namespace: 'test-ns' },
      status: {},
    } as unknown as TaskRunKind;
    jest.mocked(getPipelineRunFromTaskRunOwnerRef).mockReturnValue(undefined);

    await expect(fetchConformaLogFromTektonResults(NAMESPACE, bareboneTaskRun)).rejects.toThrow(
      'TaskRun missing uid/namespace or PipelineRun ownerRef',
    );

    expect(getTaskRunLog).not.toHaveBeenCalled();
  });

  it('throws when PipelineRun ownerRef is missing', async () => {
    jest.mocked(getPipelineRunFromTaskRunOwnerRef).mockReturnValue(undefined);

    await expect(
      fetchConformaLogFromTektonResults(NAMESPACE, createTaskRun('tr-1', 'pod-1')),
    ).rejects.toThrow('TaskRun missing uid/namespace or PipelineRun ownerRef');
  });

  it('throws when getTaskRunLog fails', async () => {
    jest.mocked(getTaskRunLog).mockRejectedValue(new Error('tekton-results down'));

    await expect(
      fetchConformaLogFromTektonResults(NAMESPACE, createTaskRun('tr-1', 'pod-1')),
    ).rejects.toThrow('tekton-results down');
  });
});

describe('resolveConformaResultFromTaskRun', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(commonFetchJSON).mockResolvedValue(mockConformaResult);
    jest.mocked(getK8sResourceURL).mockReturnValue('/fake-url');
    jest.mocked(getPipelineRunFromTaskRunOwnerRef).mockReturnValue({ uid: 'pr-uid-1' } as never);
    jest.mocked(getTaskRunLog).mockResolvedValue('tekton-logs');
    jest.mocked(extractConformaResultsFromTaskRunLogs).mockReturnValue(mockConformaResult);
  });

  it('delegates to kubearchive when flag is ON', async () => {
    const result = await resolveConformaResultFromTaskRun(
      NAMESPACE,
      createTaskRun('tr-1', 'pod-1'),
      true,
    );

    expect(commonFetchJSON).toHaveBeenCalledWith('/fake-url', {
      pathPrefix: KUBEARCHIVE_PATH_PREFIX,
    });
    expect(getTaskRunLog).not.toHaveBeenCalled();
    expect(result).toEqual(mockConformaResult);
  });

  it('throws when flag is ON and kubearchive fails — tekton-results is never called', async () => {
    jest.mocked(commonFetchJSON).mockRejectedValue(new Error('kubearchive down'));

    await expect(
      resolveConformaResultFromTaskRun(NAMESPACE, createTaskRun('tr-1', 'pod-1'), true),
    ).rejects.toThrow('kubearchive down');

    expect(getTaskRunLog).not.toHaveBeenCalled();
  });

  it('delegates to tekton-results when flag is OFF', async () => {
    const result = await resolveConformaResultFromTaskRun(
      NAMESPACE,
      createTaskRun('tr-1', 'pod-1'),
      false,
    );

    expect(getTaskRunLog).toHaveBeenCalledWith('test-ns', 'uid-tr-1', 'pr-uid-1');
    expect(commonFetchJSON).not.toHaveBeenCalled();
    expect(result).toEqual(mockConformaResult);
  });

  it('falls back to the KubeArchive report when Tekton Results logs cannot be parsed', async () => {
    const taskRun = createTaskRun('tr-1', 'pod-1');
    jest.mocked(extractConformaResultsFromTaskRunLogs).mockImplementation(() => {
      throw new Error('No valid Conforma report JSON found in logs');
    });

    const result = await resolveConformaResultFromTaskRun(NAMESPACE, taskRun, false);

    expect(getTaskRunLog).toHaveBeenCalledWith('test-ns', 'uid-tr-1', 'pr-uid-1');
    expect(commonFetchJSON).toHaveBeenCalledWith('/fake-url', {
      pathPrefix: KUBEARCHIVE_PATH_PREFIX,
    });
    expect(result).toEqual(mockConformaResult);
  });

  it('falls back to KubeArchive when the Tekton Results log request fails', async () => {
    jest.mocked(getTaskRunLog).mockRejectedValue(new Error('Gateway Timeout'));

    await expect(
      resolveConformaResultFromTaskRun(NAMESPACE, createTaskRun('tr-1', 'pod-1'), false),
    ).resolves.toEqual(mockConformaResult);

    expect(commonFetchJSON).toHaveBeenCalledWith('/fake-url', {
      pathPrefix: KUBEARCHIVE_PATH_PREFIX,
    });
  });

  it('does not start a KubeArchive fallback after the request has been cancelled', async () => {
    const controller = new AbortController();
    controller.abort(new DOMException('Request aborted', 'AbortError'));
    jest.mocked(getTaskRunLog).mockRejectedValue(controller.signal.reason);

    await expect(
      resolveConformaResultFromTaskRun(
        NAMESPACE,
        createTaskRun('tr-1', 'pod-1'),
        false,
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(commonFetchJSON).not.toHaveBeenCalled();
  });

  it('does not retry a Tekton Results 404 against KubeArchive', async () => {
    const notFound = Object.assign(new Error('Not Found'), { code: 404 });
    jest.mocked(getTaskRunLog).mockRejectedValue(notFound);

    await expect(
      resolveConformaResultFromTaskRun(NAMESPACE, createTaskRun('tr-1', 'pod-1'), false),
    ).rejects.toBe(notFound);

    expect(commonFetchJSON).not.toHaveBeenCalled();
  });

  it('reports both source failures if the Tekton Results and KubeArchive requests fail', async () => {
    jest.mocked(getTaskRunLog).mockRejectedValue(new Error('Gateway Timeout'));
    jest.mocked(commonFetchJSON).mockRejectedValue(new Error('KubeArchive unavailable'));

    await expect(
      resolveConformaResultFromTaskRun(NAMESPACE, createTaskRun('tr-1', 'pod-1'), false),
    ).rejects.toThrow(
      'Tekton Results failed: Gateway Timeout; KubeArchive fallback failed: KubeArchive unavailable',
    );
  });
});

describe('mapConformaResultData', () => {
  const baseComponent: ComponentConformaResult = {
    containerImage: 'quay.io/test/image@sha256:abc',
    name: 'comp-a',
    success: false,
    violations: [
      {
        metadata: {
          title: 'Missing CVE scan',
          description: 'No CVE scan found',
          collections: ['slsa3'],
          code: 'cve_scan.missing',
        },
        msg: 'CVE scan is missing',
      },
    ],
    warnings: [
      {
        metadata: {
          title: 'Deprecated API',
          description: 'Uses deprecated API',
          collections: ['slsa2'],
          code: 'api.deprecated',
        },
        msg: 'Deprecated',
      },
    ],
    successes: [
      {
        metadata: {
          title: 'Base image allowed',
          description: 'Base image is in the allow list',
          collections: ['slsa1'],
          code: 'base_image.allowed',
        },
        msg: 'Passed',
      },
    ],
  };

  it('threads code from violations through to ConformaResultRow', () => {
    const result = mapConformaResultData([baseComponent]);
    const violation = result.find((r) => r.status === CONFORMA_RESULT_STATUS.violations);
    expect(violation?.code).toBe('cve_scan.missing');
    expect(violation?.title).toBe('Missing CVE scan');
  });

  it('threads code from warnings through to ConformaResultRow', () => {
    const result = mapConformaResultData([baseComponent]);
    const warning = result.find((r) => r.status === CONFORMA_RESULT_STATUS.warnings);
    expect(warning?.code).toBe('api.deprecated');
  });

  it('threads code from successes through to ConformaResultRow', () => {
    const result = mapConformaResultData([baseComponent]);
    const success = result.find((r) => r.status === CONFORMA_RESULT_STATUS.successes);
    expect(success?.code).toBe('base_image.allowed');
  });

  it('produces undefined code when rule metadata is absent', () => {
    const componentWithoutCode: ComponentConformaResult = {
      containerImage: 'quay.io/test/image',
      name: 'comp-b',
      success: false,
      violations: [{ msg: 'error: 404 Not Found' } as never],
    };
    const result = mapConformaResultData([componentWithoutCode]);
    expect(result[0].code).toBeUndefined();
  });

  it('sets pipelineRunName on every mapped row when passed as second arg', () => {
    const result = mapConformaResultData([baseComponent], 'pr-1');
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((r) => r.pipelineRunName === 'pr-1')).toBe(true);
  });

  it('leaves pipelineRunName undefined when not passed', () => {
    const result = mapConformaResultData([baseComponent]);
    expect(result.every((r) => r.pipelineRunName === undefined)).toBe(true);
  });
});

describe('filterInvalidImageConformaRows', () => {
  it('removes violations with 404 Not Found msg and no metadata', () => {
    const input: ComponentConformaResult[] = [
      {
        containerImage: 'quay.io/test/image',
        name: 'comp-a',
        success: false,
        violations: [
          { msg: 'error: 404 Not Found' } as never,
          {
            metadata: {
              title: 'Real violation',
              description: 'This is real',
              collections: [],
              code: 'real.issue',
            },
            msg: 'Real violation message',
          },
        ],
      },
    ];

    const result = filterInvalidImageConformaRows(input);

    expect(result[0].violations).toHaveLength(1);
    expect(result[0].violations?.[0].msg).toBe('Real violation message');
  });

  it('keeps violations with metadata even when msg mentions 404', () => {
    const input: ComponentConformaResult[] = [
      {
        containerImage: 'quay.io/test/image',
        name: 'comp-a',
        success: false,
        violations: [
          {
            metadata: {
              title: 'Artifact not found',
              description: 'The artifact returned 404',
              collections: [],
              code: 'artifact.404',
            },
            msg: 'error: 404 Not Found',
          },
        ],
      },
    ];

    const result = filterInvalidImageConformaRows(input);

    expect(result[0].violations).toHaveLength(1);
    expect(result[0].violations?.[0].metadata?.title).toBe('Artifact not found');
  });

  it('handles components with violations: undefined', () => {
    const input: ComponentConformaResult[] = [
      {
        containerImage: 'quay.io/test/image',
        name: 'comp-a',
        success: true,
      },
    ];

    const result = filterInvalidImageConformaRows(input);

    expect(result).toEqual(input);
  });

  it('handles empty array', () => {
    expect(filterInvalidImageConformaRows([])).toEqual([]);
  });

  it('preserves other fields while filtering violations', () => {
    const input: ComponentConformaResult[] = [
      {
        containerImage: 'quay.io/test/image',
        name: 'comp-a',
        success: false,
        violations: [{ msg: 'error: 404 Not Found' } as never],
        warnings: [
          {
            metadata: {
              title: 'A warning',
              description: 'desc',
              collections: [],
              code: 'w1',
            },
            msg: 'warn msg',
          },
        ],
        successes: [
          {
            metadata: {
              title: 'A success',
              description: 'desc',
              collections: [],
              code: 's1',
            },
            msg: 'success msg',
          },
        ],
      },
    ];

    const result = filterInvalidImageConformaRows(input);

    expect(result[0].violations).toHaveLength(0);
    expect(result[0].warnings).toHaveLength(1);
    expect(result[0].successes).toHaveLength(1);
    expect(result[0].containerImage).toBe('quay.io/test/image');
  });
});
