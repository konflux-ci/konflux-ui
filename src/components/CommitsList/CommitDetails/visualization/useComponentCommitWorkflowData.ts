import * as React from 'react';
import {
  CommitWorkflowNodeModel,
  CommitWorkflowNodeType,
  NodeType,
} from '~/components/Commits/CommitDetails/visualization/commit-visualization-types';
import { addPrefixToResourceName } from '~/components/Commits/CommitDetails/visualization/commit-visualization-utils';
import { getLatestResource } from '~/components/Commits/CommitDetails/visualization/useCommitWorkflowData';
import { DEFAULT_NODE_HEIGHT } from '~/components/topology/const';
import { getLabelWidth } from '~/components/topology/utils';
import { PipelineRunLabel, PipelineRunType, runStatus } from '~/consts/pipelinerun';
import { useComponentGroups } from '~/hooks/useComponentGroups';
import { useIntegrationTestScenariosByComponentGroups } from '~/hooks/useIntegrationTestScenariosByComponentGroups';
import { useNamespace } from '~/shared/providers/Namespace';
import { Commit, PipelineRunKind } from '~/types';
import { pipelineRunStatus } from '~/utils/pipeline-utils';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { usePipelineRunsForComponentCommit } from '../usePipelineRunsForComponentCommit';

/**
 * Component-scoped twin of `useCommitWorkflowData`. Scenario nodes come from the
 * union of every ComponentGroup containing the component, so a configured
 * scenario without a run for this commit stays visible as Pending.
 */
export const useComponentCommitWorkflowData = (
  componentName: string,
  commit: Commit,
): [nodes: CommitWorkflowNodeModel[], loaded: boolean, errors: unknown[]] => {
  const namespace = useNamespace();

  const [pipelineRuns, runsLoaded, runsError] = usePipelineRunsForComponentCommit(
    namespace,
    componentName,
    commit?.sha,
    true,
  );

  const [groups, groupsLoaded, groupsError] = useComponentGroups(namespace);
  const groupNames = React.useMemo(
    () =>
      groupsLoaded
        ? groups
            .filter((group) =>
              (group.spec.components ?? []).some((component) => component.name === componentName),
            )
            .map((group) => group.metadata?.name)
        : undefined,
    [groups, groupsLoaded, componentName],
  );

  const [scenarios, scenariosLoaded, scenariosError] = useIntegrationTestScenariosByComponentGroups(
    namespace,
    groupNames,
  );

  const errors = [runsError, groupsError, scenariosError].filter((e) => !!e);
  const loaded = runsLoaded && groupsLoaded && (scenariosLoaded || !!scenariosError);
  const settled = loaded && errors.length === 0;

  const buildPipelines = React.useMemo(
    () =>
      (pipelineRuns ?? []).filter(
        (run) => getPipelineRunMetadata(run, 'pipelineType', 'konflux') === PipelineRunType.BUILD,
      ),
    [pipelineRuns],
  );
  const testPipelines = React.useMemo(
    () =>
      (pipelineRuns ?? []).filter(
        (run) => getPipelineRunMetadata(run, 'pipelineType', 'konflux') === PipelineRunType.TEST,
      ),
    [pipelineRuns],
  );

  const workflowNodes = React.useMemo((): CommitWorkflowNodeModel[] => {
    if (!settled) {
      return [];
    }

    const nodes: CommitWorkflowNodeModel[] = [];
    const commitNode: CommitWorkflowNodeModel = {
      id: 'commit',
      label: 'commit',
      type: NodeType.WORKFLOW_NODE,
      width: getLabelWidth('commit'),
      height: DEFAULT_NODE_HEIGHT,
      runAfterTasks: [],
      data: {
        status: runStatus.Succeeded,
        label: 'commit',
        workflowType: CommitWorkflowNodeType.COMMIT,
        isDisabled: false,
        resource: commit,
        componentName,
      },
    };
    nodes.push(commitNode);

    if (buildPipelines.length === 0) {
      return nodes;
    }

    const latestBuildPipeline = getLatestResource(buildPipelines);
    const buildName = `${componentName}-build`;
    const buildNode: CommitWorkflowNodeModel = {
      id: buildName,
      label: buildName,
      type: NodeType.WORKFLOW_NODE,
      width: getLabelWidth(buildName),
      height: DEFAULT_NODE_HEIGHT,
      runAfterTasks: [commitNode.id],
      data: {
        status: pipelineRunStatus(latestBuildPipeline as PipelineRunKind),
        workflowType: CommitWorkflowNodeType.BUILD,
        resource: latestBuildPipeline,
        componentName,
      },
    };
    nodes.push(buildNode);

    const appTestNodes: CommitWorkflowNodeModel[] = scenarios?.length
      ? scenarios.map((test) => {
          const testName = test.metadata?.name;
          const matchedTest = getLatestResource(
            testPipelines.filter(
              (tp) => tp.metadata?.labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO] === testName,
            ),
          );

          return {
            id: addPrefixToResourceName(componentName, testName),
            label: testName,
            type: NodeType.WORKFLOW_NODE,
            width: getLabelWidth(testName),
            height: DEFAULT_NODE_HEIGHT,
            runAfterTasks: [buildNode.id],
            data: {
              status: matchedTest
                ? pipelineRunStatus(matchedTest as PipelineRunKind)
                : runStatus.Pending,
              workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
              resource: matchedTest,
              componentName,
              groupName: test.spec?.componentGroup,
            },
          };
        })
      : [
          {
            id: `${componentName}-application-integration-test`,
            label: 'No app integration test set',
            type: NodeType.WORKFLOW_NODE,
            width: getLabelWidth('No app integration test set'),
            height: DEFAULT_NODE_HEIGHT,
            runAfterTasks: [buildNode.id],
            data: {
              status: runStatus.Pending,
              workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
              componentName,
            },
          },
        ];

    const appTestNodesWidth = appTestNodes.reduce((max, node) => Math.max(max, node.width), 0);
    appTestNodes.forEach((node) => (node.width = appTestNodesWidth));
    nodes.push(...appTestNodes);

    return nodes;
  }, [settled, buildPipelines, testPipelines, scenarios, commit, componentName]);

  return [workflowNodes, loaded, errors];
};
