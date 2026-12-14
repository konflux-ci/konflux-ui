import { screen } from '@testing-library/react';
import {
  createUseParamsMock,
  mockUseNamespaceHook,
  renderWithQueryClientAndRouter,
} from '~/unit-test-utils';
import { usePipelineRunsForComponentCommit } from '../../usePipelineRunsForComponentCommit';
import { useComponentCommitWorkflowData } from '../../visualization/useComponentCommitWorkflowData';
import CommitOverviewTab from '../CommitOverviewTab';

jest.mock('../../visualization/useComponentCommitWorkflowData', () => ({
  useComponentCommitWorkflowData: jest.fn(),
}));
jest.mock('../../usePipelineRunsForComponentCommit', () => ({
  usePipelineRunsForComponentCommit: jest.fn(),
}));

const usePipelineRunsForComponentCommitMock = usePipelineRunsForComponentCommit as jest.Mock;
const useParamsMock = createUseParamsMock({
  componentName: 'my-component',
  commitName: 'abc123',
});
mockUseNamespaceHook('test-ns');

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
      'pipelinesascode.tekton.dev/sha-title': 'Add feature',
      'pipelinesascode.tekton.dev/sender': 'dev',
    },
  },
  spec: {},
  status: {
    pipelineSpec: { tasks: [] },
    conditions: [{ type: 'Succeeded', status: 'True', reason: 'Completed' }],
  },
};

const useWorkflowDataMock = useComponentCommitWorkflowData as jest.Mock;

describe('CommitOverviewTab', () => {
  beforeEach(() => {
    (window.SVGElement as { prototype: { getBBox?: unknown } }).prototype.getBBox = () => ({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    (HTMLCanvasElement as { prototype: { getContext?: unknown } }).prototype.getContext = () =>
      null;
    useWorkflowDataMock.mockReturnValue([[], false, []]);
  });

  beforeEach(() => {
    useParamsMock.mockReturnValue({ componentName: 'my-component', commitName: 'abc123' });
    usePipelineRunsForComponentCommitMock.mockReturnValue([[buildRun], true, undefined]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders commit details from the BUILD run', () => {
    renderWithQueryClientAndRouter(<CommitOverviewTab />);

    expect(screen.getAllByTestId('commit-details')).toHaveLength(2);
    expect(screen.getByText('dev')).toBeInTheDocument();
    expect(screen.getByText('my-component')).toBeInTheDocument();
  });

  it('renders the commit visualization with nodes', () => {
    useWorkflowDataMock.mockReturnValue([
      [
        {
          id: 'commit',
          label: 'commit',
          type: 'workflow-node',
          width: 100,
          height: 40,
          runAfterTasks: [],
          data: { workflowType: 0, componentName: 'my-component' },
        },
      ] as never[],
      true,
      [],
    ]);
    renderWithQueryClientAndRouter(<CommitOverviewTab />);
    expect(useWorkflowDataMock).toHaveBeenCalledWith(
      'my-component',
      expect.objectContaining({ sha: 'abc123' }),
    );
    expect(screen.getByTestId('commit-graph')).toBeInTheDocument();
  });

  it('shows the visualization loading state', () => {
    useWorkflowDataMock.mockReturnValue([[], false, []]);
    renderWithQueryClientAndRouter(<CommitOverviewTab />);
    expect(screen.queryByTestId('commit-graph')).not.toBeInTheDocument();
  });

  it('shows the visualization error state', () => {
    useWorkflowDataMock.mockReturnValue([[], true, [new Error('boom')]]);
    renderWithQueryClientAndRouter(<CommitOverviewTab />);
    expect(screen.queryByTestId('commit-graph')).not.toBeInTheDocument();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('shows a not-found empty state when no BUILD run exists for the commit', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([[], true, undefined]);
    renderWithQueryClientAndRouter(<CommitOverviewTab />);

    expect(screen.getByText('Commit not found')).toBeInTheDocument();
    expect(
      screen.getByText('No data was found for commit abc123 in component my-component.'),
    ).toBeInTheDocument();
  });

  it('shows a spinner while loading', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([[], false, undefined]);
    renderWithQueryClientAndRouter(<CommitOverviewTab />);

    expect(screen.getByTestId('spinner')).toBeInTheDocument();
  });

  it('shows errors', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([[], true, new Error('failed')]);
    renderWithQueryClientAndRouter(<CommitOverviewTab />);

    expect(screen.getByText('Unable to load commit')).toBeInTheDocument();
  });
});
