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
    usePipelineRunsForComponentCommitMock.mockReturnValue([[buildRun], true, undefined]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('queries every page by component and commit without an application', () => {
    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="abc123" />,
    );

    expect(usePipelineRunsForComponentCommitMock).toHaveBeenCalledWith(
      'test-ns',
      'my-component',
      'abc123',
      true,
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

  it('shows a spinner until every page is fetched', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([[], false, undefined]);

    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="abc123" />,
    );

    expect(screen.getByTestId('spinner')).toBeInTheDocument();
  });

  it('hides the source action when the commit has no source URL', () => {
    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="abc123" />,
    );

    expect(screen.queryByTestId('details__actions')).not.toBeInTheDocument();
  });

  it('shows the source action when the commit has a source URL', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([
      [
        {
          ...buildRun,
          metadata: {
            ...buildRun.metadata,
            annotations: {
              ...buildRun.metadata.annotations,
              'build.appstudio.openshift.io/repo': 'https://github.com/org/repo',
            },
          },
        },
      ],
      true,
      undefined,
    ]);

    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="abc123" />,
    );

    expect(screen.getByTestId('details__actions')).toBeInTheDocument();
  });

  it('returns 404 when the commit is missing', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([[], true, undefined]);

    renderWithQueryClientAndRouter(
      <CommitDetailsView componentName="my-component" commitName="missing" />,
    );

    expect(screen.getByText('404: Page not found')).toBeInTheDocument();
  });
});
