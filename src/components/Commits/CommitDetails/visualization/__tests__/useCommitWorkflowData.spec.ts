import { renderHook } from '@testing-library/react';
import { PipelineRunLabel, PipelineRunType, runStatus } from '~/consts/pipelinerun';
import { useComponents } from '~/hooks/useComponents';
import { useIntegrationTestScenarios } from '~/hooks/useIntegrationTestScenarios';
import { usePipelineRunsForCommitV2 } from '~/hooks/usePipelineRunsForCommitV2';
import { Commit } from '~/types';
import { IntegrationTestScenarioKind } from '~/types/coreBuildService';
import { CommitWorkflowNodeType } from '../commit-visualization-types';
import { useCommitWorkflowData } from '../useCommitWorkflowData';

jest.mock('~/hooks/usePipelineRunsForCommitV2', () => ({
  usePipelineRunsForCommitV2: jest.fn(),
}));
jest.mock('~/hooks/useComponents', () => ({
  useComponents: jest.fn(),
}));
jest.mock('~/hooks/useIntegrationTestScenarios', () => ({
  useIntegrationTestScenarios: jest.fn(),
}));
jest.mock('~/shared/providers/Namespace', () => ({
  useNamespace: jest.fn(() => 'test-ns'),
}));

const mockUsePipelineRuns = usePipelineRunsForCommitV2 as jest.Mock;
const mockUseComponents = useComponents as jest.Mock;
const mockUseIntegrationTests = useIntegrationTestScenarios as jest.Mock;

const createCommit = (isPullRequest: boolean): Commit => ({
  metadata: { uid: 'sha-123', name: 'sha-123' },
  sha: 'sha-123',
  shaURL: 'https://github.com/test/test/commit/sha-123',
  components: ['test-comp'],
  user: 'test-user',
  branch: 'main',
  pipelineRuns: [],
  application: 'test-app',
  isPullRequest,
  repoName: 'test',
  repoURL: 'https://github.com/test/test',
  repoOrg: 'test',
  gitProvider: 'github',
  creationTime: '2024-01-01T00:00:00Z',
  shaTitle: 'Test commit',
});

const createBuildPipeline = (componentName: string) => ({
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: `${componentName}-build-plr`,
    namespace: 'test-ns',
    creationTimestamp: '2024-01-01T00:00:00Z',
    labels: {
      [PipelineRunLabel.COMPONENT]: componentName,
      [PipelineRunLabel.APPLICATION]: 'test-app',
      'pipelines.appstudio.openshift.io/type': 'build',
    },
  },
  status: { conditions: [{ type: 'Succeeded', status: 'True' }] },
});

const createTestPipeline = (componentName: string, scenarioName: string) => ({
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: `${componentName}-${scenarioName}-plr`,
    namespace: 'test-ns',
    creationTimestamp: '2024-01-01T00:01:00Z',
    labels: {
      [PipelineRunLabel.COMPONENT]: componentName,
      [PipelineRunLabel.APPLICATION]: 'test-app',
      [PipelineRunLabel.TEST_SERVICE_SCENARIO]: scenarioName,
      'pipelines.appstudio.openshift.io/type': 'test',
    },
  },
  status: { conditions: [{ type: 'Succeeded', status: 'True' }] },
});

const createITS = (
  name: string,
  contextNames: string[],
): IntegrationTestScenarioKind =>
  ({
    apiVersion: 'appstudio.redhat.com/v1alpha1',
    kind: 'IntegrationTestScenario',
    metadata: {
      name,
      namespace: 'test-ns',
      creationTimestamp: '2024-01-01T00:00:00Z',
    },
    spec: {
      application: 'test-app',
      contexts: contextNames.map((n) => ({ name: n, description: '' })),
    },
  }) as IntegrationTestScenarioKind;

const createComponent = (name: string) => ({
  apiVersion: 'appstudio.redhat.com/v1alpha1',
  kind: 'Component',
  metadata: { name, namespace: 'test-ns' },
  spec: { application: 'test-app', componentName: name },
});

const paginationProps = { isFetchingNextPage: false, hasNextPage: false };

