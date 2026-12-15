import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import PipelineRunsListViewV2 from '~/components/PipelineRun/PipelineRunListView/PipelineRunsListViewV2';
import { PipelineRunLabel, PipelineRunType, runStatus } from '~/consts/pipelinerun';
import { useIsOnFeatureFlag } from '~/feature-flags/hooks';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { useKarchScanResults, useScanResults } from '~/hooks/useScanResults';
import { NAMESPACE_PIPELINE_RUN_DETAILS_PATH } from '~/routes/paths';
import { useInfiniteScroll } from '~/shared/components/TableV2/hooks/useInfiniteScroll';
import { PipelineRunKind } from '~/types';
import {
  mockUseNamespaceHook,
  renderWithQueryClientAndRouter,
  setupVirtualizerMock,
} from '~/unit-test-utils';
import { pipelineRunMetadataSchema } from '~/utils/pipelinerun-metadata';

jest.mock('@tanstack/react-virtual', () => ({ useVirtualizer: jest.fn() }));
jest.mock('~/shared/components/TableV2/hooks/useInfiniteScroll', () => ({
  useInfiniteScroll: jest.fn(),
}));
jest.mock('~/hooks/useComponentsV2', () => ({ useComponentV2: jest.fn() }));
jest.mock('~/hooks/usePipelineRunsV2', () => ({ usePipelineRunsV2: jest.fn() }));
jest.mock('~/hooks/useScanResults', () => ({
  useKarchScanResults: jest.fn(() => [null, true]),
  useScanResults: jest.fn(() => [null, true]),
}));
jest.mock('~/feature-flags/hooks', () => ({
  ...jest.requireActual('~/feature-flags/hooks'),
  useIsOnFeatureFlag: jest.fn(),
}));
jest.mock('~/hooks/usePipelineRunTestOutputResult', () => ({
  usePipelineRunTestOutputResult: () => [null, false],
}));
jest.mock('~/components/PipelineRun/PipelineRunListView/pipelinerun-actions', () => ({
  usePipelinerunActionsLazy: () => [[], jest.fn()],
}));

const mockUseComponent = jest.mocked(useComponentV2);
const mockUsePipelineRuns = jest.mocked(usePipelineRunsV2);
const mockUseKarchScanResults = jest.mocked(useKarchScanResults);
const mockUseScanResults = jest.mocked(useScanResults);
const mockUseIsOnFeatureFlag = jest.mocked(useIsOnFeatureFlag);
const mockUseInfiniteScroll = jest.mocked(useInfiniteScroll);

const KONFLUX_COMPONENT_LABEL = pipelineRunMetadataSchema.component.konflux.key;
const KONFLUX_PIPELINE_TYPE_LABEL = pipelineRunMetadataSchema.pipelineType.konflux.key;
const KONFLUX_COMPONENT_VERSION_ANNOTATION = pipelineRunMetadataSchema.componentVersion.konflux.key;

const pipelineRuns: PipelineRunKind[] = [
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1',
    metadata: {
      name: 'basic-node-js-first',
      namespace: 'test',
      uid: 'uid-first',
      labels: {
        [KONFLUX_COMPONENT_LABEL]: 'sample-component',
        [KONFLUX_PIPELINE_TYPE_LABEL]: PipelineRunType.TEST,
      },
      annotations: { [KONFLUX_COMPONENT_VERSION_ANNOTATION]: 'main' },
    },
    spec: {},
    status: {
      pipelineSpec: { tasks: [] },
      startTime: '2022-08-05T16:23:43Z',
      completionTime: '2022-08-05T16:30:43Z',
      conditions: [{ status: 'True', type: 'Succeeded' }],
    },
  },
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1',
    metadata: {
      name: 'basic-node-js-second',
      namespace: 'test',
      uid: 'uid-second',
      labels: {
        [KONFLUX_COMPONENT_LABEL]: 'sample-component',
        [KONFLUX_PIPELINE_TYPE_LABEL]: PipelineRunType.BUILD,
      },
      annotations: { [KONFLUX_COMPONENT_VERSION_ANNOTATION]: 'release-2.0' },
    },
    spec: {},
    status: { pipelineSpec: { tasks: [] } },
  },
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1',
    metadata: {
      name: 'basic-node-js-third',
      namespace: 'test',
      uid: 'uid-third',
      labels: {
        [KONFLUX_COMPONENT_LABEL]: 'sample-component',
        [KONFLUX_PIPELINE_TYPE_LABEL]: PipelineRunType.BUILD,
      },
    },
    spec: {},
    status: {
      pipelineSpec: { tasks: [] },
      startTime: '2022-08-04T16:23:43Z',
      completionTime: '2022-08-04T16:30:43Z',
      conditions: [{ status: 'True', type: 'Succeeded' }],
    },
  },
];

