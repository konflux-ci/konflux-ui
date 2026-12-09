import * as React from 'react';
import { screen, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { PipelineRunKind } from '~/types';
import {
  mockUseNamespaceHook,
  renderWithQueryClientAndRouter,
  setupVirtualizerMock,
} from '~/unit-test-utils';
import CommitsList from '../CommitsList';

jest.mock('@tanstack/react-virtual', () => ({ useVirtualizer: jest.fn() }));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

jest.mock('~/hooks/useComponentsV2', () => ({ useComponentV2: jest.fn() }));
jest.mock('~/hooks/usePipelineRunsV2', () => ({ usePipelineRunsV2: jest.fn() }));

const useComponentV2Mock = useComponentV2 as jest.Mock;
const usePipelineRunsV2Mock = usePipelineRunsV2 as jest.Mock;
mockUseNamespaceHook('test-ns');

const component = {
  metadata: {
    name: 'my-component',
    namespace: 'test-ns',
    creationTimestamp: '2024-01-01T00:00:00Z',
  },
  spec: { source: { versions: [{ name: 'main' }, { name: 'other' }] } },
};

const buildRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'build-run',
    namespace: 'test-ns',
    uid: 'build-uid',
    creationTimestamp: '2024-02-01T00:00:00Z',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
      'pipelines.konflux-ci.dev/type': 'build',
      'pipelinesascode.tekton.dev/sha': 'abc123',
    },
    annotations: {
      'build.konflux-ci.dev/version': 'main',
      'pipelinesascode.tekton.dev/sha-title': 'Add feature',
      'build.appstudio.redhat.com/target_branch': 'main',
      'pipelinesascode.tekton.dev/sender': 'dev',
    },
  },
  spec: {},
  status: {
    pipelineSpec: { tasks: [] },
    conditions: [{ type: 'Succeeded', status: 'True', reason: 'Completed' }],
    startTime: '2024-02-01T00:01:00Z',
  },
} as PipelineRunKind;

const testRun = {
  ...buildRun,
  metadata: {
    ...buildRun.metadata,
    name: 'test-run',
    uid: 'test-uid',
    labels: {
      ...buildRun.metadata.labels,
      'pipelines.konflux-ci.dev/type': 'test',
    },
  },
  status: {
    pipelineSpec: { tasks: [] },
    conditions: [{ type: 'Succeeded', status: 'False', reason: 'Failed' }],
    startTime: '2024-02-01T00:02:00Z',
  },
} as PipelineRunKind;

const renderList = (searchParams = '') =>
  renderWithQueryClientAndRouter(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <CommitsList componentName="my-component" />
    </NuqsTestingAdapter>,
  );

describe('CommitsList', () => {
  beforeEach(() => {
    setupVirtualizerMock();
    useComponentV2Mock.mockReturnValue([component, true, undefined]);
    usePipelineRunsV2Mock.mockReturnValue([
      [buildRun, testRun],
      true,
      undefined,
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('queries revised-model PipelineRuns by component and creation timestamp', () => {
    renderList();

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: expect.objectContaining({
          matchLabels: expect.objectContaining({
            'build.konflux-ci.dev/component': 'my-component',
          }),
          filterByCreationTimestampAfter: '2024-01-01T00:00:00Z',
        }),
      }),
    );
  });

  it('derives one commit row from BUILD runs and status from all matching runs', async () => {
    renderList();

    expect(await screen.findByRole('link', { name: /Add feature/i })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/my-component/commits/abc123',
    );
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.queryByText('test-run')).not.toBeInTheDocument();
  });

  it('passes the commit SHA filter to the PipelineRun query selector', () => {
    renderList('?commitSearch=%20abc123%20');

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(
      'test-ns',
      expect.objectContaining({
        selector: expect.objectContaining({ filterByCommit: 'abc123' }),
      }),
    );
    expect(usePipelineRunsV2Mock.mock.calls[0][1]).not.toHaveProperty('commitSearchTerm');
  });

  it('keeps loading a SHA-filtered commit until every page is read', () => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [buildRun],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    renderList('?commitSearch=abc123');

    expect(getNextPage).toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: /Add feature/i })).not.toBeInTheDocument();
  });

  it('filters by status', async () => {
    renderList('?status=%5B%22Succeeded%22%5D');

    await waitFor(() => expect(screen.getByText('No results found')).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Add feature/i })).not.toBeInTheDocument();
  });

  it('filters by component version', async () => {
    renderList('?version=%5B%22other%22%5D');

    await waitFor(() => expect(screen.getByText('No results found')).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Add feature/i })).not.toBeInTheDocument();
  });

  it('keeps commits from the selected component version', async () => {
    renderList('?version=%5B%22main%22%5D');

    expect(await screen.findByRole('link', { name: /Add feature/i })).toBeInTheDocument();
  });

  it('fetches more pages until enough commit rows are available', () => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [testRun],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    renderList();

    expect(getNextPage).toHaveBeenCalled();
    expect(screen.queryByText('Monitor your CI/CD activity in one place')).not.toBeInTheDocument();
  });

  it('does not fetch another page while one is in flight', () => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [buildRun],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: true },
    ]);
    renderList();

    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('shows component errors', () => {
    useComponentV2Mock.mockReturnValue([undefined, true, new Error('component failed')]);
    renderList();

    expect(screen.getByText('Unable to load commits')).toBeInTheDocument();
  });

  it('shows PipelineRun errors', () => {
    usePipelineRunsV2Mock.mockReturnValue([
      [],
      true,
      new Error('pipeline run failed'),
      undefined,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    renderList();

    expect(screen.getByText('Unable to load commits')).toBeInTheDocument();
  });
});
