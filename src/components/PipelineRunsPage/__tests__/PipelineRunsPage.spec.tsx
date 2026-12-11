import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { useApplications } from '~/hooks/useApplications';
import { useAllComponents } from '~/hooks/useComponents';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { useFilterState, useFilteredData } from '~/shared/components/Filter';
import { useActiveSavedView } from '~/shared/components/SavedViews';
import { mockUseNamespaceHook } from '~/unit-test-utils/mock-namespace';
import { PipelineRunsPage } from '../PipelineRunsPage';

mockUseNamespaceHook('test-ns');

jest.mock('~/components/ColumnManagement/ColumnManagement', () => ({
  __esModule: true,
  default: () => <div data-test="column-management" />,
}));

jest.mock('~/shared/components/SavedViews', () => ({
  ...jest.requireActual('~/shared/components/SavedViews'),
  useActiveSavedView: jest.fn(),
  SavedViewActions: () => <div data-test="saved-view-actions" />,
}));

jest.mock('~/hooks/useApplications', () => ({
  useApplications: jest.fn(),
}));

jest.mock('~/hooks/useComponents', () => ({
  useAllComponents: jest.fn(),
}));

jest.mock('~/hooks/usePipelineRunsV2', () => ({
  usePipelineRunsV2: jest.fn(),
}));

jest.mock('~/shared/components/Filter', () => ({
  ...jest.requireActual('~/shared/components/Filter'),
  useFilterState: jest.fn(),
  useFilteredData: jest.fn(),
  FilterToolbar: ({ children }: { children: React.ReactNode }) => (
    <div data-test="filter-toolbar">{children}</div>
  ),
}));

jest.mock('~/shared/components/TableV2', () => ({
  ...jest.requireActual('~/shared/components/TableV2'),
  Table: () => <div data-test="table-v2" />,
  TableContainer: ({
    children,
    loaded,
    emptyState,
    data,
    unfilteredData,
    loadError,
  }: {
    children: React.ReactNode;
    loaded: boolean;
    emptyState?: React.ReactNode;
    data: unknown[];
    unfilteredData: unknown[];
    loadError?: Error;
  }) => (
    <div data-test="table-container">
      {loaded && loadError ? <div data-test="table-error">{loadError.message}</div> : null}
      {loaded && unfilteredData.length > 0 && data.length === 0 ? emptyState : null}
      {loaded && data.length > 0 ? children : null}
    </div>
  ),
}));

const mockUseApplications = jest.mocked(useApplications);
const mockUseAllComponents = jest.mocked(useAllComponents);
const mockUsePipelineRunsV2 = jest.mocked(usePipelineRunsV2);
const mockUseFilterState = jest.mocked(useFilterState);
const mockUseFilteredData = jest.mocked(useFilteredData);
const mockUseActiveSavedView = jest.mocked(useActiveSavedView);

const defaultFilterState = {
  filterValues: {
    app: [],
    component: [],
    eventType: [],
    name: '',
    prNumber: '',
    searchField: '',
    status: [],
    type: [],
    archive: false,
  },
  clientFilterValues: { name: '', prNumber: '', searchField: '', status: [] },
  isFiltered: false,
  clearAll: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();

  mockUseActiveSavedView.mockReturnValue(undefined);
  mockUseApplications.mockReturnValue([[], true, undefined]);
  mockUseAllComponents.mockReturnValue([[], true, undefined]);
  mockUsePipelineRunsV2.mockReturnValue([
    [],
    true,
    undefined,
    jest.fn(),
    { isFetchingNextPage: false, hasNextPage: false },
  ]);
  mockUseFilterState.mockReturnValue(
    defaultFilterState as unknown as ReturnType<typeof useFilterState>,
  );
  mockUseFilteredData.mockReturnValue({ filteredData: [] });
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <PipelineRunsPage />
    </MemoryRouter>,
  );