describe('useCommitWorkflowData', () => {
  const componentName = 'test-comp';
  const buildPipeline = createBuildPipeline(componentName);

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should show Skipped for a push-only ITS on a pull_request commit', () => {
    const pushOnlyITS = createITS('push-only-test', ['push', 'group']);
    const prCommit = createCommit(true);

    mockUseComponents.mockReturnValue([[createComponent(componentName)], true]);
    mockUseIntegrationTests.mockReturnValue([[pushOnlyITS], true]);
    mockUsePipelineRuns.mockImplementation(
      (_ns, _app, _sha, _limit, _filter, plrType) => {
        if (plrType === PipelineRunType.BUILD) {
          return [[buildPipeline], true, undefined, jest.fn(), paginationProps];
        }
        return [[], true, undefined, jest.fn(), paginationProps];
      },
    );

    const { result } = renderHook(() => useCommitWorkflowData(prCommit));
    const [nodes, loaded] = result.current;

    expect(loaded).toBe(true);
    const testNode = nodes.find(
      (n) => n.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNode).toBeDefined();
    expect(testNode.data.status).toBe(runStatus.Skipped);
  });

  it('should show Pending for an applicable ITS with no PipelineRun yet', () => {
    const prITS = createITS('pr-test', ['pull_request']);
    const prCommit = createCommit(true);

    mockUseComponents.mockReturnValue([[createComponent(componentName)], true]);
    mockUseIntegrationTests.mockReturnValue([[prITS], true]);
    mockUsePipelineRuns.mockImplementation(
      (_ns, _app, _sha, _limit, _filter, plrType) => {
        if (plrType === PipelineRunType.BUILD) {
          return [[buildPipeline], true, undefined, jest.fn(), paginationProps];
        }
        return [[], true, undefined, jest.fn(), paginationProps];
      },
    );

    const { result } = renderHook(() => useCommitWorkflowData(prCommit));
    const [nodes, loaded] = result.current;

    expect(loaded).toBe(true);
    const testNode = nodes.find(
      (n) => n.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNode).toBeDefined();
    expect(testNode.data.status).toBe(runStatus.Pending);
  });

  it('should show Succeeded for an ITS with a matching successful PipelineRun', () => {
    const prITS = createITS('pr-test', ['pull_request']);
    const prCommit = createCommit(true);
    const testPipeline = createTestPipeline(componentName, 'pr-test');

    mockUseComponents.mockReturnValue([[createComponent(componentName)], true]);
    mockUseIntegrationTests.mockReturnValue([[prITS], true]);
    mockUsePipelineRuns.mockImplementation(
      (_ns, _app, _sha, _limit, _filter, plrType) => {
        if (plrType === PipelineRunType.BUILD) {
          return [[buildPipeline], true, undefined, jest.fn(), paginationProps];
        }
        return [[testPipeline], true, undefined, jest.fn(), paginationProps];
      },
    );

    const { result } = renderHook(() => useCommitWorkflowData(prCommit));
    const [nodes, loaded] = result.current;

    expect(loaded).toBe(true);
    const testNode = nodes.find(
      (n) => n.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNode).toBeDefined();
    expect(testNode.data.status).toBe(runStatus.Succeeded);
  });

  it('should show Skipped for a pull_request-only ITS on a push commit', () => {
    const prOnlyITS = createITS('pr-only-test', ['pull_request']);
    const pushCommit = createCommit(false);

    mockUseComponents.mockReturnValue([[createComponent(componentName)], true]);
    mockUseIntegrationTests.mockReturnValue([[prOnlyITS], true]);
    mockUsePipelineRuns.mockImplementation(
      (_ns, _app, _sha, _limit, _filter, plrType) => {
        if (plrType === PipelineRunType.BUILD) {
          return [[buildPipeline], true, undefined, jest.fn(), paginationProps];
        }
        return [[], true, undefined, jest.fn(), paginationProps];
      },
    );

    const { result } = renderHook(() => useCommitWorkflowData(pushCommit));
    const [nodes, loaded] = result.current;

    expect(loaded).toBe(true);
    const testNode = nodes.find(
      (n) => n.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNode).toBeDefined();
    expect(testNode.data.status).toBe(runStatus.Skipped);
  });

  it('should show Pending for an application-context ITS with no PipelineRun', () => {
    const appITS = createITS('app-test', ['application']);
    const prCommit = createCommit(true);

    mockUseComponents.mockReturnValue([[createComponent(componentName)], true]);
    mockUseIntegrationTests.mockReturnValue([[appITS], true]);
    mockUsePipelineRuns.mockImplementation(
      (_ns, _app, _sha, _limit, _filter, plrType) => {
        if (plrType === PipelineRunType.BUILD) {
          return [[buildPipeline], true, undefined, jest.fn(), paginationProps];
        }
        return [[], true, undefined, jest.fn(), paginationProps];
      },
    );

    const { result } = renderHook(() => useCommitWorkflowData(prCommit));
    const [nodes, loaded] = result.current;

    expect(loaded).toBe(true);
    const testNode = nodes.find(
      (n) => n.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNode).toBeDefined();
    expect(testNode.data.status).toBe(runStatus.Pending);
  });

  it('should show Skipped for a disabled-context ITS', () => {
    const disabledITS = createITS('disabled-test', ['disabled']);
    const prCommit = createCommit(true);

    mockUseComponents.mockReturnValue([[createComponent(componentName)], true]);
    mockUseIntegrationTests.mockReturnValue([[disabledITS], true]);
    mockUsePipelineRuns.mockImplementation(
      (_ns, _app, _sha, _limit, _filter, plrType) => {
        if (plrType === PipelineRunType.BUILD) {
          return [[buildPipeline], true, undefined, jest.fn(), paginationProps];
        }
        return [[], true, undefined, jest.fn(), paginationProps];
      },
    );

    const { result } = renderHook(() => useCommitWorkflowData(prCommit));
    const [nodes, loaded] = result.current;

    expect(loaded).toBe(true);
    const testNode = nodes.find(
      (n) => n.data.workflowType === CommitWorkflowNodeType.APPLICATION_TEST,
    );
    expect(testNode).toBeDefined();
    expect(testNode.data.status).toBe(runStatus.Skipped);
  });
});
