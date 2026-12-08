import { screen } from '@testing-library/react';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { mockUseNamespaceHook, renderWithQueryClientAndRouter } from '~/unit-test-utils';
import CommitDetailsView from '../CommitDetailsView';
import { usePipelineRunsForComponentCommit } from '../usePipelineRunsForComponentCommit';

jest.mock('~/hooks/useComponentsV2', () => ({ useComponentV2: jest.fn() }));
jest.mock('../usePipelineRunsForComponentCommit', () => ({
  usePipelineRunsForComponentCommit: jest.fn(),
}));

const useComponentV2Mock = useComponentV2 as jest.Mock;
const usePipelineRunsForComponentCommitMock = usePipelineRunsForComponentCommit as jest.Mock;
mockUseNamespaceHook('test-ns');

const component = {
  metadata: {
    name: 'my-component',
    namespace: 'test-ns',
    creationTimestamp: '2024-01-01T00:00:00Z',
  },
};

const buildRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'build-run',
    namespace: 'test-ns',
    uid: 'build-uid',
    creationTimestamp: '2024-02-01T00:00:00Z',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
      'pipelines.konflux-ci.dev/type': 'build',
      'pipelinesascode.tekton.dev/sha': 'abc123',
    },
    annotations: {
      'build.konflux-ci.dev/version': 'main',
      'pipelinesascode.tekton.dev/sha-title': 'Add feature',
      'build.appstudio.redhat.com/target_branch': 'main',
      'pipelinesascode.tekton.dev/sender': 'dev',
    },
  },
  spec: {},
  status: {
    pipelineSpec: { tasks: [] },
    conditions: [{ type: 'Succeeded', status: 'True', reason: 'Completed' }],
    startTime: '2024-02-01T00:01:00Z',
  },
};

describe('CommitDetailsView', () => {
  beforeEach(() => {
    useComponentV2Mock.mockReturnValue([component, true, undefined]);
    usePipelineRunsForComponentCommitMock.mockReturnValue([
      [buildRun],
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('queries by component and commit without an application', () => {
    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="abc123" />,
    );

    expect(usePipelineRunsForComponentCommitMock).toHaveBeenCalledWith(
      'test-ns',
      'my-component',
      'abc123',
    );
  });

  it('renders component-scoped breadcrumbs and tabs', () => {
    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="abc123" />,
    );

    expect(screen.getByText('Components')).toBeInTheDocument();
    expect(screen.getByText('my-component')).toBeInTheDocument();
    expect(screen.getByText('Activity')).toBeInTheDocument();
    expect(screen.getByText('Latest commits')).toBeInTheDocument();
    expect(screen.getByText('abc123'.slice(0, 7))).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Details' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Pipeline runs' })).toBeInTheDocument();
  });

  it('returns 404 when the commit is missing', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([
      [],
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);

    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="missing" />,
    );

    expect(screen.getByText('404: Page not found')).toBeInTheDocument();
  });
});