describe('PipelineRunsPage', () => {
  it('shows spinner when applications are loading', () => {
    mockUseApplications.mockReturnValue([[], false, undefined]);
    renderPage();
    expect(screen.getByTestId('pipeline-runs-spinner')).toBeInTheDocument();
  });

  it('shows spinner when components are loading', () => {
    mockUseAllComponents.mockReturnValue([[], false, undefined]);
    renderPage();
    expect(screen.getByTestId('pipeline-runs-spinner')).toBeInTheDocument();
  });

  it('renders page title as "Pipeline Runs" by default', () => {
    renderPage();
    expect(screen.getByText('Pipeline Runs')).toBeInTheDocument();
  });

  it('renders empty state when no required filters are selected', () => {
    renderPage();
    expect(screen.getByTestId('pipeline-runs-empty-state')).toBeInTheDocument();
  });

  it('renders filter toolbars', () => {
    renderPage();
    expect(screen.getAllByTestId('filter-toolbar')).toHaveLength(2);
  });

  it('renders saved view actions inside toolbar', () => {
    renderPage();
    expect(screen.getByTestId('saved-view-actions')).toBeInTheDocument();
  });

  it('uses saved view label as page title when active', () => {
    mockUseActiveSavedView.mockReturnValue({
      slug: 'my-view',
      label: 'My Custom View',
      searchParams: 'app=%5B%22my-app%22%5D',
      columnStateKey: 'prns-columns-my-view',
      namespace: 'test-namespace',
    });
    renderPage();
    expect(screen.getByText('My Custom View')).toBeInTheDocument();
  });

  it('renders table when required filters are selected', () => {
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        app: ['my-app'],
        component: [],
        eventType: [],
        name: '',
        prNumber: '',
        searchField: '',
        status: [],
        type: [],
        archive: false,
      },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    mockUseFilteredData.mockReturnValue({
      filteredData: [{ metadata: { uid: 'uid-1', name: 'plr-1', labels: {} } }] as never[],
    });
    renderPage();
    expect(screen.getByTestId('table-v2')).toBeInTheDocument();
  });

  it('renders page description', () => {
    renderPage();
    expect(
      screen.getByText('Monitor pipeline runs across applications and components.'),
    ).toBeInTheDocument();
  });

  it('builds the selector from the semantic query', () => {
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        ...defaultFilterState.filterValues,
        component: ['api'],
        type: ['build'],
      },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    renderPage();
    expect(mockUsePipelineRunsV2).toHaveBeenCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: {
          matchLabels: {
            'appstudio.openshift.io/component': 'api',
            'pipelines.appstudio.openshift.io/type': 'build',
          },
          matchExpressions: [],
        },
      }),
    );
  });

  it('keeps non-metadata expressions', () => {
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        ...defaultFilterState.filterValues,
        app: ['my-app'],
        prNumber: ['42'],
      },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    renderPage();
    const selector = mockUsePipelineRunsV2.mock.calls[0][1]?.selector;
    expect(selector?.matchExpressions).toEqual([
      { key: 'appstudio.openshift.io/application', operator: 'In', values: ['my-app'] },
      {
        key: 'pipelinesascode.tekton.dev/pull-request',
        operator: 'In',
        values: ['42'],
      },
    ]);
  });

  it('passes the Tekton Results CEL filter', () => {
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        ...defaultFilterState.filterValues,
        component: ['api'],
      },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    renderPage();
    expect(mockUsePipelineRunsV2.mock.calls[0][1]?.filter).toContain(
      'appstudio.openshift.io/component',
    );
  });

  it('fetches the next page while filtered-empty with a client filter active', () => {
    const getNextPage = jest.fn();
    mockUsePipelineRunsV2.mockReturnValue([
      [],
      true,
      undefined,
      getNextPage,
      { isFetchingNextPage: false, hasNextPage: true },
    ]);
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        ...defaultFilterState.filterValues,
        component: ['api'],
      },
      clientFilterValues: { name: '', prNumber: '', searchField: '', status: ['Failed'] },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    mockUseFilteredData.mockReturnValue({ filteredData: [] });
    renderPage();
    expect(getNextPage).toHaveBeenCalled();
  });

  it('does not fetch the next page while empty without client filters', () => {
    const getNextPage = jest.fn();
    mockUsePipelineRunsV2.mockReturnValue([
      [],
      true,
      undefined,
      getNextPage,
      { isFetchingNextPage: false, hasNextPage: true },
    ]);
    // a state useFilterState can actually produce: the api-mode component filter
    // implies isFiltered === true while no client-side filter is active
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        ...defaultFilterState.filterValues,
        component: ['api'],
      },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    mockUseFilteredData.mockReturnValue({ filteredData: [] });
    renderPage();
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('shows the error state when a page request fails during a scan', () => {
    const getNextPage = jest.fn();
    mockUsePipelineRunsV2.mockReturnValue([
      [],
      true,
      new Error('page failed'),
      getNextPage,
      { isFetchingNextPage: false, hasNextPage: true },
    ]);
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        ...defaultFilterState.filterValues,
        component: ['api'],
      },
      clientFilterValues: { name: '', prNumber: '', searchField: '', status: ['Failed'] },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    mockUseFilteredData.mockReturnValue({ filteredData: [] });
    renderPage();
    expect(screen.getByTestId('table-error')).toHaveTextContent('page failed');
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('shows loading instead of the filtered empty state while auto-fetching', () => {
    const getNextPage = jest.fn();
    mockUsePipelineRunsV2.mockReturnValue([
      [{ metadata: { uid: 'uid-1', name: 'plr-1', labels: {} } }] as never[],
      true,
      undefined,
      getNextPage,
      { isFetchingNextPage: false, hasNextPage: true },
    ]);
    mockUseFilterState.mockReturnValue({
      ...defaultFilterState,
      filterValues: {
        ...defaultFilterState.filterValues,
        component: ['api'],
      },
      clientFilterValues: { name: '', prNumber: '', searchField: '', status: ['Failed'] },
      isFiltered: true,
    } as unknown as ReturnType<typeof useFilterState>);
    mockUseFilteredData.mockReturnValue({ filteredData: [] });
    renderPage();
    expect(screen.queryByText('No results found')).not.toBeInTheDocument();
    expect(getNextPage).toHaveBeenCalled();
  });
});
