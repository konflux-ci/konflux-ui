import { saveAs } from 'file-saver';
import { FeatureFlagsStore } from '~/feature-flags/store';
import { fetchResourceWithK8sAndKubeArchive } from '~/kubearchive/resource-utils';
import { PipelineRunModel } from '~/models/pipelineruns';
import { logger } from '~/monitoring/logger';
import { ResourceSource } from '~/types/k8s';
import { commonFetchText } from '../../../../k8s';
import { getK8sResourceURL } from '../../../../k8s/k8s-utils';
import { PodModel } from '../../../../models/pod';
import { TaskRunKind } from '../../../../types';
import { getTaskRunLog } from '../../../../utils/tekton-results';
import { LineBuffer } from '../../../utils/line-buffer';
import { ContainerSpec, ContainerStatus, PodKind } from '../../types';
import { containerToLogSourceStatus, LOG_SOURCE_TERMINATED, LOG_SOURCE_WAITING } from '../utils';

const STEP_FETCH_TIMEOUT_MS = 1000;

const getSortedContainerStatus = (
  containers: ContainerSpec[],
  containerStatuses: ContainerStatus[],
): ContainerStatus[] => {
  const containerNames = containers.map((c) => c.name);
  const sortedContainerStatus = [];
  containerStatuses.forEach((cs) => {
    const containerIndex = containerNames.indexOf(cs.name);
    sortedContainerStatus[containerIndex] = cs;
  });
  return sortedContainerStatus;
};

export const getRenderContainers = (
  pod: PodKind,
): { containers: ContainerSpec[]; stillFetching: boolean } => {
  const containers: ContainerSpec[] = pod?.spec?.containers ?? [];
  const containerStatuses: ContainerStatus[] = pod?.status?.containerStatuses ?? [];

  const sortedContainerStatuses = getSortedContainerStatus(containers, containerStatuses);

  const firstRunningCont = sortedContainerStatuses.findIndex(
    (container) => containerToLogSourceStatus(container) !== LOG_SOURCE_TERMINATED,
  );
  return {
    containers: containers.slice(
      0,
      firstRunningCont === -1 ? containers.length : firstRunningCont + 1,
    ),
    stillFetching: firstRunningCont !== -1,
  };
};

type OrderedSteps = {
  stepsList: ContainerStatus[];
  source?: ResourceSource;
};

const getOrderedStepsFromPod = (ns: string, name?: string): Promise<OrderedSteps> => {
  if (!name) {
    return Promise.resolve({
      stepsList: [],
      source: undefined,
    });
  }

  return fetchResourceWithK8sAndKubeArchive<PodKind>({
    model: PodModel,
    queryOptions: { ns, name },
  })
    .then((res) => {
      const isKubearchiveEnabled = FeatureFlagsStore.isOn('kubearchive-logs');
      // Legacy option to support getting logs from Tekton
      if (res.source === ResourceSource.Archive && !isKubearchiveEnabled) {
        return {
          stepsList: [],
          source: ResourceSource.Archive,
        };
      }

      return {
        stepsList: getSortedContainerStatus(
          res.resource.spec.containers ?? [],
          res.resource.status?.containerStatuses ?? [],
        ),
        source: res.source,
      };
    })
    .catch((err: unknown) => {
      logger.warn('Error Downloading logs', {
        error: err instanceof Error ? err.message : String(err),
      });
      return { stepsList: [], source: undefined };
    });
};

type StepsWatchUrl = {
  [key: string]: {
    name: string;
    source?: ResourceSource;
    steps: { [step: string]: WatchURLStatus };
  };
};

type WatchURLStatus = {
  status: string;
  url: string;
};

type WatchUrlsResult = {
  tasks: StepsWatchUrl;
  skippedWaitingCount: number;
};

type StepFetchOutcome =
  { type: 'content'; content: string } | { type: 'failed' } | { type: 'timedOut' };

export type DownloadAllLogsResult = {
  failedSteps: { taskName: string; stepName: string }[];
  timedOutCount: number;
  skippedWaitingCount: number;
};

/**
 * Optional progress callback for download-all. Receives a 0–100 percentage as
 * each tracked API call settles (success or failure).
 */
export type DownloadAllLogsProgress = (percentage: number) => void;

/**
 * Callback that prepares and downloads all task logs. Pass `onProgress` to
 * receive percentage updates as pod and log fetches settle.
 */
export type DownloadAllLogsCallback = (
  onProgress?: DownloadAllLogsProgress,
) => Promise<DownloadAllLogsResult>;

type ProgressReporter = {
  expect: (count: number) => void;
  settle: (count?: number) => void;
};

const createProgressReporter = (onProgress?: DownloadAllLogsProgress): ProgressReporter => {
  let completed = 0;
  let total = 0;

  const report = () => {
    if (!onProgress || total === 0) {
      return;
    }
    onProgress(Math.min(100, Math.round((completed / total) * 100)));
  };

  return {
    expect(count: number) {
      total += count;
      report();
    },
    settle(count = 1) {
      completed += count;
      report();
    },
  };
};

/**
 * Builds a callback that gathers logs for every task in a PipelineRun and
 * triggers a browser download of `{pipelineRunName}.log`.
 *
 * @param sortedTaskRunNames - TaskRun names in pipeline display order.
 * @param taskRuns - TaskRun resources used to resolve pods and Tekton fallbacks.
 * @param namespace - Namespace of the PipelineRun and its pods.
 * @param pipelineRunName - Used as the downloaded file basename.
 * @returns Async callback that accepts an optional progress reporter, resolves
 *   with outcome counts after `saveAs`, or rejects when preparation or browser
 *   handoff fails.
 */
