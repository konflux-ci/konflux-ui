import { render, screen } from '@testing-library/react';
import CommitVisualization from '~/components/Commits/CommitDetails/visualization/CommitVisualization';
import { Commit } from '~/types';
import ComponentCommitVisualization from '../ComponentCommitVisualization';
import { useComponentCommitWorkflowData } from '../useComponentCommitWorkflowData';

jest.mock('../useComponentCommitWorkflowData', () => ({
  useComponentCommitWorkflowData: jest.fn(),
}));

const useWorkflowDataMock = useComponentCommitWorkflowData as jest.Mock;

const commit = { sha: 'abc123', shaTitle: 'a commit' } as Commit;

const node = (id: string) =>
  ({
    id,
    label: id,
    type: 'workflow-node',
    width: 100,
    height: 40,
    runAfterTasks: [],
    data: { workflowType: 0, componentName: 'my-component' },
  }) as never;

describe('ComponentCommitVisualization', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // jsdom has neither SVG layout nor canvas — same stubs as the legacy spec
    (window.SVGElement as { prototype: { getBBox?: unknown } }).prototype.getBBox = () => ({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    (HTMLCanvasElement as { prototype: { getContext?: unknown } }).prototype.getContext = () =>
      null;
  });

  it('renders the commit graph once the workflow data is loaded', () => {
    useWorkflowDataMock.mockReturnValue([[node('commit'), node('my-component-build')], true, []]);
    render(<ComponentCommitVisualization commit={commit} componentName="my-component" />);
    expect(useWorkflowDataMock).toHaveBeenCalledWith('my-component', commit);
    expect(screen.getByTestId('commit-graph')).toBeInTheDocument();
  });

  it('shows the loading spinner while the workflow data loads', () => {
    useWorkflowDataMock.mockReturnValue([[], false, []]);
    render(<ComponentCommitVisualization commit={commit} componentName="my-component" />);
    expect(screen.queryByTestId('commit-graph')).not.toBeInTheDocument();
  });

  it('shows the error state when the workflow data errors', () => {
    useWorkflowDataMock.mockReturnValue([[], true, [new Error('boom')]]);
    render(<ComponentCommitVisualization commit={commit} componentName="my-component" />);
    expect(screen.queryByTestId('commit-graph')).not.toBeInTheDocument();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });
});

// keeps the legacy wrapper honest: it must still use the application-scoped hook
jest.mock('~/components/Commits/CommitDetails/visualization/useCommitWorkflowData', () => ({
  useCommitWorkflowData: jest.fn(() => [[], false, []]),
}));
describe('legacy CommitVisualization still renders (smoke)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without the component-scoped hook', () => {
    render(<CommitVisualization commit={commit} />);
    expect(useWorkflowDataMock).not.toHaveBeenCalled();
  });
});
