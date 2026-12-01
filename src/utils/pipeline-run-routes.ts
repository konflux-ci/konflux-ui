import { PipelineRunLabel } from '~/consts/pipelinerun';
import {
  COMPONENT_ACTIVITY_V2_PATH,
  COMPONENT_DETAILS_V2_PATH,
  COMPONENT_VERSION_ACTIVITY_PATH,
  COMPONENTS_PATH,
  GROUP_DETAILS_PATH,
  GROUP_INTEGRATION_TEST_PIPELINE_LIST_PATH,
  GROUP_PIPELINE_RUNS_PATH,
  GROUP_SNAPSHOT_PIPELINE_RUNS_PATH,
  INTEGRATION_TEST_PIPELINE_LIST_PATH,
  GROUPS_PATH,
  NAMESPACE_PIPELINE_RUN_DETAILS_PATH,
  NAMESPACE_PIPELINE_RUN_VULNERABILITIES_PATH,
  NAMESPACE_TASK_RUN_DETAILS_PATH,
  PIPELINE_RUNS_DETAILS_PATH,
  PIPELINE_RUNS_VULNERABILITIES_PATH,
  TASKRUN_DETAILS_PATH,
} from '~/routes/paths';
import { PipelineRunKind, TaskRunKind, TektonResourceLabel } from '~/types';
import { getPipelineRunComponentName } from '~/utils/pipeline-utils';

export const getPipelineRunDetailsPath = (run: PipelineRunKind): string => {
  const applicationName = run.metadata.labels?.[PipelineRunLabel.APPLICATION];
  const params = {
    workspaceName: run.metadata.namespace,
    pipelineRunName: run.metadata.name,
  };
  return applicationName
    ? PIPELINE_RUNS_DETAILS_PATH.createPath({ ...params, applicationName })
    : NAMESPACE_PIPELINE_RUN_DETAILS_PATH.createPath(params);
};

export const getPipelineRunVulnerabilitiesPath = (
  run: PipelineRunKind,
  namespace: string,
): string => {
  const applicationName = run.metadata.labels?.[PipelineRunLabel.APPLICATION];
  const pipelineRunName = run.metadata.name;
  return applicationName
    ? PIPELINE_RUNS_VULNERABILITIES_PATH.createPath({
        workspaceName: namespace,
        applicationName,
        pipelineRunName,
      })
    : NAMESPACE_PIPELINE_RUN_VULNERABILITIES_PATH.createPath({
        workspaceName: namespace,
        pipelineRunName,
      });
};

export const getVulnerabilitiesPath = (
  roxctlScanTaskRun: TaskRunKind | undefined,
  pipelineRun: PipelineRunKind | undefined,
  namespace: string,
  showVulnerabilitiesLink: boolean,
): string | undefined => {
  if (!showVulnerabilitiesLink || !roxctlScanTaskRun) return undefined;

  if (pipelineRun) {
    return getPipelineRunVulnerabilitiesPath(pipelineRun, namespace);
  }

  const applicationName = roxctlScanTaskRun.metadata?.labels?.[PipelineRunLabel.APPLICATION];
  const pipelineRunName = roxctlScanTaskRun.metadata?.labels?.[TektonResourceLabel.pipelinerun];

  if (!pipelineRunName) return undefined;

  return applicationName
    ? PIPELINE_RUNS_VULNERABILITIES_PATH.createPath({
        workspaceName: namespace,
        applicationName,
        pipelineRunName,
      })
    : NAMESPACE_PIPELINE_RUN_VULNERABILITIES_PATH.createPath({
        workspaceName: namespace,
        pipelineRunName,
      });
};

export const getTaskRunDetailsPath = (
  task: TaskRunKind,
  namespace: string,
  parent?: PipelineRunKind,
): string | undefined => {
  const applicationName = (parent ?? task).metadata.labels?.[PipelineRunLabel.APPLICATION];
  const params = { workspaceName: namespace, taskRunName: task.metadata.name };
  if (applicationName) return TASKRUN_DETAILS_PATH.createPath({ ...params, applicationName });
  const pipelineRunName =
    parent?.metadata.name ||
    task.metadata.labels?.[TektonResourceLabel.pipelinerun] ||
    task.metadata.ownerReferences?.find((owner) => owner.kind === 'PipelineRun')?.name;
  return pipelineRunName
    ? NAMESPACE_TASK_RUN_DETAILS_PATH.createPath({ ...params, pipelineRunName })
    : undefined;
};

