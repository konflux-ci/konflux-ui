import '@testing-library/jest-dom';
import { useParams } from 'react-router-dom';
import { ElementModel, GraphElement } from '@patternfly/react-topology';
import { screen } from '@testing-library/react';
import { usePipelineRunsForComponentCommit } from '~/components/CommitsList/CommitDetails/usePipelineRunsForComponentCommit';
import { PipelineRunLabel, runStatus } from '~/consts/pipelinerun';
import { useTaskRunsForPipelineRuns } from '~/hooks/useTaskRunsV2';
import { Commit, PipelineRunKind } from '~/types';
import { renderWithQueryClient, mockUseNamespaceHook } from '~/unit-test-utils';
import {
  CommitWorkflowNodeModelData,
  CommitWorkflowNodeType,
} from '../../visualization/commit-visualization-types';
import BuildSidePanel from '../BuildSidePanel';
import CommitSidePanel from '../CommitSidePanel';
import IntegrationTestSidePanel from '../IntegrationTestSidePanel';

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    Link: ({ to, children, ...props }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
    useParams: jest.fn(() => ({})),
  };
});

jest.mock('~/hooks/useTaskRunsV2', () => ({
  useTaskRunsForPipelineRuns: jest.fn(),
}));

jest.mock('~/components/CommitsList/CommitDetails/usePipelineRunsForComponentCommit', () => ({
  usePipelineRunsForComponentCommit: jest.fn(),
}));

const mockUseTaskRuns = useTaskRunsForPipelineRuns as jest.Mock;
const mockUseParams = jest.mocked(useParams);
const mockUseComponentCommitRuns = jest.mocked(usePipelineRunsForComponentCommit);

mockUseNamespaceHook('test-ns');

const konfluxRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'konflux-run',
    namespace: 'test-ns',
    creationTimestamp: '2026-01-02T00:00:00Z',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
      'pipelines.konflux-ci.dev/type': 'build',
    },
  },
  spec: {},
} as unknown as PipelineRunKind;

const legacyRun = {
  apiVersion: 'tekton.dev/v1beta1',
  kind: 'PipelineRun',
  metadata: {
    name: 'legacy-run',
    namespace: 'test-ns',
    creationTimestamp: '2026-01-01T00:00:00Z',
    labels: {
      'appstudio.openshift.io/application': 'my-app',
      'appstudio.openshift.io/component': 'my-component',
    },
  },
  spec: {},
} as unknown as PipelineRunKind;

const konfluxCommit = {
  sha: 'abc123',
  shaTitle: 'a commit',
  components: ['my-component'],
} as Commit;

const scenarioRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'scenario-run',
    namespace: 'test-ns',
    creationTimestamp: '2026-01-02T00:00:00Z',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
      'pipelines.konflux-ci.dev/type': 'test',
      [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 's1',
    },
  },
  spec: {},
  status: {
    conditions: [{ type: 'Succeeded', status: 'True' }],
  },
} as unknown as PipelineRunKind;

const succeededComponentTestRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'component-test-run',
    namespace: 'test-ns',
    creationTimestamp: '2026-01-03T00:00:00Z',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
      'pipelines.konflux-ci.dev/type': 'test',
      [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 's1',
    },
  },
  spec: {},
  status: {
    conditions: [{ type: 'Succeeded', status: 'True' }],
  },
} as unknown as PipelineRunKind;

const componentBuildRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'component-build-run',
    namespace: 'test-ns',
    creationTimestamp: '2026-01-03T00:00:00Z',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
      'pipelines.konflux-ci.dev/type': 'build',
      [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 's1',
    },
  },
  spec: {},
  status: {
    conditions: [{ type: 'Succeeded', status: 'True' }],
  },
} as unknown as PipelineRunKind;

const legacyCommit = {
  sha: 'abc123',
  shaTitle: 'a commit',
  components: ['my-component'],
  application: 'my-app',
} as Commit;

const workflowNode = (data: CommitWorkflowNodeModelData) =>
  ({
    getData: jest.fn(() => data),
    getLabel: jest.fn(() => 's1'),
  }) as unknown as GraphElement<ElementModel, CommitWorkflowNodeModelData>;

