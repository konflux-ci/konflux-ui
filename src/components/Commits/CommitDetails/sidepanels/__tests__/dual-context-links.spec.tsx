import '@testing-library/jest-dom';
import { ElementModel, GraphElement } from '@patternfly/react-topology';
import { screen } from '@testing-library/react';
import { runStatus } from '~/consts/pipelinerun';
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
    Link: (props) => <a href={props.to}>{props.children}</a>,
  };
});

jest.mock('~/hooks/useTaskRunsV2', () => ({
  useTaskRunsForPipelineRuns: jest.fn(),
}));

const mockUseTaskRuns = useTaskRunsForPipelineRuns as jest.Mock;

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
