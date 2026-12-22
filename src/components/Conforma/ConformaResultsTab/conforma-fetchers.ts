import { extractConformaResultsFromTaskRunLogs } from '~/components/Conforma/utils';
import { commonFetchJSON, getK8sResourceURL, k8sListResource, K8sResourceListOptions } from '~/k8s';
import { checkIfKubeArchiveIsEnabled } from '~/kubearchive/conditional-checks';
import { KUBEARCHIVE_PATH_PREFIX } from '~/kubearchive/const';
import {
  convertToKubearchiveQueryParams,
  withKubearchivePathPrefix,
} from '~/kubearchive/fetch-utils';
import { TaskRunGroupVersionKind, TaskRunModel } from '~/models';
import { PodModel } from '~/models/pod';
import type { TaskRunKind } from '~/types';
import {
  type ComponentConformaResult,
  CONFORMA_RESULT_STATUS,
  type ConformaResult,
  type ConformaResultRow,
  type ConformaRule,
} from '~/types/conforma';
import { getPipelineRunFromTaskRunOwnerRef } from '~/utils/common-utils';
import { getTaskRunLog, getTaskRuns } from '~/utils/tekton-results';
import { buildConformaSecurityTaskRunSelector } from './conforma-taskrun-query';

/** Fetches the newest archived security TaskRun; returns null when none exists. */
export async function fetchLatestSecurityTaskRunForComponent(
  namespace: string,
  applicationName: string,
  componentName: string,
  isKubearchiveTaskRunsEnabled: boolean,
  signal?: AbortSignal,
): Promise<TaskRunKind | null> {
  const selector = buildConformaSecurityTaskRunSelector(applicationName, componentName);

  if (isKubearchiveTaskRunsEnabled) {
    const k8sQueryOptions = convertToKubearchiveQueryParams({
      groupVersionKind: TaskRunGroupVersionKind,
      namespace,
      isList: true,
      selector,
    });
    // KubeArchive's list API always orders results by creationTimestamp desc
    // (then id desc) server-side before applying `limit`, so items[0] is the
    // newest match — same guarantee as Tekton Results' `create_time desc`.
    const res = await k8sListResource<TaskRunKind>(
      withKubearchivePathPrefix<K8sResourceListOptions>({
        model: TaskRunModel,
        ...(signal ? { fetchOptions: { requestInit: { signal } } } : {}),
        queryOptions: {
          ...(k8sQueryOptions || {}),
          queryParams: {
            ...(k8sQueryOptions?.queryParams || {}),
            limit: 1,
          },
        },
      }),
    );
    return res?.items?.[0] ?? null;
  }

  const options = { selector, limit: 1 };
  const [results] = await (signal
    ? getTaskRuns(namespace, options, undefined, undefined, signal)
    : getTaskRuns(namespace, options));
  return results[0] ?? null;
}

const mapToConformaResultRow = (
  v: ConformaRule,
  compResult: ComponentConformaResult,
  status: CONFORMA_RESULT_STATUS,
  pipelineRunName?: string,
): ConformaResultRow => ({
  title: v.metadata?.title,
  description: v.metadata?.description,
  status,
  timestamp: v.metadata?.effective_on,
  component: compResult.name,
  msg: v.msg,
  collection: v.metadata?.collections,
  solution: v.metadata?.solution,
  images: compResult.containerImage ? [compResult.containerImage] : [],
  code: v.metadata?.code,
  pipelineRunName,
});

export const mapConformaResultData = (
  conformaResult: ComponentConformaResult[],
  pipelineRunName?: string,
): ConformaResultRow[] => {
  return conformaResult.reduce((acc, compResult) => {
    compResult?.violations?.forEach((v) => {
      acc.push(
        mapToConformaResultRow(v, compResult, CONFORMA_RESULT_STATUS.violations, pipelineRunName),
      );
    });
    compResult?.warnings?.forEach((v) => {
      acc.push(
        mapToConformaResultRow(v, compResult, CONFORMA_RESULT_STATUS.warnings, pipelineRunName),
      );
    });
    compResult?.successes?.forEach((v) => {
      acc.push(
        mapToConformaResultRow(v, compResult, CONFORMA_RESULT_STATUS.successes, pipelineRunName),
      );
    });
    return acc;
  }, [] as ConformaResultRow[]);
};

