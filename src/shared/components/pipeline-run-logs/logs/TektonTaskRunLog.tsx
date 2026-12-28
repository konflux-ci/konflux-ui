import * as React from 'react';
import { runStatus } from '~/consts/pipelinerun';
import { normalizeLogLines } from '~/shared/components/virtualized-log-viewer/log-viewer-utils';
import type { NormalizedLogSection } from '~/shared/components/virtualized-log-viewer/types';
import { taskRunStatus } from '~/utils/pipeline-utils';
import { useTRTaskRunLog } from '../../../../hooks/useTektonResults';
import { HttpError } from '../../../../k8s/error';
import { TaskRunKind } from '../../../../types';
import type { DownloadAllLogsCallback } from './logs-utils';
import LogViewer from './LogViewer';

type TektonTaskRunLogProps = {
  taskRun: TaskRunKind | null;
  downloadAllLabel?: string;
  onDownloadAll?: DownloadAllLogsCallback;
};

export const TektonTaskRunLog: React.FC<React.PropsWithChildren<TektonTaskRunLogProps>> = ({
  taskRun,
  downloadAllLabel,
  onDownloadAll,
}) => {
  const taskName = taskRun?.spec.taskRef?.name ?? taskRun?.metadata.name;
  const [trResults, trLoaded, trError] = useTRTaskRunLog(taskRun?.metadata.namespace, taskRun);

  let errorMessage: string | null = null;
  if (trError) {
    errorMessage =
      trError instanceof HttpError && trError.code === 404
        ? `Logs are no longer accessible for ${taskName} task`
        : 'An error occurred while retrieving the requested logs.';
  }

  const normalizedSections = React.useMemo<NormalizedLogSection[]>(() => {
    if (!trResults) return [];

    const status = taskRun ? taskRunStatus(taskRun) : runStatus.Unknown;
    const inProgress =
      status === runStatus.Running || status === runStatus.Pending || status === runStatus.Idle;
    const hasFailed =
      runStatus.Failed === status ||
      runStatus.FailedToStart === status ||
      runStatus.TestFailed === status;

    return [
      {
        containerName: taskName ?? 'log',
        lines: normalizeLogLines(trResults),
        isCompleted: trLoaded && !inProgress,
        hasTerminatedWithError: hasFailed,
      },
    ];
  }, [trResults, taskName, taskRun, trLoaded]);

  return (
    <LogViewer
      normalizedSections={normalizedSections}
      downloadAllLabel={downloadAllLabel}
      onDownloadAll={onDownloadAll}
      taskRun={taskRun}
      isLoading={!trLoaded && !errorMessage}
      errorMessage={errorMessage}
    />
  );
};
