import { fireEvent, waitFor } from '@testing-library/react';
import { PipelineRunColumnKeys } from '~/consts/pipeline';
import { useIsOnFeatureFlag } from '~/feature-flags/hooks';
import { useTaskRunsForPipelineRuns } from '~/hooks/useTaskRunsV2';
import { useKueueQueuePositionForPipelineRun } from '~/kueue/kueue-hooks';
import { useCurrentTime } from '~/shared/hooks/useCurrentTime';
import { renderWithQueryClient } from '~/unit-test-utils/mock-react-query';
import { DataState, testPipelineRuns } from '../../../../__data__/pipelinerun-data';
import { createK8sWatchResourceMock } from '../../../../utils/test-utils';
import {
  PipelineRunListRowWithColumns,
  PipelineRunListRowWithVulnerabilities,
} from '../PipelineRunListRow';

/* eslint-disable @typescript-eslint/no-explicit-any */

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => jest.fn(),
    Link: (props) => <a href={props.to}>{props.children}</a>,
    useSearchParams: jest.fn(),
    useLocation: jest.fn(() => ({ pathname: '/ns/test-ns' })),
  };
});

const watchResourceMock = createK8sWatchResourceMock();

jest.mock('../../../../hooks/useScanResults', () => ({
  useKarchScanResults: jest.fn(() => [
    [],
    true,
    undefined,
    () => {},
    { isFetchingNextPage: false, hasNextPage: false },
  ]),
  usePLRVulnerabilities: jest.fn(() => ({ vulnerabilities: {}, fetchedPipelineRuns: [] })),
}));

// PipelineRunStatus (the list status cell) fetches task runs for failed runs and Kueue queue
// positions for queued runs; both are mocked so row tests stay unit-level.
jest.mock('~/hooks/useTaskRunsV2', () => ({
  ...jest.requireActual('~/hooks/useTaskRunsV2'),
  useTaskRunsForPipelineRuns: jest.fn(),
}));

jest.mock('~/feature-flags/hooks', () => ({
  ...jest.requireActual('~/feature-flags/hooks'),
  useIsOnFeatureFlag: jest.fn(),
}));

jest.mock('~/kueue/kueue-hooks', () => ({
  useKueueQueuePositionForPipelineRun: jest.fn(),
}));

jest.mock('~/shared/hooks/useCurrentTime', () => ({
  useCurrentTime: jest.fn(),
}));

const mockUseTaskRuns = jest.mocked(useTaskRunsForPipelineRuns);
const mockUseIsOnFeatureFlag = jest.mocked(useIsOnFeatureFlag);
const mockUseKueuePosition = jest.mocked(useKueueQueuePositionForPipelineRun);
const mockUseCurrentTime = jest.mocked(useCurrentTime);

