import * as React from 'react';
import { usePipelineRunsForCommitV2 } from '~/hooks/usePipelineRunsForCommitV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { PipelineRunLabel, PipelineRunType, runStatus } from '../../../../consts/pipelinerun';
import { useComponents } from '../../../../hooks/useComponents';
import { useIntegrationTestScenarios } from '../../../../hooks/useIntegrationTestScenarios';
import { Commit, ComponentKind, PipelineRunKind } from '../../../../types';
import { isITSApplicableToCommit } from '../../../../utils/its-context-utils';
import { pipelineRunStatus } from '../../../../utils/pipeline-utils';
import { DEFAULT_NODE_HEIGHT } from '../../../topology/const';
import { getLabelWidth } from '../../../topology/utils';
import {
  CommitWorkflowNodeModel,
  CommitWorkflowNodeType,
  NodeType,
} from './commit-visualization-types';
import { addPrefixToResourceName } from './commit-visualization-utils';

export const getLatestResource = (resources = []) =>
  resources
    ?.sort?.(
      (a, b) =>
        new Date(b.metadata.creationTimestamp as string).getTime() -
        new Date(a.metadata.creationTimestamp as string).getTime(),
    )
    .slice(0, 1)
    .shift();

export const useCommitWorkflowData = (
  commit: Commit,
): [nodes: CommitWorkflowNodeModel[], loaded: boolean, errors: unknown[]] => {
  const namespace = useNamespace();

  const applicationName = commit?.application || '';
  const [components, componentsLoaded] = useComponents(namespace, applicationName);
  const [integrationTests, integrationTestsLoaded] = useIntegrationTestScenarios(
    namespace,
    applicationName,
  );

  // separate pipeline run calls needed for Kubearchive-side commit filtering
  const [buildPipelines, buildLoaded, buildError, buildGetNextPage, buildNextPageProps] =
    usePipelineRunsForCommitV2(
      namespace,
      applicationName,
      commit.sha,
      undefined,
      undefined,
      PipelineRunType.BUILD,
    );

  const [testPipelines, testLoaded, testError, testGetNextPage, testNextPageProps] =
    usePipelineRunsForCommitV2(
      namespace,
      applicationName,
      commit.sha,
      undefined,
      undefined,
      PipelineRunType.TEST,
    );

  React.useEffect(() => {
    if (
      buildNextPageProps.hasNextPage &&
      !buildNextPageProps.isFetchingNextPage &&
      buildLoaded &&
      !buildError &&
      buildGetNextPage
    ) {
      buildGetNextPage();
    }
  }, [
    buildNextPageProps.hasNextPage,
    buildNextPageProps.isFetchingNextPage,
    buildLoaded,
    buildGetNextPage,
    buildError,
  ]);

  React.useEffect(() => {
    if (
      testNextPageProps.hasNextPage &&
      !testNextPageProps.isFetchingNextPage &&
      testLoaded &&
      !testError &&
      testGetNextPage
    ) {
      testGetNextPage();
    }
  }, [
    testNextPageProps.hasNextPage,
    testNextPageProps.isFetchingNextPage,
    testLoaded,
    testGetNextPage,
    testError,
  ]);

  const allResourcesLoaded: boolean =
    componentsLoaded &&
    integrationTestsLoaded &&
    buildLoaded &&
    !buildNextPageProps.isFetchingNextPage &&
    !buildNextPageProps.hasNextPage &&
    testLoaded &&
    !testNextPageProps.isFetchingNextPage &&
    !testNextPageProps.hasNextPage;
  const allErrors = [buildError, testError].filter((e) => !!e);

  const commitComponents = React.useMemo(
    () =>
      buildPipelines.map((bp) => bp.metadata.labels[PipelineRunLabel.COMPONENT]).filter((n) => n),
    [buildPipelines],
  );

  const workflowNodes: CommitWorkflowNodeModel[] = React.useMemo(() => {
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
        application: commit.application,
      },
    };
    nodes.push(commitNode);

    components.forEach((component: ComponentKind) => {
      const {
        metadata: { name: compName },
      } = component;

      if (!commitComponents.includes(compName) || !allResourcesLoaded || allErrors.length > 0) {
        return;
      }

      const latestBuildPipeline: PipelineRunKind = getLatestResource(
        buildPipelines.filter(
          (bp: PipelineRunKind) => bp.metadata?.labels[PipelineRunLabel.COMPONENT] === compName,
        ),
      );

      const name = component.metadata.name;

      const buildName = `${name}-build`;
      const buildNode: CommitWorkflowNodeModel = {
        id: buildName,
        label: buildName,
        type: NodeType.WORKFLOW_NODE,
        width: getLabelWidth(buildName),
        height: DEFAULT_NODE_HEIGHT,
        runAfterTasks: [commitNode.id],
        data: {
          status: pipelineRunStatus(latestBuildPipeline),
          workflowType: CommitWorkflowNodeType.BUILD,
          resource: latestBuildPipeline,
          application: commit.application,
        },
      };
      nodes.push(buildNode);

      const integrationTestPipelines = testPipelines.filter(
        (tp) => tp.metadata?.labels[PipelineRunLabel.COMPONENT] === compName,
      );

      const appTestNodes: CommitWorkflowNodeModel[] = integrationTests.length
        ? integrationTests.map((test) => {
            const testName = test.metadata.name;
            const matchedTest = getLatestResource(
              integrationTestPipelines.filter(
                (tp) =>
                  tp.metadata.labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO] ===
                  test.metadata.name,
              ),
            );

            const testStatus = matchedTest
              ? pipelineRunStatus(matchedTest as PipelineRunKind)
              : isITSApplicableToCommit(test, commit)
                ? runStatus.Pending
                : runStatus.Skipped;

            const testNode: CommitWorkflowNodeModel = {
              id: addPrefixToResourceName(compName, testName),
              label: testName,
              type: NodeType.WORKFLOW_NODE,
              width: getLabelWidth(testName),
              height: DEFAULT_NODE_HEIGHT,
              runAfterTasks: [buildNode.id],
              data: {
                status: testStatus,
                workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
                resource: matchedTest,
                application: commit.application,
              },
            };
            return testNode;
          })
        : [
            {
              id: `${name}-application-integration-test`,
              label: 'No app integration test set',
              type: NodeType.WORKFLOW_NODE,
              width: getLabelWidth('No app integration test set'),
              height: DEFAULT_NODE_HEIGHT,
              runAfterTasks: [buildNode.id],
              data: {
                status: runStatus.Pending,
                workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
                application: commit.application,
              },
            },
          ];
      nodes.push(...appTestNodes);
      const appTestNodesWidth = appTestNodes.reduce((max, node) => Math.max(max, node.width), 0);
      appTestNodes.forEach((n) => (n.width = appTestNodesWidth));
    });

    return nodes;
  }, [
    commit,
    components,
    commitComponents,
    allResourcesLoaded,
    allErrors.length,
    buildPipelines,
    testPipelines,
    integrationTests,
  ]);

  if (!allResourcesLoaded || workflowNodes.length === 0 || allErrors.length > 0) {
    return [[], allResourcesLoaded, allErrors];
  }

  return [workflowNodes, allResourcesLoaded, allErrors];
};
