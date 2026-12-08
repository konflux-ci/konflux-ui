import { screen } from '@testing-library/react';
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

describe('CommitsPipelineRunTab', () => {
  beforeEach(() => {
    setupVirtualizerMock();
    useParamsMock.mockReturnValue({ componentName: 'my-component', commitName: 'abc123' });
    usePipelineRunsForComponentCommitMock.mockImplementation(
      (_namespace: string, _componentName: string, _commitName: string, plrType?: string) => {
        if (plrType === 'test') {
          return [
            [
              {
                metadata: { name: 'test-run', uid: 'test-run' },
              },
            ],
            true,
            undefined,
            undefined,
            { hasNextPage: false, isFetchingNextPage: false },
          ];
        }
        return [
          [
            {
              metadata: { name: 'build-run', uid: 'build-run' },
            },
          ],
          true,
          undefined,
          undefined,
          { hasNextPage: false, isFetchingNextPage: false },
        ];
      },
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('fetches TEST runs before BUILD runs and renders both', () => {
    renderWithQueryClientAndRouter(<CommitsPipelineRunTab />);

    expect(usePipelineRunsForComponentCommitMock).toHaveBeenCalledWith(
      'test-ns',
      'my-component',
      'abc123',
      'test',
    );
    expect(usePipelineRunsForComponentCommitMock).toHaveBeenCalledWith(
      'test-ns',
      'my-component',
      'abc123',
      'build',
    );
    expect(screen.getByText('test-run')).toBeInTheDocument();
    expect(screen.getByText('build-run')).toBeInTheDocument();
  });
});
