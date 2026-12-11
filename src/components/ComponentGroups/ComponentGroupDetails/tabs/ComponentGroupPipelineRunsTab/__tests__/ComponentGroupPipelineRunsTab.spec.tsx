import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { ComponentGroupPipelineRunsTab } from '~/components/ComponentGroups/ComponentGroupDetails/tabs/ComponentGroupPipelineRunsTab';
import { PipelineRunLabel, PipelineRunType, runStatus } from '~/consts/pipelinerun';
import { useComponentGroup } from '~/hooks/useComponentGroups';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { ComponentGroupKind, PipelineRunKind } from '~/types';
import {
  createUseParamsMock,
  mockUseNamespaceHook,
  renderWithQueryClientAndRouter,
  setupVirtualizerMock,
} from '~/unit-test-utils';

jest.mock('@tanstack/react-virtual', () => ({ useVirtualizer: jest.fn() }));
jest.mock('~/hooks/useTaskRunsV2', () => ({ useTaskRunsForPipelineRuns: () => [[], true] }));
jest.mock('~/hooks/useComponentGroups', () => ({ useComponentGroup: jest.fn() }));
jest.mock('~/hooks/usePipelineRunsV2', () => ({ usePipelineRunsV2: jest.fn() }));
jest.mock('~/hooks/useScanResults', () => ({
  useKarchScanResults: () => [null, true],
  useScanResults: () => [null, true],
}));
jest.mock('~/hooks/usePipelineRunTestOutputResult', () => ({
  usePipelineRunTestOutputResult: () => [null, false],
}));
jest.mock('~/components/PipelineRun/PipelineRunListView/pipelinerun-actions', () => ({
  usePipelinerunActionsLazy: () => [[], jest.fn()],
}));
jest.mock('~/feature-flags/hooks', () => ({
  ...jest.requireActual('~/feature-flags/hooks'),
  IfFeature: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockUseComponentGroup = jest.mocked(useComponentGroup);
const group: ComponentGroupKind = {
  apiVersion: 'appstudio.redhat.com/v1beta2',
  kind: 'ComponentGroup',
  metadata: { name: 'test-group' },
  spec: {
    components: [
      { name: 'my-component', componentVersion: { name: 'main', version: 'git-revision' } },
      { name: 'other-component', componentVersion: { name: 'release' } },
    ],
  },
};
const componentExpressions = [
  {
    key: 'build.konflux-ci.dev/component',
    operator: 'In',
    values: ['my-component', 'other-component'],
  },
];
const mockUsePipelineRuns = jest.mocked(usePipelineRunsV2);
const mockParams = createUseParamsMock({ groupName: 'test-group' });
mockUseNamespaceHook('test-ns');

const runs: PipelineRunKind[] = [
  {
    apiVersion: 'tekton.dev/v1',
    kind: 'PipelineRun',
    metadata: {
      name: 'component-build',
      namespace: 'test-ns',
      uid: 'build-uid',
      labels: {
        'build.konflux-ci.dev/component': 'my-component',
        'pipelines.konflux-ci.dev/type': PipelineRunType.BUILD,
      },
      annotations: { 'build.konflux-ci.dev/version': 'main' },
    },
    spec: {},
    status: {
      pipelineSpec: { tasks: [] },
      conditions: [{ type: 'Succeeded', status: 'Unknown', reason: 'Running' }],
    },
  },
  {
    apiVersion: 'tekton.dev/v1',
    kind: 'PipelineRun',
    metadata: {
      name: 'integration-test',
      namespace: 'test-ns',
      uid: 'test-uid',
      labels: {
        [PipelineRunLabel.COMPONENT_GROUP]: 'test-group',
        'build.konflux-ci.dev/component': 'other-component',
        'pipelines.konflux-ci.dev/type': PipelineRunType.TEST,
      },
      annotations: { 'build.konflux-ci.dev/version': 'release' },
    },
    spec: {},
    status: {
      pipelineSpec: { tasks: [] },
      conditions: [{ type: 'Succeeded', status: 'False', reason: 'Failed' }],
    },
  },
];

const renderTab = (searchParams = '') =>
  renderWithQueryClientAndRouter(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <ComponentGroupPipelineRunsTab />
    </NuqsTestingAdapter>,
  );

describe('ComponentGroupPipelineRunsTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupVirtualizerMock();
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    mockParams.mockReturnValue({ groupName: 'test-group' });
    mockUseComponentGroup.mockReturnValue([group, true, undefined]);
    mockUsePipelineRuns.mockReturnValue([
      runs,
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
  });

  it('fetches component and version labels without requiring a group label and renders columns', () => {
    renderTab();
    expect(mockUsePipelineRuns).toHaveBeenCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: {
          matchExpressions: componentExpressions,
        },
        filter: expect.stringContaining('build.konflux-ci.dev/version'),
      }),
    );
    expect(screen.getByRole('grid', { name: 'Pipeline runs' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'component-build' })).toHaveAttribute(
      'href',
      '/ns/test-ns/pipelineruns/component-build',
    );
    expect(screen.getByRole('link', { name: 'integration-test' })).toBeInTheDocument();
    for (const header of [
      'Name',
      'Started',
      'Vulnerabilities',
      'Duration',
      'Status',
      'Test output',
      'Type',
      'Component',
      'Trigger / Reference',
    ]) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
  });

  it('renders the real component name for konflux-only runs', () => {
    // Regression guard: this tab queries with style 'konflux' (konflux-only
    // runs), so its Table must declare that style in meta — otherwise
    // plrComponentColumn (and plrTypeColumn) default to reading the legacy
    // binding and render '-' for every row.
    renderTab();
    expect(screen.getByText('my-component')).toBeInTheDocument();
    expect(screen.getByText('other-component')).toBeInTheDocument();
  });

  it('does not fetch namespace-wide runs when the group is missing', () => {
    mockParams.mockReturnValue({});
    renderTab();
    expect(mockUsePipelineRuns).toHaveBeenCalledWith(null, expect.anything());
  });

  it('removes runs whose individual labels match but whose pair is outside the group', () => {
    const mismatched = {
      ...runs[0],
      metadata: {
        ...runs[0].metadata,
        name: 'cross-pair',
        uid: 'cross-pair',
        annotations: { 'build.konflux-ci.dev/version': 'release' },
      },
    };
    mockUsePipelineRuns.mockReturnValue([
      [...runs, mismatched],
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByRole('link', { name: 'component-build' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'cross-pair' })).not.toBeInTheDocument();
  });

  it('waits for the group before querying runs', () => {
    mockUseComponentGroup.mockReturnValue([null, false, undefined]);
    renderTab();
    expect(mockUsePipelineRuns).toHaveBeenCalledWith(null, expect.anything());
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
  });

  it('shows group errors without querying pipeline runs', () => {
    mockUseComponentGroup.mockReturnValue([null, true, { code: 500 }]);
    renderTab();
    expect(mockUsePipelineRuns).toHaveBeenCalledWith(null, expect.anything());
    expect(screen.getByText('Unable to load component group')).toBeInTheDocument();
  });

  it.each<{ components: ComponentGroupKind['spec']['components'] }>([
    { components: [] },
    { components: [{ name: 'nested', kind: 'componentGroup' }] },
    { components: [{ name: 'unversioned' }] },
  ])('shows an empty state without a broad query for group references %j', ({ components }) => {
    mockUseComponentGroup.mockReturnValue([{ ...group, spec: { components } }, true, undefined]);
    mockUsePipelineRuns.mockReturnValue([
      [],
      false,
      null,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(mockUsePipelineRuns).toHaveBeenCalledWith(null, expect.anything());
    expect(screen.getByText('No pipeline runs')).toBeInTheDocument();
  });

  it('keeps the load-more button reachable when matches exist and more pages remain', async () => {
    const user = userEvent.setup();
    const fetchNextPage = jest.fn();
    mockUsePipelineRuns.mockReturnValue([
      runs,
      true,
      undefined,
      fetchNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByRole('link', { name: 'component-build' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more pipeline runs' }));
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('keeps application run links on the existing application route', () => {
    mockUsePipelineRuns.mockReturnValue([
      [
        {
          ...runs[0],
          metadata: {
            ...runs[0].metadata,
            labels: { ...runs[0].metadata.labels, [PipelineRunLabel.APPLICATION]: 'app' },
          },
        },
      ],
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByRole('link', { name: 'component-build' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/app/pipelineruns/component-build',
    );
  });

  it('excludes runs of other versions', () => {
    mockUsePipelineRuns.mockReturnValue([
      [
        {
          ...runs[0],
          metadata: {
            ...runs[0].metadata,
            name: 'wrong-version-run',
            uid: 'wrong-version-uid',
            annotations: { 'build.konflux-ci.dev/version': 'not-in-map' },
          },
        },
      ],
      true,
      undefined,
      jest.fn(),
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.queryByRole('link', { name: 'wrong-version-run' })).not.toBeInTheDocument();
  });

  it('fetches the next page while the pair-filtered list is empty', () => {
    const fetchNextPage = jest.fn();
    mockUseComponentGroup.mockReturnValue([
      {
        ...group,
        spec: { components: [{ name: 'my-component', componentVersion: { name: 'release' } }] },
      },
      true,
      undefined,
    ]);
    mockUsePipelineRuns.mockReturnValue([
      runs,
      true,
      undefined,
      fetchNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(fetchNextPage).toHaveBeenCalled();
  });

  it('shows loading while scanning for pair-matching runs', () => {
    mockUseComponentGroup.mockReturnValue([
      {
        ...group,
        spec: { components: [{ name: 'my-component', componentVersion: { name: 'release' } }] },
      },
      true,
      undefined,
    ]);
    mockUsePipelineRuns.mockReturnValue([
      runs,
      true,
      undefined,
      jest.fn(),
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('No pipeline runs')).not.toBeInTheDocument();
  });

  it('shows the loading state', () => {
    mockUsePipelineRuns.mockReturnValue([
      [],
      false,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
    expect(screen.queryByRole('grid', { name: 'Pipeline runs' })).not.toBeInTheDocument();
  });

  it('shows API errors', () => {
    mockUsePipelineRuns.mockReturnValue([
      [],
      true,
      { code: 500 },
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByText('Unable to load pipeline runs')).toBeInTheDocument();
  });

  it('shows API errors during a scan instead of looping fetches', () => {
    const fetchNextPage = jest.fn();
    mockUseComponentGroup.mockReturnValue([
      {
        ...group,
        spec: { components: [{ name: 'my-component', componentVersion: { name: 'release' } }] },
      },
      true,
      undefined,
    ]);
    mockUsePipelineRuns.mockReturnValue([
      runs,
      true,
      { code: 500 },
      fetchNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByText('Unable to load pipeline runs')).toBeInTheDocument();
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it('shows a group-specific empty state', () => {
    mockUsePipelineRuns.mockReturnValue([
      [],
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab();
    expect(screen.getByText('No pipeline runs')).toBeInTheDocument();
    expect(
      screen.getByText('No pipeline runs have been created for this component group yet.'),
    ).toBeInTheDocument();
  });

  it('filters by name and clears an unmatched filter', async () => {
    const user = userEvent.setup();
    renderTab('?name=missing');
    expect(screen.getByText('No results found')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear all filters' })[0]);
    expect(await screen.findByRole('link', { name: 'component-build' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'COMPONENT');
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'integration-test' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: 'component-build' })).toBeInTheDocument();
  });

  it('filters status using the URL state', () => {
    renderTab(`?status=${encodeURIComponent(JSON.stringify([runStatus.Running]))}`);
    expect(screen.getByRole('link', { name: 'component-build' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'integration-test' })).not.toBeInTheDocument();
  });

  it('adds type and event filters to the group selector', () => {
    renderTab('?type=%5B%22build%22%5D&eventType=%5B%22push%22%5D');
    expect(mockUsePipelineRuns).toHaveBeenCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: {
          matchExpressions: [
            ...componentExpressions,
            { key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL, operator: 'In', values: ['push'] },
          ],
          matchLabels: { 'pipelines.konflux-ci.dev/type': 'build' },
        },
      }),
    );
  });

  it('shows a clearable empty state when API filters return no runs', async () => {
    const user = userEvent.setup();
    mockUsePipelineRuns.mockReturnValue([
      [],
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderTab('?type=%5B%22final%22%5D');
    expect(screen.getByText('No results found')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear all filters' })[0]);
    expect(mockUsePipelineRuns).toHaveBeenLastCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: {
          matchExpressions: componentExpressions,
        },
      }),
    );
  });

  it.each(['', '?name=not-on-this-page'])(
    'keeps older runs reachable with filters %s',
    async (searchParams) => {
      const user = userEvent.setup();
      const fetchNextPage = jest.fn();
      mockUsePipelineRuns.mockReturnValue([
        runs,
        true,
        undefined,
        fetchNextPage,
        { hasNextPage: true, isFetchingNextPage: false },
      ]);
      renderTab(searchParams);
      await user.click(screen.getByRole('button', { name: 'Load more pipeline runs' }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    },
  );

  it('disables loading more while a page is being fetched', () => {
    mockUsePipelineRuns.mockReturnValue([
      runs,
      true,
      undefined,
      jest.fn(),
      { hasNextPage: true, isFetchingNextPage: true },
    ]);
    renderTab();
    expect(screen.getByRole('button', { name: /Load more pipeline runs/ })).toBeDisabled();
  });
});
