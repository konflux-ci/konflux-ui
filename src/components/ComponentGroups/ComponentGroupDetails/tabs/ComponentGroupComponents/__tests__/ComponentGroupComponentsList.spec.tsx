import * as React from 'react';
import { useParams } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import ComponentGroupComponentsList from '~/components/ComponentGroups/ComponentGroupDetails/tabs/ComponentGroupComponents/ComponentGroupComponentsList';
import { useComponentGroup } from '~/hooks/useComponentGroups';
import { useComponentsByNameV2 } from '~/hooks/useComponentsV2';
import { useVersionOnboardingState } from '~/hooks/useVersionOnboardingState';
import { ComponentGroupKind } from '~/types';
import { ComponentKind } from '~/types/component';
import { mockUseNamespaceHook } from '~/unit-test-utils/mock-namespace';
import { renderWithQueryClient } from '~/unit-test-utils/mock-react-query';
import { setupVirtualizerMock } from '~/unit-test-utils/mock-virtualizer';

jest.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: jest.fn(),
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useParams: jest.fn(),
}));

jest.mock('~/hooks/useComponentGroups', () => ({
  useComponentGroup: jest.fn(),
}));

jest.mock('~/hooks/useComponentsV2', () => ({
  useComponentsByNameV2: jest.fn(),
}));

jest.mock('~/hooks/useVersionOnboardingState', () => ({
  useVersionOnboardingState: jest.fn((_component: unknown, version?: string) => [
    { state: version ? 'awaiting-pr-merge' : 'status-unavailable' },
    true,
    undefined,
  ]),
}));

jest.mock('~/components/Components/component-v2-actions', () => ({
  useComponentV2Actions: (_component: unknown, version?: string, showRequestConfigPr?: boolean) =>
    version && showRequestConfigPr
      ? [{ id: 'request-config-pr', label: 'Request config PR', cta: jest.fn() }]
      : [],
}));

jest.mock('~/components/GitLink/GitRepoLink', () => ({
  __esModule: true,
  default: ({ url, revision }: { url: string; revision?: string }) => (
    <span data-test="git-repo-link">
      {url} ({revision ?? 'no revision'})
    </span>
  ),
}));

jest.mock('~/components/LatestBuild/LatestPushBuildSection', () => ({
  __esModule: true,
  default: ({ componentName, version }: { componentName: string; version?: string }) => (
    <span data-test="latest-push-build">
      {componentName}/{version ?? 'all versions'}
    </span>
  ),
}));

jest.mock('~/shared/components/action-menu/ActionMenu', () => {
  return (props) => (
    <div data-test="action-menu">
      {props.actions.map((a) => (
        <button key={a.id}>{a.label}</button>
      ))}
    </div>
  );
});

const useParamsMock = useParams as jest.Mock;
const useComponentGroupMock = useComponentGroup as jest.Mock;
const useComponentsByNameMock = useComponentsByNameV2 as jest.Mock;

const group = {
  apiVersion: 'appstudio.redhat.com/v1beta2',
  kind: 'ComponentGroup',
  metadata: { name: 'frontend-stack', namespace: 'test-ns' },
  spec: {
    components: [
      { name: 'frontend', componentVersion: { name: 'frontend', version: 'main' } },
      { name: 'backend', componentVersion: { name: 'backend', version: 'release' } },
      { name: 'docs' },
    ],
  },
  status: {
    globalCandidateList: [
      { name: 'frontend', version: 'main', lastPromotedBuildTime: '2026-08-20T00:00:00Z' },
      { name: 'backend', version: 'release', lastPromotedBuildTime: '2026-08-21T00:00:00Z' },
      { name: 'docs', version: 'v1', lastPromotedBuildTime: '2026-08-19T00:00:00Z' },
    ],
  },
} as ComponentGroupKind;

const createComponent = (name: string, url?: string): ComponentKind =>
  ({
    apiVersion: 'konflux-ci.dev/v1alpha1',
    kind: 'Component',
    metadata: { name, namespace: 'test-ns' },
    spec: {
      application: 'test-application',
      componentName: name,
      source: url ? { url } : undefined,
    },
  }) as ComponentKind;

const mockComponents = [
  createComponent('frontend', 'https://github.com/example/frontend'),
  createComponent('backend'),
  createComponent('docs'),
];

const TestedComponent = ({ searchParams }: { searchParams?: string }) => (
  <NuqsTestingAdapter searchParams={searchParams}>
    <ComponentGroupComponentsList />
  </NuqsTestingAdapter>
);

