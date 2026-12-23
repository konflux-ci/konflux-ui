import { useParams } from 'react-router-dom';
import type { CellContext } from '@tanstack/react-table';
import { screen } from '@testing-library/react';
import { RouterParams } from '@routes/utils';
import { ReleaseKind } from '~/types';
import { mockUseNamespaceHook, renderWithQueryClientAndRouter } from '~/unit-test-utils';
import {
  APPLICATION_RELEASES_LIST_COLUMNS,
  RELEASES_LIST_COLUMNS,
  RELEASES_LIST_COLUMN_STATE_KEY,
  RELEASES_LIST_FILTERS,
} from '../releases-table-config';

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  const React = jest.requireActual('react');
  return {
    ...actual,
    useParams: jest.fn(),
    Link: ({
      children,
      to,
      state,
      ...props
    }: {
      children: React.ReactNode;
      to: string;
      state?: Record<string, unknown>;
    }) =>
      React.createElement(
        'a',
        {
          href: to,
          'data-back-button': state ? JSON.stringify(state) : undefined,
          ...props,
        },
        children,
      ),
  };
});

const mockedUseParams = jest.mocked(useParams) as jest.MockedFunction<
  () => { groupName?: string; applicationName?: string }
>;

const getColumn = (id: string) => RELEASES_LIST_COLUMNS.find((c) => c.id === id);

const renderCell = (id: string, release: ReleaseKind) => {
  const info = { row: { original: release } } as CellContext<ReleaseKind, unknown>;
  return renderWithQueryClientAndRouter(<>{getColumn(id)?.cell?.(info)}</>);
};

const baseRelease = {
  apiVersion: 'appstudio.redhat.com/v1alpha1',
  kind: 'Release',
  metadata: {
    name: 'release-one',
    namespace: 'test-ns',
    uid: 'uid-1',
    creationTimestamp: '2024-01-01T00:00:00Z',
    labels: {
      'appstudio.openshift.io/component': 'component-a',
    },
  },
  spec: {
    releasePlan: 'plan-a',
    snapshot: 'snapshot-a',
  },
  status: {
    startTime: '2024-01-01T00:00:00Z',
    completionTime: '2024-01-01T00:10:00Z',
    collectorsProcessing: {
      tenantCollectorsProcessing: { pipelineRun: 'tenant-ns/collector-pr' },
    },
    tenantProcessing: { pipelineRun: 'tenant-ns/tenant-pr' },
    managedProcessing: { pipelineRun: 'managed-ns/managed-pr' },
    finalProcessing: { pipelineRun: 'final-ns/final-pr' },
  },
} as unknown as ReleaseKind;