const mockComponent = {
  metadata: { name: 'sample-component', creationTimestamp: '2022-01-01T00:00:00Z' },
  spec: {
    source: {
      versions: [
        { name: 'release-2.0', revision: 'release-2.0' },
        { name: 'main', revision: 'main' },
      ],
    },
  },
};

const mockPipelineRunsResult = (
  runs: PipelineRunKind[] | undefined,
  {
    loaded = true,
    error = null as unknown,
    hasNextPage = false,
    isFetchingNextPage = false,
    getNextPage = jest.fn(),
  } = {},
) =>
  mockUsePipelineRuns.mockReturnValue([
    runs,
    loaded,
    error,
    getNextPage,
    { hasNextPage, isFetchingNextPage },
  ] as unknown as ReturnType<typeof usePipelineRunsV2>);

const renderView = ({
  versionName,
  searchParams = '',
}: { versionName?: string; searchParams?: string } = {}) =>
  renderWithQueryClientAndRouter(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <PipelineRunsListViewV2 componentName="sample-component" versionName={versionName} />
    </NuqsTestingAdapter>,
  );

const getRowNames = () =>
  within(screen.getByRole('grid', { name: 'Pipeline runs' }))
    .getAllByTestId('table-row')
    .map((row) => within(row).getByRole('link').textContent);

const filterParam = (values: string[]) => encodeURIComponent(JSON.stringify(values));

