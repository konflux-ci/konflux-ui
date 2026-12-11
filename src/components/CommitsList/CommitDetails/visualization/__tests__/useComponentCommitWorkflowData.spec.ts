import { renderHook } from '@testing-library/react';
import { PipelineRunType, runStatus } from '~/consts/pipelinerun';
import { useComponentGroups } from '~/hooks/useComponentGroups';
import { useIntegrationTestScenariosByComponentGroups } from '~/hooks/useIntegrationTestScenariosByComponentGroups';
import { Commit, ComponentGroupKind, PipelineRunKind } from '~/types';
import { IntegrationTestScenarioKind } from '~/types/coreBuildService';
import { mockUseNamespaceHook } from '~/unit-test-utils/mock-namespace';
import {
  CommitWorkflowNodeType,
  NodeType,
} from '../../../../Commits/CommitDetails/visualization/commit-visualization-types';
import { usePipelineRunsForComponentCommit } from '../../usePipelineRunsForComponentCommit';
import { useComponentCommitWorkflowData } from '../useComponentCommitWorkflowData';

jest.mock('~/hooks/useComponentGroups', () => ({
  useComponentGroups: jest.fn(),
}));
jest.mock('~/hooks/useIntegrationTestScenariosByComponentGroups', () => ({
  useIntegrationTestScenariosByComponentGroups: jest.fn(),
}));
jest.mock('../../usePipelineRunsForComponentCommit', () => ({
  usePipelineRunsForComponentCommit: jest.fn(),
}));

const useComponentGroupsMock = useComponentGroups as jest.Mock;
const useScenariosMock = useIntegrationTestScenariosByComponentGroups as jest.Mock;
const useRunsMock = usePipelineRunsForComponentCommit as jest.Mock;

mockUseNamespaceHook('test-ns');

const commit = { sha: 'abc123', shaTitle: 'a commit', components: ['my-component'] } as Commit;

const buildRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'my-component-build',
    creationTimestamp: '2026-01-02T00:00:00Z',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
      'pipelines.konflux-ci.dev/type': PipelineRunType.BUILD,
    },
  },
} as unknown as PipelineRunKind;

const testRun = (scenario: string, succeeded = true): PipelineRunKind =>
  ({
    apiVersion: 'tekton.dev/v1',
    kind: 'PipelineRun',
    metadata: {
      name: `test-${scenario}`,
      creationTimestamp: '2026-01-02T00:00:01Z',
      labels: {
        'pipelines.konflux-ci.dev/type': PipelineRunType.TEST,
        'test.appstudio.openshift.io/scenario': scenario,
      },
    },
    status: { conditions: [{ type: 'Succeeded', status: succeeded ? 'True' : 'False' }] },
  }) as unknown as PipelineRunKind;

const group = (name: string, memberNames: string[]): ComponentGroupKind =>
  ({
    apiVersion: 'appstudio.redhat.com/v1beta2',
    kind: 'ComponentGroup',
    metadata: { name, namespace: 'test-ns' },
    spec: { components: memberNames.map((memberName) => ({ name: memberName })) },
  }) as ComponentGroupKind;

const scenario = (name: string, groupName: string): IntegrationTestScenarioKind =>
  ({
    apiVersion: 'appstudio.redhat.com/v1beta1',
    kind: 'IntegrationTestScenario',
    metadata: { name, namespace: 'test-ns' },
    spec: { componentGroup: groupName },
  }) as IntegrationTestScenarioKind;

