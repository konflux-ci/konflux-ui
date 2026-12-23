import * as React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { RELEASES_LIST_COLUMN_STATE_KEY } from '~/components/Release/releases-table-config';
import { mockReleases } from '~/components/Releases/__data__/mock-release-data';
import ReleasesListView from '~/components/Releases/ReleasesListView';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { useReleases } from '~/hooks/useReleases';
import {
  mockUseNamespaceHook,
  renderWithQueryClient,
  setupVirtualizerMock,
} from '~/unit-test-utils';

jest.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: jest.fn(),
}));

jest.mock('~/hooks/useReleases', () => ({
  useReleases: jest.fn(),
}));

jest.mock('~/auth/useAuth', () => ({
  useAuth: () => ({ user: { email: 'user@example.com' } }),
}));

jest.mock('~/utils/rbac', () => ({
  useAccessReviewForModel: jest.fn(() => [true, true]),
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({ applicationName: 'test-app' }),
  Link: ({
    children,
    to,
    ...props
  }: {
    children: React.ReactNode;
    to: string;
    state?: Record<string, unknown>;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

const useReleasesMock = useReleases as jest.Mock;

mockUseNamespaceHook('test-ns');

const mockBaseResult = {
  data: mockReleases,
  getSource: jest.fn(),
  clusterLoading: false,
  archiveLoading: false,
  isLoading: false,
  clusterError: undefined,
  archiveError: undefined,
  hasError: false,
  hasNextPage: true,
  isFetchingNextPage: false,
  fetchNextPage: jest.fn(),
  clusterData: mockReleases,
  archiveData: undefined,
};

const TestedComponent = ({ searchParams }: { searchParams?: string }) => (
  <NuqsTestingAdapter searchParams={searchParams}>
    <ReleasesListView />
  </NuqsTestingAdapter>
);

describe('ReleasesListView', () => {
  beforeEach(() => {
    setupVirtualizerMock();
    useReleasesMock.mockReturnValue(mockBaseResult);
    window.localStorage.removeItem(RELEASES_LIST_COLUMN_STATE_KEY);
    window.sessionStorage.removeItem(RELEASES_LIST_COLUMN_STATE_KEY);
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('fetches releases scoped to the current application', () => {
    renderWithQueryClient(<TestedComponent />);

    expect(useReleasesMock).toHaveBeenCalledWith('test-ns', {
      [PipelineRunLabel.APPLICATION]: 'test-app',
    });
  });

  it('shows the loading skeleton while releases load', () => {
    useReleasesMock.mockReturnValue({ ...mockBaseResult, data: [], isLoading: true });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('shows the loading skeleton when one source fails and the other still loads', () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      data: [],
      isLoading: true,
      clusterError: { code: 500, message: 'Cluster error' },
    });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('Unable to load releases')).not.toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('keeps releases visible when only one source fails', async () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      clusterError: { code: 500, message: 'Server error' },
    });

    renderWithQueryClient(<TestedComponent />);

    await waitFor(() => expect(screen.getByTestId('table-v2')).toBeInTheDocument());
    expect(screen.getByText('test-release')).toBeInTheDocument();
  });

  it('keeps cached releases visible when both sources fail', async () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      clusterError: { code: 500, message: 'Cluster error' },
      archiveError: new Error('Archive error'),
    });

    renderWithQueryClient(<TestedComponent />);

    await waitFor(() => expect(screen.getByTestId('table-v2')).toBeInTheDocument());
    expect(screen.getByText('test-release')).toBeInTheDocument();
  });

  it('shows an error state when both sources fail', () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      data: [],
      clusterError: { code: 500, message: 'Cluster error' },
      archiveError: new Error('Archive error'),
    });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Unable to load releases')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('shows an error state when only the cluster source fails without releases', () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      data: [],
      clusterError: { code: 500, message: 'Cluster error' },
    });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Unable to load releases')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('shows an error state when only the archive source fails without releases', () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      data: [],
      archiveError: new Error('Archive error'),
    });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Unable to load releases')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('shows the archive error when both sources fail and the cluster error is 404', () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      data: [],
      clusterError: { code: 404, message: 'Not found' },
      archiveError: new Error('Archive error'),
    });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Unable to load releases')).toBeInTheDocument();
    expect(screen.queryByText('Not found')).not.toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('shows the empty state for an expected cluster 404 without releases', () => {
    useReleasesMock.mockReturnValue({
      ...mockBaseResult,
      data: [],
      clusterError: { code: 404, message: 'Not found' },
    });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Learn more about setting up release plans')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('shows the empty state when there are no releases', () => {
    useReleasesMock.mockReturnValue({ ...mockBaseResult, data: [] });

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Learn more about setting up release plans')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('renders all columns, source-order rows, and row actions by default', async () => {
    renderWithQueryClient(<TestedComponent />);

    await waitFor(() => expect(screen.getByTestId('table-v2')).toBeInTheDocument());

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(12);
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Created' })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Tenant Collector' })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Final Pipeline' })).toBeVisible();
    expect(screen.getAllByTestId('kebab-button')).toHaveLength(mockReleases.length);

    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('test-release');
    expect(rows[2]).toHaveTextContent('test-release-2');
    expect(rows[3]).toHaveTextContent('test-release-3');
    expect(screen.getByRole('columnheader', { name: 'Created' })).not.toHaveAttribute('aria-sort');
  });

  it('sorts releases with the sort dropdown', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<TestedComponent />);

    const toggle = await screen.findByTestId('sort-dropdown');
    await user.click(toggle);
    await user.click(screen.getByRole('option', { name: 'Name' }));
    await user.click(screen.getByRole('option', { name: 'Descending' }));
    await user.click(screen.getByTestId('sort-dropdown'));

    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('test-release-3');
    expect(rows[2]).toHaveTextContent('test-release-2');
    expect(rows[3]).toHaveTextContent('test-release');
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('filters releases by name from the URL', async () => {
    renderWithQueryClient(<TestedComponent searchParams="?name=test-release-2" />);

    await waitFor(() => expect(screen.getByText('test-release-2')).toBeInTheDocument());
    expect(screen.queryByText('test-release')).not.toBeInTheDocument();
    expect(screen.queryByText('test-release-3')).not.toBeInTheDocument();
  });

  it('filters releases by release plan from the URL', async () => {
    renderWithQueryClient(
      <TestedComponent searchParams="?searchField=releasePlan&releasePlan=test-plan-2" />,
    );

    await waitFor(() => expect(screen.getByText('test-release-2')).toBeInTheDocument());
    expect(screen.queryByText('test-release')).not.toBeInTheDocument();
    expect(screen.queryByText('test-release-3')).not.toBeInTheDocument();
  });

  it('filters releases by release snapshot from the URL', async () => {
    renderWithQueryClient(
      <TestedComponent searchParams="?searchField=releaseSnapshot&releaseSnapshot=test-snapshot-3" />,
    );

    await waitFor(() => expect(screen.getByText('test-release-3')).toBeInTheDocument());
    expect(screen.queryByText('test-release')).not.toBeInTheDocument();
    expect(screen.queryByText('test-release-2')).not.toBeInTheDocument();
  });

  it('shows the filtered empty state when no release matches', () => {
    renderWithQueryClient(<TestedComponent searchParams="?name=does-not-exist" />);

    expect(screen.getByText('No results found')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });
});