beforeEach(() => {
  jest.clearAllMocks();
  mockUseTaskRuns.mockReturnValue([[], true, null]);
  mockUseParams.mockReturnValue({});
  mockUseComponentCommitRuns.mockReturnValue([[], true, null]);
});

describe('BuildSidePanel links', () => {
  it('links to component-scoped routes in the component context', () => {
    renderWithQueryClient(
      <BuildSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.BUILD,
          status: runStatus.Succeeded,
          componentName: 'my-component',
          resource: konfluxRun,
        })}
        onClose={jest.fn()}
      />,
    );
    // PLR details + logs route through the namespace path (no application label)
    expect(screen.getByRole('link', { name: 'konflux-run' })).toHaveAttribute(
      'href',
      '/ns/test-ns/pipelineruns/konflux-run',
    );
    expect(screen.getByRole('link', { name: 'View logs' })).toHaveAttribute(
      'href',
      '/ns/test-ns/pipelineruns/konflux-run/logs',
    );
    // component link uses the V2 component details route
    expect(screen.getByRole('link', { name: 'my-component' })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/my-component',
    );
  });

  it('keeps the application links in the application context', () => {
    renderWithQueryClient(
      <BuildSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.BUILD,
          status: runStatus.Succeeded,
          application: 'my-app',
          resource: legacyRun,
        })}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 'legacy-run' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/my-app/pipelineruns/legacy-run',
    );
    expect(screen.getByRole('link', { name: 'View logs' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/my-app/pipelineruns/legacy-run/logs',
    );
  });
});

describe('CommitSidePanel links', () => {
  it('links to the component details V2 route in the component context', () => {
    renderWithQueryClient(
      <CommitSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.COMMIT,
          status: runStatus.Succeeded,
          componentName: 'my-component',
          resource: konfluxCommit,
        })}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 'my-component' })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/my-component',
    );
  });

  it('keeps the application component links in the application context', () => {
    renderWithQueryClient(
      <CommitSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.COMMIT,
          status: runStatus.Succeeded,
          application: 'my-app',
          resource: legacyCommit,
        })}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 'my-component' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/my-app/components/my-component',
    );
  });
});

describe('IntegrationTestSidePanel links', () => {
  it('links to the group integration-test route in the component context', () => {
    renderWithQueryClient(
      <IntegrationTestSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
          status: runStatus.Succeeded,
          componentName: 'my-component',
          groupName: 'my-group',
          resource: konfluxRun,
        })}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 's1' })).toHaveAttribute(
      'href',
      '/ns/test-ns/groups/my-group/integrationtests/s1',
    );
  });

  it('shows the component link in the component context', () => {
    renderWithQueryClient(
      <IntegrationTestSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
          status: runStatus.Succeeded,
          componentName: 'my-component',
          groupName: 'my-group',
          resource: konfluxRun,
        })}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 'my-component' })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/my-component',
    );
  });

  it('renders the test-run history for the scenario in the component context', () => {
    mockUseParams.mockReturnValue({ commitName: 'abc123' });
    mockUseComponentCommitRuns.mockReturnValue([
      [succeededComponentTestRun, componentBuildRun],
      true,
      null,
    ]);

    renderWithQueryClient(
      <IntegrationTestSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
          status: runStatus.Succeeded,
          componentName: 'my-component',
          groupName: 'my-group',
          resource: scenarioRun,
        })}
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText('Test pipeline runs')).toBeInTheDocument();
    // only the TEST run of scenario s1 is listed, linked to the namespace path
    expect(screen.getByRole('link', { name: 'component-test-run, Succeeded' })).toHaveAttribute(
      'href',
      '/ns/test-ns/pipelineruns/component-test-run',
    );
    // the BUILD run of the same commit is not part of the scenario history
    expect(screen.queryByText('component-build-run')).toBeNull();
  });

  it('keeps the application integration-test links in the application context', () => {
    renderWithQueryClient(
      <IntegrationTestSidePanel
        workflowNode={workflowNode({
          workflowType: CommitWorkflowNodeType.APPLICATION_TEST,
          status: runStatus.Succeeded,
          application: 'my-app',
          resource: legacyRun,
        })}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 's1' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/my-app/integrationtests/s1',
    );
  });
});
