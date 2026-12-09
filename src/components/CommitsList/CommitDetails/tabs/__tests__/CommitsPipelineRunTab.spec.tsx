import { screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import {
  createUseParamsMock,
  mockUseNamespaceHook,
  renderWithQueryClientAndRouter,
  setupVirtualizerMock,
} from '~/unit-test-utils';
import { usePipelineRunsForComponentCommit } from '../../usePipelineRunsForComponentCommit';
import CommitsPipelineRunTab from '../CommitsPipelineRunTab';

jest.mock('@tanstack/react-virtual', () => ({ useVirtualizer: jest.fn() }));
jest.mock('../../usePipelineRunsForComponentCommit', () => ({
  usePipelineRunsForComponentCommit: jest.fn(),
}));
jest.mock('~/components/PipelineRunsPage/PipelineRunsColumns', () => ({
  plrNameColumn: {
    id: 'name',
    header: 'Name',
    accessorFn: (row: { metadata?: { name?: string } }) => row.metadata?.name ?? '',
  },
  plrStartedColumn: { id: 'started', header: 'Started' },
  plrDurationColumn: { id: 'duration', header: 'Duration' },
  plrStatusColumn: { id: 'status', header: 'Status' },
  plrActionsColumn: { id: 'actions', header: '' },
}));

const usePipelineRunsForComponentCommitMock = usePipelineRunsForComponentCommit as jest.Mock;
const useParamsMock = createUseParamsMock({
  componentName: 'my-component',
  commitName: 'abc123',
});
mockUseNamespaceHook('test-ns');

const runOfType = (name: string, type: string) => ({
  metadata: { name, uid: name, labels: { 'pipelines.konflux-ci.dev/type': type } },
});

const renderTab = (searchParams = '') =>
  renderWithQueryClientAndRouter(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <CommitsPipelineRunTab />
    </NuqsTestingAdapter>,
  );

describe('CommitsPipelineRunTab', () => {
  beforeEach(() => {
    setupVirtualizerMock();
    useParamsMock.mockReturnValue({ componentName: 'my-component', commitName: 'abc123' });
    usePipelineRunsForComponentCommitMock.mockReturnValue([
      [runOfType('build-run', 'build'), runOfType('test-run', 'test')],
      true,
      undefined,
    ]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('reads all runs for the commit and renders every type', () => {
    renderTab();

    expect(usePipelineRunsForComponentCommitMock).toHaveBeenCalledWith(
      'test-ns',
      'my-component',
      'abc123',
    );
    expect(screen.getByText('build-run')).toBeInTheDocument();
    expect(screen.getByText('test-run')).toBeInTheDocument();
  });

  it('filters by name', () => {
    renderTab('?name=test');

    expect(screen.getByText('test-run')).toBeInTheDocument();
    expect(screen.queryByText('build-run')).not.toBeInTheDocument();
  });

  it('filters by pipeline type', () => {
    renderTab('?type=%5B%22build%22%5D');

    expect(screen.getByText('build-run')).toBeInTheDocument();
    expect(screen.queryByText('test-run')).not.toBeInTheDocument();
  });

  it('shows a filtered empty state when nothing matches', () => {
    renderTab('?name=missing');

    expect(screen.getByText('No results found')).toBeInTheDocument();
  });

  it('shows a loading state', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([[], false, undefined]);
    renderTab();

    expect(screen.queryByText('build-run')).not.toBeInTheDocument();
  });

  it('shows errors', () => {
    usePipelineRunsForComponentCommitMock.mockReturnValue([[], true, new Error('failed')]);
    renderTab();

    expect(screen.getByText('Unable to load pipeline runs')).toBeInTheDocument();
  });
});