// jsdom has no canvas — silence the not-implemented errors from getLabelWidth
beforeAll(() => {
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

describe('useComponentCommitWorkflowData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useComponentGroupsMock.mockReturnValue([[], false, null]);
    useScenariosMock.mockReturnValue([[], true, null]);
    useRunsMock.mockReturnValue([[], true, null]);
  });

  it('reports loading until runs, groups, and scenarios are all settled', () => {
    useComponentGroupsMock.mockReturnValue([[], true, null]);
    useScenariosMock.mockReturnValue([[], true, null]);
    useRunsMock.mockReturnValue([[], false, null]);

    const { result } = renderHook(() => useComponentCommitWorkflowData('my-component', commit));
    expect(result.current).toEqual([[], false, []]);

    useRunsMock.mockReturnValue([[buildRun], true, null]);
    useComponentGroupsMock.mockReturnValue([[group('g1', ['my-component'])], false, null]);
    const { result: result2 } = renderHook(() =>
      useComponentCommitWorkflowData('my-component', commit),
    );
    expect(result2.current[1]).toBe(false);
  });

  it('builds commit, build, matched, and pending test nodes from the runs', () => {
    useRunsMock.mockReturnValue([[buildRun, testRun('s1')], true, null]);
    useComponentGroupsMock.mockReturnValue([[group('g1', ['my-component'])], true, null]);
    useScenariosMock.mockReturnValue([[scenario('s1', 'g1'), scenario('s2', 'g1')], true, null]);

    const { result } = renderHook(() => useComponentCommitWorkflowData('my-component', commit));

    const [nodes, loaded, errors] = result.current;
    expect(loaded).toBe(true);
    expect(errors).toEqual([]);
    expect(nodes).toHaveLength(4);

    const [commitNode, buildNode, matchedNode, pendingNode] = nodes;
    expect(commitNode.data.workflowType).toBe(CommitWorkflowNodeType.COMMIT);
    expect(buildNode.data.workflowType).toBe(CommitWorkflowNodeType.BUILD);
    expect(buildNode.id).toBe('my-component-build');
    expect(matchedNode.data.workflowType).toBe(CommitWorkflowNodeType.APPLICATION_TEST);
    expect(matchedNode.id).toBe('my-component--s1');
    expect(matchedNode.data.status).toBe(runStatus.Succeeded);
    // configured scenario with no run for this commit stays visible as Pending
    expect(pendingNode.id).toBe('my-component--s2');
    expect(pendingNode.data.status).toBe(runStatus.Pending);
  });

  it('unions scenarios across all groups containing the component', () => {
    useRunsMock.mockReturnValue([[buildRun], true, null]);
    useComponentGroupsMock.mockReturnValue([
      [group('g1', ['my-component']), group('g2', ['other', 'my-component'])],
      true,
      null,
    ]);
    // the union hook returns scenarios from both groups; the data hook consumes it as-is
    useScenariosMock.mockReturnValue([[scenario('s1', 'g1'), scenario('s2', 'g2')], true, null]);

    const { result } = renderHook(() => useComponentCommitWorkflowData('my-component', commit));

    // the union must be fed by the groups that actually contain the component
    expect(useScenariosMock).toHaveBeenCalledWith('test-ns', ['g1', 'g2']);
    const testNodes = result.current[0].filter(
      (node) => node.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNodes.map((node) => node.id)).toEqual(['my-component--s1', 'my-component--s2']);
  });

  it('shows the no-app-integration-test fallback when the component is in no group', () => {
    useRunsMock.mockReturnValue([[buildRun], true, null]);
    useComponentGroupsMock.mockReturnValue([[group('g1', ['other-component'])], true, null]);
    useScenariosMock.mockReturnValue([[], true, null]);

    const { result } = renderHook(() => useComponentCommitWorkflowData('my-component', commit));

    // no containing group → empty group set handed to the scenario union
    expect(useScenariosMock).toHaveBeenCalledWith('test-ns', []);
    const testNodes = result.current[0].filter(
      (node) => node.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNodes).toHaveLength(1);
    expect(testNodes[0].label).toBe('No app integration test set');
    expect(testNodes[0].data.status).toBe(runStatus.Pending);
  });

  it('collects errors from runs, groups, and scenarios', () => {
    const runError = new Error('runs failed');
    useRunsMock.mockReturnValue([[], true, runError]);
    useComponentGroupsMock.mockReturnValue([[], true, null]);
    useScenariosMock.mockReturnValue([[], true, null]);

    const { result } = renderHook(() => useComponentCommitWorkflowData('my-component', commit));
    expect(result.current[2]).toEqual([runError]);
  });

  it('reports loaded with errors so the error state can render', () => {
    const runError = new Error('runs failed');
    useRunsMock.mockReturnValue([[], true, runError]);
    useComponentGroupsMock.mockReturnValue([[], true, null]);
    useScenariosMock.mockReturnValue([[], true, null]);

    const { result } = renderHook(() => useComponentCommitWorkflowData('my-component', commit));
    expect(result.current).toEqual([[], true, [runError]]);
  });

  it('carries componentName on every node', () => {
    useRunsMock.mockReturnValue([[buildRun, testRun('s1')], true, null]);
    useComponentGroupsMock.mockReturnValue([[group('g1', ['my-component'])], true, null]);
    useScenariosMock.mockReturnValue([[scenario('s1', 'g1')], true, null]);

    const { result } = renderHook(() => useComponentCommitWorkflowData('my-component', commit));

    expect(result.current[0].every((node) => node.data.componentName === 'my-component')).toBe(
      true,
    );
    expect(result.current[0].every((node) => node.type === NodeType.WORKFLOW_NODE)).toBe(true);
  });
});