/** Reads the report-json log from KubeArchive; rejects on transport or parsing errors. */
export async function fetchConformaLogFromKubearchive(
  namespace: string,
  taskRun: TaskRunKind,
  signal?: AbortSignal,
): Promise<ConformaResult> {
  const podName = taskRun.status?.podName;
  if (!podName) {
    throw new Error('TaskRun has no podName — cannot construct kubearchive log URL');
  }

  const podLogOpts = {
    ns: namespace,
    name: podName,
    path: 'log',
    queryParams: { container: 'step-report-json' },
  };

  return commonFetchJSON<ConformaResult>(getK8sResourceURL(PodModel, undefined, podLogOpts), {
    pathPrefix: KUBEARCHIVE_PATH_PREFIX,
    ...(signal ? { signal } : {}),
  });
}

/** Reads and parses a Tekton Results report, forwarding cancellation to the request. */
export async function fetchConformaLogFromTektonResults(
  _namespace: string,
  taskRun: TaskRunKind,
  signal?: AbortSignal,
): Promise<ConformaResult> {
  const taskRunUid = taskRun.metadata?.uid;
  const taskRunNs = taskRun.metadata?.namespace;
  const pipelineRunUid = getPipelineRunFromTaskRunOwnerRef(taskRun)?.uid;

  if (!taskRunUid || !taskRunNs || !pipelineRunUid) {
    throw new Error('TaskRun missing uid/namespace or PipelineRun ownerRef');
  }

  const logs = await getTaskRunLog(
    taskRunNs,
    taskRunUid,
    pipelineRunUid,
    ...(signal ? [signal] : []),
  );
  return extractConformaResultsFromTaskRunLogs(logs);
}

/**
 * Resolves a report from the configured source. When Tekton Results returns a transient error or
 * an unparseable report, KubeArchive is tried as a fallback only when its availability check
 * succeeds and the TaskRun has a pod name. Client errors such as 404 are returned without a
 * second request because early TaskRuns can legitimately have no log yet.
 */
export async function resolveConformaResultFromTaskRun(
  namespace: string,
  taskRun: TaskRunKind,
  isKubearchiveLogsEnabled: boolean,
  signal?: AbortSignal,
): Promise<ConformaResult | undefined> {
  if (isKubearchiveLogsEnabled) {
    return fetchConformaLogFromKubearchive(namespace, taskRun, signal);
  }

  try {
    return await fetchConformaLogFromTektonResults(namespace, taskRun, signal);
  } catch (tektonError) {
    const statusCode =
      typeof tektonError === 'object' && tektonError !== null
        ? 'code' in tektonError && typeof tektonError.code === 'number'
          ? tektonError.code
          : 'status' in tektonError && typeof tektonError.status === 'number'
            ? tektonError.status
            : undefined
        : undefined;
    const isNonRetryableClientError =
      statusCode !== undefined &&
      statusCode >= 400 &&
      statusCode < 500 &&
      statusCode !== 408 &&
      statusCode !== 429;
    if (
      signal?.aborted ||
      (tektonError instanceof Error && tektonError.name === 'AbortError') ||
      isNonRetryableClientError
    ) {
      throw tektonError;
    }
    if (!taskRun.status?.podName || !(await checkIfKubeArchiveIsEnabled())) {
      throw tektonError;
    }

    try {
      return await fetchConformaLogFromKubearchive(namespace, taskRun, signal);
    } catch (kubearchiveError) {
      const getMessage = (error: unknown) =>
        error instanceof Error ? error.message : String(error);
      throw new Error(
        `Tekton Results failed: ${getMessage(tektonError)}; KubeArchive fallback failed: ${getMessage(kubearchiveError)}`,
      );
    }
  }
}

/**
 * Filters individual 404-artifact violations from each component rather than
 * dropping the entire component. This prevents a single 404 row from hiding
 * all other valid violations for that component.
 */
export const filterInvalidImageConformaRows = (
  components: ComponentConformaResult[],
): ComponentConformaResult[] =>
  components.map((comp) => ({
    ...comp,
    violations: comp.violations?.filter((v) => !(v.msg?.includes('404 Not Found') && !v.metadata)),
  }));