describe('ComponentGroupComponentsList', () => {
  mockUseNamespaceHook('test-ns');

  beforeEach(() => {
    setupVirtualizerMock();
    useParamsMock.mockReturnValue({ groupName: 'frontend-stack' });
    useComponentGroupMock.mockReturnValue([group, true, undefined]);
    useComponentsByNameMock.mockReturnValue([mockComponents, true, undefined]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should show a loading skeleton while the group or components are loading', () => {
    useComponentGroupMock.mockReturnValue([null, false, undefined]);
    useComponentsByNameMock.mockReturnValue([[], false, undefined]);

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByTestId('table-container')).toBeInTheDocument();
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('table-v2')).not.toBeInTheDocument();
  });

  it('should show an error state when the group fails to load', () => {
    useComponentGroupMock.mockReturnValue([null, true, { code: 500, message: 'Server error' }]);

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Unable to load group components')).toBeInTheDocument();
  });

  it('should show an error state when the component list fails to load', () => {
    useComponentsByNameMock.mockReturnValue([[], true, { code: 500, message: 'Server error' }]);

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Unable to load group components')).toBeInTheDocument();
  });

  it('should show the empty state when the group has no components', () => {
    const emptyGroup = {
      ...group,
      spec: { components: [] },
    } as ComponentGroupKind;
    useComponentGroupMock.mockReturnValue([emptyGroup, true, undefined]);
    useComponentsByNameMock.mockReturnValue([[], true, undefined]);

    renderWithQueryClient(<TestedComponent />);

    expect(screen.getByText('Add components to this group')).toBeInTheDocument();
    expect(screen.getByText(/This group has no components/)).toBeInTheDocument();
    expect(screen.queryByTestId('filter-toolbar')).not.toBeInTheDocument();
  });

  it('should render component details and version-aware build sections', async () => {
    renderWithQueryClient(<TestedComponent />);

    await waitFor(() => {
      expect(screen.getByTestId('table-v2')).toBeInTheDocument();
    });

    const componentLinks = screen.getAllByTestId('component-name');
    expect(componentLinks[0]).toHaveAttribute('href', '/ns/test-ns/components/frontend');
    expect(componentLinks[1]).toHaveAttribute('href', '/ns/test-ns/components/backend');

    expect(screen.getByRole('link', { name: 'main' })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/frontend/versions/main',
    );
    expect(screen.getByRole('link', { name: 'release' })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/backend/versions/release',
    );
    expect(screen.getByRole('link', { name: 'v1' })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/docs/versions/v1',
    );

    expect(screen.getByTestId('git-repo-link')).toHaveTextContent(
      'https://github.com/example/frontend (main)',
    );
    expect(
      screen.getAllByTestId('latest-push-build').map((element) => element.textContent),
    ).toEqual(['frontend/main', 'backend/release', 'docs/v1']);
  });

  it('should render the version onboarding status and Request config PR action for each row', async () => {
    renderWithQueryClient(<TestedComponent />);

    await waitFor(() => {
      expect(screen.getByTestId('table-v2')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Awaiting PR merge')).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: 'Request config PR' })).toHaveLength(3);
  });

  it('should pass the canonical version name to the onboarding status, not the display version', async () => {
    // the display version is a git revision; the canonical version name is 'main'
    const groupWithRevision = {
      ...group,
      spec: {
        components: [{ name: 'frontend', componentVersion: { name: 'main', version: 'a1b2c3d' } }],
      },
    } as ComponentGroupKind;
    useComponentGroupMock.mockReturnValue([groupWithRevision, true, undefined]);
    useComponentsByNameMock.mockReturnValue([[mockComponents[0]], true, undefined]);

    renderWithQueryClient(<TestedComponent />);

    await waitFor(() => {
      expect(screen.getByTestId('table-v2')).toBeInTheDocument();
    });

    expect(useVersionOnboardingState).toHaveBeenCalledWith(mockComponents[0], 'main');
  });

  it('should show Status unavailable and no Request config PR action when the group row has no resolvable version', async () => {
    useComponentGroupMock.mockReturnValue([
      {
        ...group,
        spec: { components: [{ name: 'frontend' }] },
        status: { globalCandidateList: [] },
      },
      true,
      undefined,
    ]);
    useComponentsByNameMock.mockReturnValue([[mockComponents[0]], true, undefined]);

    renderWithQueryClient(<TestedComponent />);

    await waitFor(() => {
      expect(screen.getByTestId('table-v2')).toBeInTheDocument();
    });

    expect(screen.getByText('Status unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request config PR' })).not.toBeInTheDocument();
  });

  it('should request the components referenced by the group', () => {
    renderWithQueryClient(<TestedComponent />);

    expect(useComponentGroupMock).toHaveBeenCalledWith('test-ns', 'frontend-stack', true);
    expect(useComponentsByNameMock).toHaveBeenCalledWith(
      'test-ns',
      ['frontend', 'backend', 'docs'],
      true,
    );
  });

  it('should show all references from the group spec, even if some are missing from Component API', () => {
    // Only frontend is returned from the API, but all 3 should show in the table
    useComponentsByNameMock.mockReturnValue([[mockComponents[0]], true, undefined]);
    renderWithQueryClient(<TestedComponent />);

    const componentLinks = screen.getAllByTestId('component-name');
    expect(componentLinks).toHaveLength(3);
    expect(componentLinks[0]).toHaveTextContent('frontend');
    expect(componentLinks[1]).toHaveTextContent('backend');
    expect(componentLinks[2]).toHaveTextContent('docs');
  });

  it('should show nested group references with Component Group type', () => {
    useComponentGroupMock.mockReturnValue([
      {
        ...group,
        spec: { components: [{ name: 'frontend', kind: 'componentGroup' }] },
      },
      true,
      undefined,
    ]);
    renderWithQueryClient(<TestedComponent />);

    // Should not try to fetch component groups from the Component API
    expect(useComponentsByNameMock).toHaveBeenCalledWith('test-ns', [], true);

    // Should show the group in the table
    const componentLink = screen.getByTestId('component-name');
    expect(componentLink).toBeInTheDocument();
    expect(componentLink).toHaveTextContent('frontend');
    // Link should go to the group details page
    expect(componentLink).toHaveAttribute('href', '/ns/test-ns/groups/frontend');

    // Should show "Group" type label
    expect(screen.getByText('Group')).toBeInTheDocument();

    // Version and Latest build columns should show "-" for component groups
    const cells = screen.getAllByRole('cell');
    const versionCell = cells.find((cell) => cell.getAttribute('data-label') === 'Version');
    const latestBuildCell = cells.find(
      (cell) => cell.getAttribute('data-label') === 'Latest build',
    );
    expect(versionCell).toHaveTextContent('-');
    expect(latestBuildCell).toHaveTextContent('-');
    expect(screen.queryByTestId('latest-push-build')).not.toBeInTheDocument();
  });

  it('should filter group components by name from the URL', async () => {
    renderWithQueryClient(<TestedComponent searchParams="?name=backend" />);

    await waitFor(() => {
      expect(screen.getByTestId('component-name')).toHaveTextContent('backend');
    });

    expect(screen.getAllByTestId('component-name')).toHaveLength(1);
    expect(screen.queryByText('frontend')).not.toBeInTheDocument();
  });

  it('should render mixed components and groups with correct version and build columns', () => {
    useComponentGroupMock.mockReturnValue([
      {
        ...group,
        spec: {
          components: [
            { name: 'frontend', componentVersion: { name: 'frontend', version: 'main' } },
            { name: 'nested-group', kind: 'componentGroup' },
            { name: 'backend', componentVersion: { name: 'backend', version: 'release' } },
          ],
        },
      },
      true,
      undefined,
    ]);
    renderWithQueryClient(<TestedComponent />);

    // Should fetch only the components (not groups) from Component API
    expect(useComponentsByNameMock).toHaveBeenCalledWith('test-ns', ['frontend', 'backend'], true);

    const componentLinks = screen.getAllByTestId('component-name');
    expect(componentLinks).toHaveLength(3);
    expect(componentLinks[0]).toHaveTextContent('frontend');
    expect(componentLinks[1]).toHaveTextContent('nested-group');
    expect(componentLinks[2]).toHaveTextContent('backend');

    // Group link should go to group details
    expect(componentLinks[1]).toHaveAttribute('href', '/ns/test-ns/groups/nested-group');

    // Component links should go to component details
    expect(componentLinks[0]).toHaveAttribute('href', '/ns/test-ns/components/frontend');
    expect(componentLinks[2]).toHaveAttribute('href', '/ns/test-ns/components/backend');

    // Components should show version and builds
    const latestBuilds = screen.getAllByTestId('latest-push-build');
    expect(latestBuilds).toHaveLength(2);
    expect(latestBuilds[0]).toHaveTextContent('frontend/main');
    expect(latestBuilds[1]).toHaveTextContent('backend/release');

    // Group row should show "-" for version and latest build
    const cells = screen.getAllByRole('cell');
    const versionCells = cells.filter((cell) => cell.getAttribute('data-label') === 'Version');
    const latestBuildCells = cells.filter(
      (cell) => cell.getAttribute('data-label') === 'Latest build',
    );

    // Second row (index 1) is the group
    expect(versionCells[1]).toHaveTextContent('-');
    expect(latestBuildCells[1]).toHaveTextContent('-');
  });
});
