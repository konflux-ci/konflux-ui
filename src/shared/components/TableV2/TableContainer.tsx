import React, { type ReactNode } from 'react';
import { Button } from '@patternfly/react-core';
import { getParentScrollableElement } from '~/shared/hooks/useScrollContainer';
import { Table } from './Table';
import { TableSkeleton } from './TableSkeleton';
import { type TableContainerProps, type TableProps } from './types';

/**
 * State machine wrapper that selects the correct content to render based
 * on loading, error, and data conditions.
 *
 * Resolution order:
 * 1. `!loaded` → `skeleton` (defaults to `<TableSkeleton columns={3} />`)
 * 2. `loadError` → error message
 * 3. For a paginated Table with no visible rows, check subsequent pages first.
 * 4. `unfilteredData.length === 0` → `noDataState` (no resources exist)
 * 5. `data.length === 0` → `emptyState` (resources exist but filters match nothing)
 * 6. Otherwise → `children` (the table)
 *
 * The `toolbar` is always rendered above the content regardless of state.
 *
 * @example
 * ```tsx
 * <TableContainer
 *   data={filteredRuns}
 *   unfilteredData={allRuns}
 *   loaded={loaded}
 *   loadError={error}
 *   emptyState={<EmptyFilterState onClear={clearFilters} />}
 *   noDataState={<EmptyState>No pipeline runs yet</EmptyState>}
 *   toolbar={<Toolbar filters={filters} />}
 * >
 *   <Table data={filteredRuns} columns={columns} ... />
 * </TableContainer>
 * ```
 */
export const TableContainer: React.FC<TableContainerProps<unknown>> = ({
  data,
  unfilteredData,
  loaded,
  loadError,
  skeleton,
  emptyState,
  noDataState,
  toolbar,
  children,
}) => {
  const container = React.useRef<HTMLDivElement>(null);

  // The Table (and its scroll listener) is unmounted during the empty state.
  const pagination =
    React.isValidElement<TableProps<unknown>>(children) && children.type === Table
      ? children.props
      : undefined;

  const { hasNextPage, isFetchingNextPage, fetchNextPage, scrollElement } = pagination ?? {};

  const canPage = loaded && !loadError && hasNextPage && !!fetchNextPage;
  const visible = data.length;
  const available = unfilteredData.length;

  const requested = React.useRef<number | null>(null);
  const [showMore, setShowMore] = React.useState(false);

  React.useEffect(() => {
    if (!canPage || !container.current) {
      requested.current = null;
      setShowMore(false);
      return;
    }

    if (isFetchingNextPage) return;

    const element = scrollElement ?? getParentScrollableElement(container.current);

    if (
      visible &&
      (!element || !element.clientHeight || element.scrollHeight > element.clientHeight)
    ) {
      requested.current = null;
      setShowMore(false);
      return;
    }

    // A failed or fully deduplicated page may leave hasNextPage true.
    // Require a user action instead of repeatedly requesting the same page.
    if (requested.current === available) {
      setShowMore(true);
      return;
    }

    requested.current = available;
    setShowMore(false);
    fetchNextPage?.();
  }, [canPage, isFetchingNextPage, fetchNextPage, scrollElement, visible, available]);

  const manualRetry = canPage && showMore && !isFetchingNextPage;

  const renderContent = (): ReactNode => {
    if (!loaded) {
      return skeleton ?? <TableSkeleton columns={3} />;
    }

    if (loadError) {
      return <div data-test="table-error">{loadError.message}</div>;
    }

    if (!visible && canPage) {
      if (manualRetry) return null;
      return skeleton ?? <TableSkeleton columns={3} />;
    }

    if (unfilteredData.length === 0) {
      return noDataState ?? null;
    }

    if (data.length === 0) {
      return emptyState ?? null;
    }

    return children;
  };

  return (
    <div data-test="table-container" ref={container}>
      {toolbar}
      {renderContent()}
      {manualRetry && (
        <Button variant="link" onClick={() => fetchNextPage?.()}>
          Load more
        </Button>
      )}
    </div>
  );
};