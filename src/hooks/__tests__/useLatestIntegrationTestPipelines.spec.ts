import { renderHook } from '@testing-library/react-hooks';
import { useKubearchiveListResourceQuery } from '~/kubearchive/hooks';
import { DataState, testPipelineRuns } from '../../__data__/pipelinerun-data';
import { PipelineRunLabel, PipelineRunType } from '../../consts/pipelinerun';
import { createK8sWatchResourceMock } from '../../utils/test-utils';
import { useLatestIntegrationTestPipelines } from '../useLatestIntegrationTestPipelines';
import { useTRPipelineRuns } from '../useTektonResults';

jest.mock('../useTektonResults');

jest.mock('~/kubearchive/hooks', () => ({
  ...jest.requireActual('~/kubearchive/hooks'),
  useKubearchiveListResourceQuery: jest.fn(),
}));

const useK8sWatchResourceMock = createK8sWatchResourceMock();
const useTRPipelineRunsMock = useTRPipelineRuns as jest.Mock;
const mockUseKubearchiveListResourceQuery = useKubearchiveListResourceQuery as jest.Mock;

const testNames = ['test-caseqfvdj'];
const testNames2 = ['test-caseqfvdj', 'test'];

describe('useLatestIntegrationTestPipelines', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseKubearchiveListResourceQuery.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
      hasNextPage: false,
      fetchNextPage: undefined,
      isFetchingNextPage: false,
    });
  });

  it('should return empty array', () => {
    useK8sWatchResourceMock.mockReturnValue([[], false, undefined]);
    const { result } = renderHook(() =>
      useLatestIntegrationTestPipelines('test-ns', 'test-pipelinerun', testNames),
    );

    expect(result.current).toEqual([[], false, null]);
  });

  it('should return test pipelines', () => {
    let pipelineType: string;
    useK8sWatchResourceMock.mockImplementation((watchOptions) => {
      if (!watchOptions) {
        return [[], false];
      }
      if (watchOptions.groupVersionKind.kind === 'Component') {
        return [[], true];
      }
      pipelineType = watchOptions.selector.matchExpressions?.find(
        (e) => e.key === PipelineRunLabel.PIPELINE_TYPE,
      )?.values?.[0];
      return [[testPipelineRuns[DataState.RUNNING]], true, undefined];
    });
    const { result } = renderHook(() =>
      useLatestIntegrationTestPipelines('test-ns', 'test-pipelinerun', testNames),
    );

    const [pipelineRuns, loaded] = result.current;
    expect(loaded).toBe(true);
    expect(pipelineRuns.map((tr) => tr.metadata?.name)).toEqual(['test-caseqfvdj']);
    expect(pipelineType).toEqual(PipelineRunType.TEST);
  });

  it('should get additional data when there are more tekton results.', () => {
    const getNextPageMock = jest.fn();
    useK8sWatchResourceMock.mockReturnValue([
      [testPipelineRuns[DataState.RUNNING]],
      true,
      undefined,
    ]);
    useTRPipelineRunsMock.mockReturnValue([[], true, undefined, getNextPageMock]);

    renderHook(() => useLatestIntegrationTestPipelines('test-ns', 'test-pipelinerun', testNames2));
    expect(getNextPageMock).toHaveBeenCalled();
  });

  it('builds the semantic selector with scenario passthrough', () => {
    useK8sWatchResourceMock.mockReturnValue([[], true, undefined]);

    renderHook(() => useLatestIntegrationTestPipelines('test-ns', 'test-pipelinerun', testNames));

    const selector = useK8sWatchResourceMock.mock.calls
      .map((call) => call[0])
      .find((init) => init?.groupVersionKind?.kind === 'PipelineRun')?.selector;
    expect(selector.matchLabels).toEqual({
      [PipelineRunLabel.APPLICATION]: 'test-pipelinerun',
    });
    expect(selector.matchExpressions).toEqual([
      {
        key: PipelineRunLabel.PIPELINE_TYPE,
        operator: 'In',
        values: [PipelineRunType.TEST],
      },
      {
        key: PipelineRunLabel.TEST_SERVICE_SCENARIO,
        operator: 'In',
        values: testNames,
      },
    ]);
  });

  it('uses konflux keys for the pipeline type', () => {
    useK8sWatchResourceMock.mockReturnValue([[], true, undefined]);

    renderHook(() =>
      useLatestIntegrationTestPipelines('test-ns', 'test-pipelinerun', testNames, 'konflux'),
    );

    const selector = useK8sWatchResourceMock.mock.calls
      .map((call) => call[0])
      .find((init) => init?.groupVersionKind?.kind === 'PipelineRun')?.selector;
    expect(selector.matchExpressions[0]).toEqual({
      key: 'pipelines.konflux-ci.dev/type',
      operator: 'In',
      values: [PipelineRunType.TEST],
    });
  });
});