describe('PipelineRunsListViewV2', () => {
  mockUseNamespaceHook('test-ns');

  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();
    setupVirtualizerMock();
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    mockUseComponent.mockReturnValue([mockComponent, true, undefined] as unknown as ReturnType<
      typeof useComponentV2
    >);
    mockUseIsOnFeatureFlag.mockReturnValue(true);
    mockPipelineRunsResult(pipelineRuns);
  });

  it('fetches runs with the new-model component selector and version filter', () => {
    renderView({ versionName: 'main' });
    expect(mockUsePipelineRuns).toHaveBeenCalledWith('test-ns', {
      selector: {
        filterByCreationTimestampAfter: '2022-01-01T00:00:00Z',
        filterByName: undefined,
        matchLabels: { [KONFLUX_COMPONENT_LABEL]: 'sample-component' },
      },
      filter: expect.stringContaining(KONFLUX_COMPONENT_VERSION_ANNOTATION),
    });
  });

  it('renders the reused pipeline-run columns in TableV2 without the component column', () => {
    renderView();
    expect(screen.getByRole('grid', { name: 'Pipeline runs' })).toBeInTheDocument();
    for (const header of [
      'Name',
      'Started',
      'Vulnerabilities',
      'Duration',
      'Status',
      'Test output',
      'Type',
      'Trigger / Reference',
    ]) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
    expect(screen.queryByRole('columnheader', { name: 'Component' })).not.toBeInTheDocument();
    expect(getRowNames()).toEqual([
      'basic-node-js-first',
      'basic-node-js-third',
      'basic-node-js-second',
    ]);
  });

  it('links runs to the namespace-scoped pipeline run details page', () => {
    renderView();
    expect(screen.getByRole('link', { name: 'basic-node-js-first' })).toHaveAttribute(
      'href',
      NAMESPACE_PIPELINE_RUN_DETAILS_PATH.createPath({
        workspaceName: 'test',
        pipelineRunName: 'basic-node-js-first',
      }),
    );
  });

  it('sorts the type column by the new-model type label', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByTestId('sort-dropdown'));
    await user.click(screen.getByRole('option', { name: 'Type' }));
    expect(getRowNames()).toEqual([
      'basic-node-js-third',
      'basic-node-js-second',
      'basic-node-js-first',
    ]);
  });

  it('reads vulnerability scan eligibility from new-model labels', () => {
    renderView();
    expect(mockUseKarchScanResults).toHaveBeenCalledWith('basic-node-js-third');
    expect(mockUseKarchScanResults).not.toHaveBeenCalledWith('basic-node-js-first');
    expect(mockUseScanResults).not.toHaveBeenCalledWith('basic-node-js-third');
  });

  it('reads vulnerability scan results from Tekton Results when KubeArchive TaskRuns are off', () => {
    mockUseIsOnFeatureFlag.mockReturnValue(false);
    renderView();
    expect(mockUseIsOnFeatureFlag).toHaveBeenCalledWith('taskruns-kubearchive');
    expect(mockUseScanResults).toHaveBeenCalledWith('basic-node-js-third');
    expect(mockUseKarchScanResults).not.toHaveBeenCalledWith('basic-node-js-third');
  });

  it('filters runs by the version in the route using the V2 version annotation', () => {
    renderView({ versionName: 'main' });
    expect(getRowNames()).toEqual(['basic-node-js-first']);
  });

  it('offers the component CR versions in the version multi-select', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByTestId('multi-select-filter-version'));
    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('main')).toBeInTheDocument();
    expect(within(menu).getByText('release-2.0')).toBeInTheDocument();
  });

  it('filters runs by the selected versions', () => {
    renderView({ searchParams: `?version=${filterParam(['release-2.0'])}` });
    expect(getRowNames()).toEqual(['basic-node-js-second']);
  });

  it('omits the version filter inside a component version', () => {
    renderView({ versionName: 'main', searchParams: `?version=${filterParam(['release-2.0'])}` });
    expect(screen.queryByTestId('multi-select-filter-version')).not.toBeInTheDocument();
    expect(getRowNames()).toEqual(['basic-node-js-first']);
  });

  it('filters by the new-model type label on the client', () => {
    renderView({ searchParams: `?type=${filterParam([PipelineRunType.BUILD])}` });
    expect(getRowNames()).toEqual(['basic-node-js-third', 'basic-node-js-second']);
    expect(mockUsePipelineRuns).toHaveBeenLastCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: expect.not.objectContaining({ matchExpressions: expect.anything() }),
      }),
    );
  });

  it('filters by status', () => {
    renderView({ searchParams: `?status=${filterParam([runStatus.Succeeded])}` });
    expect(getRowNames()).toEqual(['basic-node-js-first', 'basic-node-js-third']);
  });

  it('sends the event type filter to the API', () => {
    renderView({ searchParams: `?eventType=${filterParam(['push'])}` });
    expect(mockUsePipelineRuns).toHaveBeenLastCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: expect.objectContaining({
          matchExpressions: [
            { key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL, operator: 'In', values: ['push'] },
          ],
        }),
      }),
    );
  });

  it('shows the filtered empty state and clears filters', async () => {
    const user = userEvent.setup();
    renderView({ searchParams: '?name=missing' });
    expect(mockUsePipelineRuns).toHaveBeenLastCalledWith(
      'test-ns',
      expect.objectContaining({ selector: expect.objectContaining({ filterByName: 'missing' }) }),
    );
    expect(screen.getByText('No results found')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear all filters' })[0]);
    expect(await screen.findByRole('link', { name: 'basic-node-js-first' })).toBeInTheDocument();
  });

  it('sorts rows through the sort dropdown', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByTestId('sort-dropdown'));
    await user.click(screen.getByRole('option', { name: 'Name' }));
    expect(getRowNames()).toEqual([
      'basic-node-js-first',
      'basic-node-js-second',
      'basic-node-js-third',
    ]);
  });

  it('wires pagination into TableV2 infinite scroll without a load-more button', () => {
    const getNextPage = jest.fn();
    mockPipelineRunsResult(pipelineRuns, { hasNextPage: true, getNextPage });
    renderView();
    expect(mockUseInfiniteScroll).toHaveBeenCalledWith(
      expect.objectContaining({ hasNextPage: true, fetchNextPage: getNextPage }),
    );
    expect(screen.queryByRole('button', { name: /Load more/ })).not.toBeInTheDocument();
  });

  it('keeps loading archive pages while no run matches the route version', () => {
    const getNextPage = jest.fn();
    mockPipelineRunsResult(pipelineRuns, { hasNextPage: true, getNextPage });
    renderView({ versionName: 'missing-version' });
    expect(getNextPage).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
  });

  it('keeps loading archive pages while client filters hide every route version run', () => {
    const getNextPage = jest.fn();
    mockPipelineRunsResult(pipelineRuns, { hasNextPage: true, getNextPage });
    renderView({
      versionName: 'main',
      searchParams: `?type=${filterParam([PipelineRunType.BUILD])}`,
    });
    expect(getNextPage).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
  });

  it('waits for the in-flight archive page before requesting another', () => {
    const getNextPage = jest.fn();
    mockPipelineRunsResult(pipelineRuns, {
      hasNextPage: true,
      isFetchingNextPage: true,
      getNextPage,
    });
    renderView({ versionName: 'missing-version' });
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('stops requesting archive pages after a page fetch fails', () => {
    const getNextPage = jest.fn();
    mockPipelineRunsResult(pipelineRuns, {
      hasNextPage: true,
      getNextPage,
      error: { code: 504, message: 'Gateway Timeout' },
    });
    renderView({ versionName: 'missing-version' });
    expect(getNextPage).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Couldn't load pipeline history \(request timed out\)/),
    ).toBeInTheDocument();
  });

  it('shows the no-data state once archive history has no runs for the route version', () => {
    const getNextPage = jest.fn();
    mockPipelineRunsResult(pipelineRuns, { hasNextPage: false, getNextPage });
    renderView({ versionName: 'missing-version' });
    expect(getNextPage).not.toHaveBeenCalled();
    expect(screen.getByText('Keep tabs on components and activity')).toBeInTheDocument();
  });

  it('does not prefetch archive pages when the route version has matching runs', () => {
    const getNextPage = jest.fn();
    mockPipelineRunsResult(pipelineRuns, { hasNextPage: true, getNextPage });
    renderView({ versionName: 'main' });
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('renders the loading skeleton', () => {
    mockPipelineRunsResult([], { loaded: false });
    renderView();
    expect(screen.getByTestId('table-skeleton')).toBeInTheDocument();
  });

  it.each<{ runs: PipelineRunKind[] | undefined }>([{ runs: [] }, { runs: undefined }])(
    'renders the no-data empty state for $runs runs',
    ({ runs }) => {
      mockPipelineRunsResult(runs);
      renderView();
      expect(screen.getByText('Keep tabs on components and activity')).toBeInTheDocument();
      expect(screen.queryByTestId('sort-dropdown')).not.toBeInTheDocument();
    },
  );

  it('renders the API error state', () => {
    mockPipelineRunsResult([], { error: { code: 500, message: 'Internal Server Error' } });
    renderView();
    expect(screen.getByText('Unable to load pipeline runs')).toBeInTheDocument();
    expect(screen.getByText('Internal Server Error')).toBeInTheDocument();
  });

  it('renders a context-specific message for pipeline run timeouts', () => {
    mockPipelineRunsResult([], { error: { code: 504, message: 'Gateway Timeout' } });
    renderView();
    expect(
      screen.getByText(/Couldn't load pipeline history \(request timed out\)/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Gateway Timeout')).not.toBeInTheDocument();
  });

  it('renders component errors without the pipeline timeout message', () => {
    mockUseComponent.mockReturnValue([
      undefined,
      true,
      { code: 504, message: 'Gateway Timeout' },
    ] as unknown as ReturnType<typeof useComponentV2>);
    renderView();
    expect(screen.getByText('Unable to load pipeline runs')).toBeInTheDocument();
    expect(screen.getByText('Gateway Timeout')).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't load pipeline history/)).not.toBeInTheDocument();
    expect(mockUsePipelineRuns).toHaveBeenCalledWith(null, expect.anything());
  });
});