describe('Pipeline run Row', () => {
  beforeEach(() => {
    watchResourceMock.mockReturnValue([[], false]);
    mockUseTaskRuns.mockReturnValue([[], true, undefined, jest.fn(), {} as never]);
    mockUseIsOnFeatureFlag.mockReturnValue(false);
    mockUseKueuePosition.mockReturnValue({
      queuePosition: undefined,
      isLoading: false,
      error: undefined,
      hasPayload: false,
    });
    mockUseCurrentTime.mockReturnValue(Date.parse('2022-11-28T18:20:22Z'));
  });
  it('should return - when pipelinerun is in running state ', () => {
    const runningPipelineRun = testPipelineRuns[DataState.RUNNING];
    const row = renderWithQueryClient(
      <PipelineRunListRowWithVulnerabilities obj={runningPipelineRun} columns={[]} />,
    );

    expect(row.getAllByText('-')).toBeDefined();
    expect(row.getByText('Running')).toBeDefined();
  });

  it('should return - when vulnerabilities is not available ', () => {
    const succeededPlr = testPipelineRuns[DataState.SUCCEEDED];
    const plrName = succeededPlr.metadata.name;
    const row = renderWithQueryClient(
      <PipelineRunListRowWithVulnerabilities
        obj={succeededPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: [{ [plrName]: {} }] as any,
        }}
        columns={[]}
      />,
    );

    expect(row.getAllByText('-')).toBeDefined();
    expect(row.getByText('Succeeded')).toBeDefined();
  });

  it('should return N/A when vulnerabilities API errors out ', () => {
    const succeededPlr = testPipelineRuns[DataState.SUCCEEDED];
    const plrName = succeededPlr.metadata.name;
    const row = renderWithQueryClient(
      <PipelineRunListRowWithVulnerabilities
        obj={succeededPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: [{ [plrName]: {} }] as any,
          error: new Error('500: Internal Server error'),
        }}
        columns={[]}
      />,
    );

    expect(row.getByText('N/A')).toBeDefined();
  });

  it('should show vulnerabilities when it is available ', () => {
    const succeededPlr = testPipelineRuns[DataState.SUCCEEDED];
    const plrName = succeededPlr.metadata.name;
    const row = renderWithQueryClient(
      <PipelineRunListRowWithVulnerabilities
        obj={succeededPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: {
            [plrName]: [
              {
                vulnerabilities: {
                  critical: 5,
                  medium: 0,
                  high: 0,
                  low: 0,
                },
              },
            ],
          } as any,
        }}
        columns={[]}
      />,
    );

    expect(row.getByText('Critical')).toBeDefined();
    expect(row.getByText('5')).toBeDefined();
    expect(row.getByText('Succeeded')).toBeDefined();
  });

  it('should display correct PLR actions', async () => {
    const succeededPlr = testPipelineRuns[DataState.SUCCEEDED];
    const plrName = succeededPlr.metadata.name;
    const row = renderWithQueryClient(
      <PipelineRunListRowWithVulnerabilities
        obj={succeededPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: [{ [plrName]: {} }] as any,
        }}
        columns={[]}
      />,
    );

    fireEvent.click(row.getByTestId('kebab-button'));

    await waitFor(() => {
      row.getByText('Rerun');
      row.getByText('Stop');
      row.getByText('Cancel');
    });
  });

  it('should render the legacy component name and link for a dual-keyed run', () => {
    const succeededPlr = testPipelineRuns[DataState.SUCCEEDED];
    const dualKeyedPlr = {
      ...succeededPlr,
      metadata: {
        ...succeededPlr?.metadata,
        labels: {
          ...succeededPlr?.metadata?.labels,
          'build.konflux-ci.dev/component': 'konflux-component',
        },
      },
    };
    const plrName = succeededPlr?.metadata?.name;

    const row = renderWithQueryClient(
      <PipelineRunListRowWithColumns
        obj={dualKeyedPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: [{ [plrName]: {} }] as any,
        }}
        columns={['component']}
        visibleColumns={new Set<PipelineRunColumnKeys>(['component'])}
      />,
    );

    const componentLink = row.getByText('devfile-sample-node');
    expect(componentLink).toBeDefined();
    expect(row.queryByText('konflux-component')).toBeNull();
    expect(componentLink.closest('a')?.getAttribute('href')).toContain('devfile-sample-node');
  });

  it('should show no attestation when pipeline run is running', () => {
    const runningPlr = testPipelineRuns[DataState.RUNNING];
    const plrName = runningPlr.metadata.name;

    const row = renderWithQueryClient(
      <PipelineRunListRowWithColumns
        obj={runningPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: [{ [plrName]: {} }] as any,
        }}
        columns={['name']}
        visibleColumns={new Set<PipelineRunColumnKeys>(['name'])}
      />,
    );

    expect(row.queryByTestId('attestation-signed')).toBeNull();
    expect(row.queryByTestId('attestation-unsigned')).toBeNull();
  });

  it('should show signed attestation when chains signed annotation is true', () => {
    const succeededPlr = testPipelineRuns[DataState.SUCCEEDED];
    const signedPlr = {
      ...succeededPlr,
      metadata: {
        ...succeededPlr.metadata,
        annotations: {
          ...succeededPlr.metadata.annotations,
          'chains.tekton.dev/signed': 'true',
        },
      },
    };
    const plrName = signedPlr.metadata.name;

    const row = renderWithQueryClient(
      <PipelineRunListRowWithColumns
        obj={signedPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: [{ [plrName]: {} }] as any,
        }}
        columns={['name']}
        visibleColumns={new Set<PipelineRunColumnKeys>(['name'])}
      />,
    );

    expect(row.getByTestId('attestation-signed')).toBeDefined();
  });

  it('should show warning attestation when pipeline run is not signed', () => {
    const succeededPlr = testPipelineRuns[DataState.SUCCEEDED];
    const plrName = succeededPlr.metadata.name;

    const row = renderWithQueryClient(
      <PipelineRunListRowWithColumns
        obj={succeededPlr}
        customData={{
          fetchedPipelineRuns: [plrName],
          vulnerabilities: [{ [plrName]: {} }] as any,
        }}
        columns={['name']}
        visibleColumns={new Set<PipelineRunColumnKeys>(['name'])}
      />,
    );

    expect(row.getByTestId('attestation-unsigned')).toBeDefined();
  });

  describe('queued pipeline runs', () => {
    const queuedPlr = testPipelineRuns[DataState.PIPELINE_RUN_QUEUED_KUEUE];
    const visibleColumns = (keys: PipelineRunColumnKeys[]) =>
      new Set<PipelineRunColumnKeys>(keys);
    const withPosition = (positionInClusterQueue: number) => ({
      queuePosition: {
        positionInClusterQueue,
        positionInLocalQueue: positionInClusterQueue,
        localQueueName: 'default-queue',
        priority: 600,
      },
      isLoading: false,
      error: undefined,
      hasPayload: true,
    });

    it('renders Queued in the status cell', () => {
      const row = renderWithQueryClient(
        <PipelineRunListRowWithColumns
          obj={queuedPlr}
          columns={[]}
          visibleColumns={visibleColumns(['name', 'status', 'duration'])}
        />,
      );

      expect(row.getByText('Queued')).toBeInTheDocument();
    });

    it('renders position#N under Queued when the feature flag is on', () => {
      mockUseIsOnFeatureFlag.mockReturnValue(true);
      mockUseKueuePosition.mockReturnValue(withPosition(1));

      const row = renderWithQueryClient(
        <PipelineRunListRowWithColumns
          obj={queuedPlr}
          columns={[]}
          visibleColumns={visibleColumns(['status'])}
        />,
      );

      expect(row.getByText('Queued')).toBeInTheDocument();
      expect(row.getByText('position#2')).toBeInTheDocument();
    });

    it('renders no position line when the feature flag is off', () => {
      mockUseIsOnFeatureFlag.mockReturnValue(false);
      mockUseKueuePosition.mockReturnValue(withPosition(1));

      const row = renderWithQueryClient(
        <PipelineRunListRowWithColumns
          obj={queuedPlr}
          columns={[]}
          visibleColumns={visibleColumns(['status'])}
        />,
      );

      expect(row.getByText('Queued')).toBeInTheDocument();
      expect(row.queryByText(/position#/)).not.toBeInTheDocument();
    });

    it('shows no attestation icon for a queued run', () => {
      const row = renderWithQueryClient(
        <PipelineRunListRowWithColumns
          obj={queuedPlr}
          columns={['name']}
          visibleColumns={visibleColumns(['name'])}
        />,
      );

      expect(row.queryByTestId('attestation-signed')).toBeNull();
      expect(row.queryByTestId('attestation-unsigned')).toBeNull();
    });

    it('shows - for the duration of a queued run', () => {
      mockUseCurrentTime.mockClear();
      const row = renderWithQueryClient(
        <PipelineRunListRowWithColumns
          obj={queuedPlr}
          columns={['duration']}
          visibleColumns={visibleColumns(['duration'])}
        />,
      );

      expect(row.getByText('-')).toBeInTheDocument();
      expect(mockUseCurrentTime).not.toHaveBeenCalled();
    });
  });
});