export const getIntegrationTestPipelineRunsPath = (
  run: PipelineRunKind | undefined,
  namespace: string,
  integrationTestName: string,
): string | undefined => {
  if (!integrationTestName || !run) return undefined;
  const groupName = run.metadata.labels?.[PipelineRunLabel.COMPONENT_GROUP];
  if (groupName) {
    return GROUP_INTEGRATION_TEST_PIPELINE_LIST_PATH.createPath({
      workspaceName: namespace,
      groupName,
      integrationTestName,
    });
  }

  const applicationName = run.metadata.labels?.[PipelineRunLabel.APPLICATION];
  if (!applicationName) return undefined;
  return INTEGRATION_TEST_PIPELINE_LIST_PATH.createPath({
    workspaceName: namespace,
    applicationName,
    integrationTestName,
  });
};

export const getGroupSnapshotPipelineRunsPath = (
  run: PipelineRunKind | undefined,
  namespace: string,
  snapshotName: string,
): string | undefined => {
  if (!snapshotName || !run) return undefined;
  const groupName = run.metadata.labels?.[PipelineRunLabel.COMPONENT_GROUP];
  if (!groupName) return undefined;
  return GROUP_SNAPSHOT_PIPELINE_RUNS_PATH.createPath({
    workspaceName: namespace,
    groupName,
    snapshotName,
  });
};

export const getPipelineRunBreadcrumbs = (
  run: PipelineRunKind,
  integrationTestName?: string,
  snapshotName?: string,
  groupNameFromQuery?: string,
  versionFromQuery?: string,
) => {
  const workspaceName = run.metadata.namespace;
  const groupLabel = run.metadata.labels?.[PipelineRunLabel.COMPONENT_GROUP];
  const componentName = getPipelineRunComponentName(run);
  const integrationTestPath = getIntegrationTestPipelineRunsPath(
    run,
    workspaceName,
    integrationTestName ?? '',
  );
  const snapshotPath = getGroupSnapshotPipelineRunsPath(run, workspaceName, snapshotName ?? '');
  const groupListPath = groupNameFromQuery
    ? GROUP_PIPELINE_RUNS_PATH.createPath({
        workspaceName,
        groupName: groupNameFromQuery,
      })
    : undefined;
  const pipelineRunsPath = integrationTestPath ?? snapshotPath ?? groupListPath;
  const groupName =
    groupNameFromQuery || ((integrationTestPath || snapshotPath) && groupLabel ? groupLabel : '');
  const parents =
    groupName && pipelineRunsPath
      ? [
          { name: 'Groups', path: GROUPS_PATH.createPath({ workspaceName }) },
          { name: groupName, path: GROUP_DETAILS_PATH.createPath({ workspaceName, groupName }) },
          { name: 'Pipeline runs', path: pipelineRunsPath },
        ]
      : componentName
        ? [
            { name: 'Components', path: COMPONENTS_PATH.createPath({ workspaceName }) },
            {
              name: componentName,
              path: COMPONENT_DETAILS_V2_PATH.createPath({ workspaceName, componentName }),
            },
            {
              name: 'Pipeline runs',
              path: versionFromQuery
                ? COMPONENT_VERSION_ACTIVITY_PATH.extend('pipelineruns').createPath({
                    workspaceName,
                    componentName,
                    versionRevision: versionFromQuery,
                  })
                : COMPONENT_ACTIVITY_V2_PATH.extend('pipelineruns').createPath({
                    workspaceName,
                    componentName,
                  }),
            },
          ]
        : undefined;
  return parents && [...parents, { name: run.metadata.name, path: getPipelineRunDetailsPath(run) }];
};
