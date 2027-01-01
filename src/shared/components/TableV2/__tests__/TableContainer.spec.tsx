import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Table } from '~/shared/components/TableV2/Table';
import { TableContainer } from '~/shared/components/TableV2/TableContainer';

jest.mock('~/shared/components/TableV2/Table', () => ({
  Table: ({ data }: { data: string[] }) => <div>{data.join(',')}</div>,
}));

describe('TableContainer', () => {
  const defaultProps = {
    data: [],
    unfilteredData: [],
    loaded: true,
    children: <div>Table content</div>,
  };

  it('renders skeleton when loaded is false', () => {
    render(<TableContainer {...defaultProps} loaded={false} />);
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
  });

  it('renders custom skeleton when provided and loaded is false', () => {
    render(
      <TableContainer
        {...defaultProps}
        loaded={false}
        skeleton={<div data-test="custom-skeleton">Loading...</div>}
      />,
    );
    expect(screen.getByTestId('custom-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('table-skeleton')).not.toBeInTheDocument();
  });

  it('renders error message when loaded with loadError', () => {
    render(<TableContainer {...defaultProps} loadError={new Error('Something went wrong')} />);
    expect(screen.getByTestId('table-error')).toBeInTheDocument();
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });

  it('renders noDataState when unfilteredData is empty', () => {
    render(
      <TableContainer
        {...defaultProps}
        noDataState={<div data-test="no-data">No resources found</div>}
      />,
    );
    expect(screen.getByTestId('no-data')).toBeInTheDocument();
  });

  it('renders emptyState when data is empty but unfilteredData has items', () => {
    render(
      <TableContainer
        {...defaultProps}
        unfilteredData={[{ id: '1' }]}
        emptyState={<div data-test="empty-state">No matching results</div>}
      />,
    );
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
  });

  it('renders children when data is present', () => {
    render(
      <TableContainer {...defaultProps} data={[{ id: '1' }]} unfilteredData={[{ id: '1' }]} />,
    );
    expect(screen.getByText('Table content')).toBeInTheDocument();
  });

  it('renders toolbar in all states', () => {
    const toolbar = <div data-test="toolbar">Toolbar</div>;

    // Loading state
    const { unmount: u1 } = render(
      <TableContainer {...defaultProps} loaded={false} toolbar={toolbar} />,
    );
    expect(screen.getByTestId('toolbar')).toBeInTheDocument();
    u1();

    // Error state
    const { unmount: u2 } = render(
      <TableContainer {...defaultProps} loadError={new Error('fail')} toolbar={toolbar} />,
    );
    expect(screen.getByTestId('toolbar')).toBeInTheDocument();
    u2();

    // Data state
    const { unmount: u3 } = render(
      <TableContainer
        {...defaultProps}
        data={[{ id: '1' }]}
        unfilteredData={[{ id: '1' }]}
        toolbar={toolbar}
      />,
    );
    expect(screen.getByTestId('toolbar')).toBeInTheDocument();
    u3();
  });

  it('has data-test attribute on outer element', () => {
    render(<TableContainer {...defaultProps} />);
    expect(screen.getByTestId('table-container')).toBeInTheDocument();
  });

  describe('filtered pagination', () => {
    const fetchNextPage = jest.fn();
    const scrollElement = document.createElement('div');

    beforeEach(() => {
      fetchNextPage.mockClear();
      Object.defineProperties(scrollElement, {
        clientHeight: { value: 400, configurable: true },
        scrollHeight: { value: 400, configurable: true },
      });
    });

    const list = (
      rows: string[],
      {
        fetching = false,
        more = true,
        loaded = true,
        error,
      }: { fetching?: boolean; more?: boolean; loaded?: boolean; error?: Error } = {},
    ) => {
      const data = rows.filter((row) => row.startsWith('match'));

      return (
        <TableContainer
          data={data}
          unfilteredData={rows}
          loaded={loaded}
          loadError={error}
          emptyState="No results"
        >
          <Table
            data={data}
            columns={[]}
            aria-label="Runs"
            getRowId={(row) => row}
            hasNextPage={more}
            isFetchingNextPage={fetching}
            fetchNextPage={fetchNextPage}
            scrollElement={scrollElement}
          />
        </TableContainer>
      );
    };

    it('fetches another page when no matching rows are visible', () => {
      const { rerender } = render(list(['other']));

      expect(screen.queryByText('No results')).not.toBeInTheDocument();
      expect(fetchNextPage).toHaveBeenCalledTimes(1);

      rerender(list(['other'], { fetching: true }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);

      rerender(list(['other', 'match1'], { more: false }));

      expect(screen.getByText('match1')).toBeInTheDocument();
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    });

    it('continues fetching when visible rows do not fill the scroll container', () => {
      const { rerender } = render(list(['match1']));

      expect(fetchNextPage).toHaveBeenCalledTimes(1);

      rerender(list(['match1', 'other']));

      expect(fetchNextPage).toHaveBeenCalledTimes(2);

      Object.defineProperty(scrollElement, 'scrollHeight', {
        value: 600,
        configurable: true,
      });

      rerender(list(['match1', 'other', 'match2']));

      expect(screen.getByText('match1,match2')).toBeInTheDocument();
      expect(fetchNextPage).toHaveBeenCalledTimes(2);
    });

    it('continues through multiple empty pages before showing the empty state', () => {
      const { rerender } = render(list([]));

      rerender(list(['other']));

      expect(fetchNextPage).toHaveBeenCalledTimes(2);

      rerender(list(['other', 'other2'], { more: false }));

      expect(screen.getByText('No results')).toBeInTheDocument();
      expect(fetchNextPage).toHaveBeenCalledTimes(2);
    });

    it('respects loading, error and last-page states', () => {
      const { rerender } = render(list(['other'], { loaded: false }));

      rerender(list(['other'], { error: new Error('Failed') }));
      rerender(list(['match'], { fetching: true }));
      rerender(list(['match'], { more: false }));
      rerender(list(['other'], { more: false }));

      expect(screen.getByText('No results')).toBeInTheDocument();
      expect(fetchNextPage).not.toHaveBeenCalled();
    });

    it('allows a manual retry instead of looping when the page made no progress', async () => {
      const user = userEvent.setup();
      const { rerender } = render(list(['other']));

      rerender(list(['other'], { fetching: true }));
      rerender(list(['other']));

      expect(fetchNextPage).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: 'Load more' }));

      expect(fetchNextPage).toHaveBeenCalledTimes(2);
    });
  });
});