describe('releases-table-config', () => {
  beforeEach(() => {
    mockUseNamespaceHook('test-ns');
    mockedUseParams.mockReturnValue({});
  });

  it('should expose a stable column state key', () => {
    expect(RELEASES_LIST_COLUMN_STATE_KEY).toBe('releases-list');
  });

  it('should define name, release plan, and release snapshot search fields', () => {
    const [filter] = RELEASES_LIST_FILTERS;
    expect(filter.type).toBe('switchableSearch');
    expect(filter.fields.map((field) => field.label)).toEqual([
      'Name',
      'Release Plan',
      'Release Snapshot',
    ]);
  });

  it('should define all expected columns with name as non-hidable', () => {
    const ids = RELEASES_LIST_COLUMNS.map((c) => c.id);
    expect(ids).toEqual([
      'name',
      'created',
      'duration',
      'status',
      'component',
      'releasePlan',
      'releaseSnapshot',
      'tenantCollectorPipelineRun',
      'tenantPipelineRun',
      'managedPipelineRun',
      'finalPipelineRun',
    ]);
    expect(getColumn('name')?.nonHidable).toBe(true);
  });

  it('should make name and created sortable', () => {
    expect(getColumn('name')?.sortable).toBe(true);
    expect(getColumn('created')?.sortable).toBe(true);
  });

  it('should add a pinned actions column for the application releases list', () => {
    const actionsColumn =
      APPLICATION_RELEASES_LIST_COLUMNS[APPLICATION_RELEASES_LIST_COLUMNS.length - 1];
    expect(actionsColumn).toEqual(
      expect.objectContaining({
        id: 'actions',
        header: '',
        nonHidable: true,
        pinned: 'end',
      }),
    );
  });

  it('should resolve name, created, release plan and snapshot accessors', () => {
    expect(getColumn('name')?.accessorFn?.(baseRelease)).toBe('release-one');
    expect(getColumn('created')?.accessorFn?.(baseRelease)).toBe('2024-01-01T00:00:00Z');
    expect(getColumn('releasePlan')?.accessorFn?.(baseRelease)).toBe('plan-a');
    expect(getColumn('releaseSnapshot')?.accessorFn?.(baseRelease)).toBe('snapshot-a');
  });

  it('should resolve duration accessor and fall back to - without start time', () => {
    expect(getColumn('duration')?.accessorFn?.(baseRelease)).toBe('10 minutes');
    expect(getColumn('duration')?.accessorFn?.({ ...baseRelease, status: {} } as ReleaseKind)).toBe(
      '-',
    );
  });

  it('should resolve component accessor and fall back to - is covered by cell', () => {
    expect(getColumn('component')?.accessorFn?.(baseRelease)).toBe('component-a');
    expect(
      getColumn('component')?.accessorFn?.({
        ...baseRelease,
        metadata: { ...baseRelease.metadata, labels: {} },
      } as ReleaseKind),
    ).toBeUndefined();
  });

  it('should resolve pipeline run accessors to the run name only', () => {
    expect(getColumn('tenantCollectorPipelineRun')?.accessorFn?.(baseRelease)).toBe('collector-pr');
    expect(getColumn('tenantPipelineRun')?.accessorFn?.(baseRelease)).toBe('tenant-pr');
    expect(getColumn('managedPipelineRun')?.accessorFn?.(baseRelease)).toBe('managed-pr');
    expect(getColumn('finalPipelineRun')?.accessorFn?.(baseRelease)).toBe('final-pr');
  });

  it('should return undefined for missing pipeline runs', () => {
    const releaseWithoutRuns = {
      ...baseRelease,
      status: { startTime: '2024-01-01T00:00:00Z' },
    } as unknown as ReleaseKind;
    expect(
      getColumn('tenantCollectorPipelineRun')?.accessorFn?.(releaseWithoutRuns),
    ).toBeUndefined();
    expect(getColumn('tenantPipelineRun')?.accessorFn?.(releaseWithoutRuns)).toBeUndefined();
    expect(getColumn('managedPipelineRun')?.accessorFn?.(releaseWithoutRuns)).toBeUndefined();
    expect(getColumn('finalPipelineRun')?.accessorFn?.(releaseWithoutRuns)).toBeUndefined();
  });

  it('should link the release snapshot to the group snapshot details page', () => {
    mockedUseParams.mockReturnValue({ [RouterParams.groupName]: 'test-group' });
    renderCell('releaseSnapshot', baseRelease);
    expect(screen.getByRole('link', { name: 'snapshot-a' })).toHaveAttribute(
      'href',
      '/ns/test-ns/groups/test-group/snapshots/snapshot-a',
    );
  });

  it('should link application releases, snapshots, and components to application routes', () => {
    mockedUseParams.mockReturnValue({ [RouterParams.applicationName]: 'test-app' });

    const nameView = renderCell('name', baseRelease);
    expect(screen.getByRole('link', { name: 'release-one' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/test-app/releases/release-one',
    );
    nameView.unmount();

    const snapshotView = renderCell('releaseSnapshot', baseRelease);
    expect(screen.getByRole('link', { name: 'snapshot-a' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/test-app/snapshots/snapshot-a',
    );
    snapshotView.unmount();

    const componentView = renderCell('component', baseRelease);
    expect(screen.getByRole('link', { name: 'component-a' })).toHaveAttribute(
      'href',
      '/ns/test-ns/applications/test-app/components/component-a',
    );
    componentView.unmount();
  });

  it('should return "-" if no release snapshot is available', () => {
    mockedUseParams.mockReturnValue({ [RouterParams.groupName]: 'test-group' });
    renderCell('releaseSnapshot', {
      ...baseRelease,
      spec: { ...baseRelease.spec, snapshot: undefined },
    });
    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it.each([
    ['tenantCollectorPipelineRun', 'collector-pr', '/ns/tenant-ns/pipelineruns/collector-pr'],
    ['tenantPipelineRun', 'tenant-pr', '/ns/tenant-ns/pipelineruns/tenant-pr'],
    ['managedPipelineRun', 'managed-pr', '/ns/managed-ns/pipelineruns/managed-pr'],
    ['finalPipelineRun', 'final-pr', '/ns/final-ns/pipelineruns/final-pr'],
  ])('should link %s to the pipeline run details page', (columnId, prName, expectedHref) => {
    mockedUseParams.mockReturnValue({ [RouterParams.groupName]: 'test-group' });
    renderCell(columnId, baseRelease);
    expect(screen.getByRole('link', { name: prName })).toHaveAttribute('href', expectedHref);
  });

  it('should add back-navigation state to cross-namespace managed pipeline links', () => {
    mockedUseParams.mockReturnValue({ [RouterParams.applicationName]: 'test-app' });
    renderCell('managedPipelineRun', baseRelease);

    expect(screen.getByRole('link', { name: 'managed-pr' })).toHaveAttribute(
      'data-back-button',
      JSON.stringify({
        backButtonLink: '/ns/test-ns/applications/test-app/releases',
        backButtonText: 'Back to release list',
      }),
    );
  });

  it.each([
    'tenantCollectorPipelineRun',
    'tenantPipelineRun',
    'managedPipelineRun',
    'finalPipelineRun',
  ])('should render - in %s cell for missing pipeline runs', (columnId) => {
    const releaseWithoutRuns = {
      ...baseRelease,
      status: { startTime: '2024-01-01T00:00:00Z' },
    } as unknown as ReleaseKind;
    renderCell(columnId, releaseWithoutRuns);
    expect(screen.getByText('-')).toBeInTheDocument();
  });
});