export const getDownloadAllLogsCallback = (
  sortedTaskRunNames: string[],
  taskRuns: TaskRunKind[],
  namespace: string,
  pipelineRunName: string,
): DownloadAllLogsCallback => {
  const getWatchUrls = async (): Promise<WatchUrlsResult & { podFetchCount: number }> => {
    const podFetchCount = sortedTaskRunNames.filter((currTask) => {
      const { status } = taskRuns.find((t) => t.metadata.name === currTask) ?? {};
      return Boolean(status?.podName);
    }).length;

    const orderedSteps: OrderedSteps[] = await Promise.all(
      sortedTaskRunNames.map((currTask) => {
        const { status } = taskRuns.find((t) => t.metadata.name === currTask) ?? {};
        return getOrderedStepsFromPod(namespace, status?.podName);
      }),
    );
    let skippedWaitingCount = 0;
    const tasks = sortedTaskRunNames.reduce<StepsWatchUrl>((acc, currTask, i) => {
      const taskRun = taskRuns.find((t) => t.metadata.name === currTask);
      const pipelineTaskName = taskRun?.spec.taskRef?.name ?? taskRun?.metadata.name;
      const status = taskRun.status;

      const podName = status?.podName;
      const steps = orderedSteps[i].stepsList;
      const allStepUrls = steps.reduce((stepUrls, currentStep) => {
        const { name } = currentStep;
        const currentStatus = containerToLogSourceStatus(currentStep);
        if (currentStatus === LOG_SOURCE_WAITING) {
          skippedWaitingCount += 1;
          return stepUrls;
        }
        const urlOpts = {
          ns: namespace,
          name: podName,
          path: 'log',
          queryParams: {
            container: name,
            follow: 'true',
          },
        };
        return {
          ...stepUrls,
          [name]: {
            status: currentStatus,
            url: getK8sResourceURL(PodModel, undefined, urlOpts),
          } as WatchURLStatus,
        };
      }, {});
      acc[currTask] = {
        name: pipelineTaskName,
        source: orderedSteps[i].source,
        steps: { ...allStepUrls },
      };
      return acc;
    }, {});
    return { tasks, skippedWaitingCount, podFetchCount };
  };

  const fetchLogs = async (
    watchUrlsPromise: Promise<WatchUrlsResult & { podFetchCount: number }>,
    progress: ProgressReporter,
  ): Promise<DownloadAllLogsResult> => {
    const { tasks, skippedWaitingCount, podFetchCount } = await watchUrlsPromise;
    const isKubearchiveEnabled = FeatureFlagsStore.isOn('kubearchive-logs');
    const failedSteps: DownloadAllLogsResult['failedSteps'] = [];
    let timedOutCount = 0;
    let allLogs = '';

    const logFetchCount = sortedTaskRunNames.reduce((count, currTask) => {
      const stepCount = Object.keys(tasks[currTask].steps).length;
      return count + (stepCount > 0 ? stepCount : 1);
    }, 0);
    progress.expect(podFetchCount + logFetchCount);
    progress.settle(podFetchCount);

    for (const currTask of sortedTaskRunNames) {
      const task = tasks[currTask];
      const steps = Object.keys(task.steps);
      allLogs += `${task.name}\n\n`;
      if (steps.length > 0) {
        for (const step of steps) {
          const { url, status } = task.steps[step];
          const getContentPromise: Promise<StepFetchOutcome> = commonFetchText(
            url,
            isKubearchiveEnabled && task.source === ResourceSource.Archive
              ? { pathPrefix: 'plugins/kubearchive' }
              : undefined,
          )
            .then((logs) => ({
              type: 'content' as const,
              content: `${step.toUpperCase()}\n\n${logs}\n\n`,
            }))
            .catch((err: unknown) => {
              logger.warn(`Error downloading logs for '${step}' of task '${task.name}'`, {
                error: err instanceof Error ? err.message : String(err),
              });
              return { type: 'failed' as const };
            });

          const outcome: StepFetchOutcome =
            status === LOG_SOURCE_TERMINATED
              ? await getContentPromise
              : await Promise.race([
                  getContentPromise,
                  new Promise<StepFetchOutcome>((resolve) => {
                    setTimeout(() => resolve({ type: 'timedOut' }), STEP_FETCH_TIMEOUT_MS);
                  }),
                ]);
          progress.settle();

          if (outcome.type === 'content') {
            allLogs += outcome.content;
          } else if (outcome.type === 'timedOut') {
            timedOutCount += 1;
          } else {
            failedSteps.push({ taskName: task.name, stepName: step });
          }
        }
      } else {
        const taskRun = taskRuns.find((t) => t.metadata.name === currTask);
        const pipelineRunUID = taskRun?.metadata?.ownerReferences?.find(
          (res) => res.kind === PipelineRunModel.kind,
        )?.uid;
        try {
          allLogs += await getTaskRunLog(namespace, taskRun?.metadata?.uid, pipelineRunUID).then(
            (log) => `${tasks[currTask].name.toUpperCase()}\n\n${log}\n\n`,
          );
        } finally {
          progress.settle();
        }
      }
    }
    const buffer = new LineBuffer();
    buffer.ingest(allLogs);
    const blob = buffer.getBlob({
      type: 'text/plain;charset=utf-8',
    });
    saveAs(blob, `${pipelineRunName}.log`);
    return { failedSteps, timedOutCount, skippedWaitingCount };
  };

  return (onProgress) => {
    const progress = createProgressReporter(onProgress);
    return fetchLogs(getWatchUrls(), progress);
  };
};
