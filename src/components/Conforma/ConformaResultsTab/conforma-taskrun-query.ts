import type { MetadataStyle } from '~/consts/metadata-style';
import { PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { CONFORMA_TASK, EC_TASK } from '~/consts/security';
import { taskRunMetadataSchema } from '~/consts/taskrun-metadata';
import { TaskRunGroupVersionKind } from '~/models/taskruns';
import { TektonResourceLabel } from '~/types/coreTekton';
import type { Selector, WatchK8sResource } from '~/types/k8s';

/**
 * Builds the label selector for Conforma/EC security TaskRuns.
 * Shared by both the K8s watch path and the on-demand fetcher path.
 *
 * @param applicationName - restricts the selector to one application's
 * TaskRuns. Not a TaskRun-schema field (no Component model equivalent), so
 * it is always the raw `PipelineRunLabel.APPLICATION` key.
 * @param componentName - restricts the selector to one component's TaskRuns.
 * @param style - which Component model binding to select `componentName`
 * and the pipeline-type condition by. Defaults to `'legacy'`: every current
 * caller works with legacy-model components, so this preserves today's
 * selector unchanged. Pass `'konflux'` once a new-model caller exists.
 */
export const buildConformaSecurityTaskRunSelector = (
  applicationName?: string,
  componentName?: string,
  style: MetadataStyle = 'legacy',
): Selector => ({
  matchLabels: {
    ...(applicationName ? { [PipelineRunLabel.APPLICATION]: applicationName } : {}),
    ...(componentName ? { [taskRunMetadataSchema.component[style].key]: componentName } : {}),
    [taskRunMetadataSchema.pipelineType[style].key]: PipelineRunType.TEST,
  },
  matchExpressions: [
    {
      key: TektonResourceLabel.pipelineTask,
      operator: 'In' as const,
      values: [EC_TASK, CONFORMA_TASK],
    },
  ],
});

/**
 * Returns the WatchK8sResource descriptor for the Conforma security TaskRun
 * list query. The selector is passed to useTaskRunsV2 inside
 * useApplicationConformaResults for integrated TaskRun data fetching.
 *
 * @param style - forwarded to {@link buildConformaSecurityTaskRunSelector};
 * defaults to `'legacy'`.
 */
export const buildConformaSecurityTaskRunWatchOptions = (
  namespace: string,
  applicationName?: string,
  style?: MetadataStyle,
): WatchK8sResource => ({
  groupVersionKind: TaskRunGroupVersionKind,
  namespace,
  isList: true,
  watch: true,
  selector: buildConformaSecurityTaskRunSelector(applicationName, undefined, style),
});
