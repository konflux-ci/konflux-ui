import { act, renderHook } from '@testing-library/react';
import { PUSH_BUILD_EVENT_TYPES, PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { PipelineRunKind } from '~/types';
import {
  useLatestBuildPipelineRunForComponentV2,
  useLatestPushBuildPipelineRunForComponentV2,
  useLatestSuccessfulBuildPipelineRunForComponentV2,
} from '../useLatestPushBuildPipeline';
import { usePipelineRunsV2 } from '../usePipelineRunsV2';

jest.mock('../usePipelineRunsV2', () => ({
  usePipelineRunsV2: jest.fn(),
}));

const usePipelineRunsV2Mock = usePipelineRunsV2 as jest.Mock;

const createPipelineRun = (name: string, status: 'True' | 'False'): PipelineRunKind =>
  ({
    metadata: { name, uid: name, creationTimestamp: '2026-08-20T00:00:00Z' },
    status: {
      conditions: [{ type: 'Succeeded', status }],
    },
  }) as unknown as PipelineRunKind;

const createKonfluxVersionRun = (
  name: string,
  version: string,
  status: 'True' | 'False' = 'True',
): PipelineRunKind =>
  ({
    ...createPipelineRun(name, status),
    metadata: {
      ...createPipelineRun(name, status).metadata,
      labels: {
        'build.konflux-ci.dev/component': 'component',
        'pipelines.konflux-ci.dev/type': PipelineRunType.BUILD,
      },
      annotations: { 'build.konflux-ci.dev/version': version },
    },
  }) as unknown as PipelineRunKind;

describe('component build pipeline hooks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should select the latest build for the requested component version (legacy)', () => {
    const pipelineRun = createPipelineRun('component-main-build', 'True');
    usePipelineRunsV2Mock.mockReturnValue([[pipelineRun], true, undefined, undefined, undefined]);

    const { result } = renderHook(() =>
      useLatestBuildPipelineRunForComponentV2('test-ns', 'component', 'main'),
    );

    expect(result.current).toEqual([pipelineRun, true, undefined]);
    const options = usePipelineRunsV2Mock.mock.calls[0][1];
    expect(options.selector).toEqual({
      matchExpressions: [
        { key: PipelineRunLabel.PIPELINE_TYPE, operator: 'In', values: [PipelineRunType.BUILD] },
        { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['component'] },
        { key: PipelineRunLabel.COMPONENT_VERSION, operator: 'In', values: ['main'] },
      ],
    });
    expect(options.filter).toContain(PipelineRunLabel.COMPONENT_VERSION);
    expect(options.limit).toBe(1);
  });

  it('should omit the version selector when no version is provided (legacy)', () => {
    usePipelineRunsV2Mock.mockReturnValue([[], true, undefined, undefined, undefined]);

    renderHook(() => useLatestBuildPipelineRunForComponentV2('test-ns', 'component'));

    const options = usePipelineRunsV2Mock.mock.calls[0][1];
    expect(options.selector).toEqual({
      matchExpressions: [
        { key: PipelineRunLabel.PIPELINE_TYPE, operator: 'In', values: [PipelineRunType.BUILD] },
        { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['component'] },
      ],
    });
    expect(options.limit).toBe(1);
  });

  it('should return the first successful build for a component version (legacy)', () => {
    const failedRun = createPipelineRun('failed-build', 'False');
    const successfulRun = createPipelineRun('successful-build', 'True');
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [failedRun, successfulRun],
      true,
      undefined,
      getNextPage,
      undefined,
    ]);

    const { result } = renderHook(() =>
      useLatestSuccessfulBuildPipelineRunForComponentV2('test-ns', 'component', 'main'),
    );

    expect(result.current).toEqual([successfulRun, true, undefined]);
    expect(getNextPage).not.toHaveBeenCalled();
    const options = usePipelineRunsV2Mock.mock.calls[0][1];
    expect(options.selector).toEqual({
      matchExpressions: [
        { key: PipelineRunLabel.PIPELINE_TYPE, operator: 'In', values: [PipelineRunType.BUILD] },
        { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['component'] },
        { key: PipelineRunLabel.COMPONENT_VERSION, operator: 'In', values: ['main'] },
      ],
    });
    expect(options.limit).toBeUndefined();
  });

  it('should request another page when no successful build has been found', () => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [createPipelineRun('failed-build', 'False')],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);

    const { result } = renderHook(() =>
      useLatestSuccessfulBuildPipelineRunForComponentV2('test-ns', 'component'),
    );

    expect(getNextPage).toHaveBeenCalledTimes(1);
    expect(result.current[1]).toBe(false);
  });

  it.each([
    { hasNextPage: false, isFetchingNextPage: false, expectedLoaded: true },
    { hasNextPage: true, isFetchingNextPage: true, expectedLoaded: false },
  ])('does not request another page for %o', ({ expectedLoaded, ...pagination }) => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([[], true, undefined, getNextPage, pagination]);
    const { result } = renderHook(() =>
      useLatestSuccessfulBuildPipelineRunForComponentV2('test-ns', 'component'),
    );
    expect(result.current[1]).toBe(expectedLoaded);
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('ends the search on an API error even when more pages exist', () => {
    const error = new Error('Unavailable');
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [],
      true,
      error,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    const { result } = renderHook(() =>
      useLatestSuccessfulBuildPipelineRunForComponentV2('test-ns', 'component'),
    );
    expect(result.current.slice(1)).toEqual([true, error]);
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('should select only push-triggered builds and preserve the version selector (legacy)', () => {
    const pipelineRun = createPipelineRun('component-release-build', 'True');
    usePipelineRunsV2Mock.mockReturnValue([[pipelineRun], true, undefined, undefined, undefined]);

    const { result } = renderHook(() =>
      useLatestPushBuildPipelineRunForComponentV2('test-ns', 'component', 'release'),
    );

    expect(result.current).toEqual([pipelineRun, true, undefined]);
    const options = usePipelineRunsV2Mock.mock.calls[0][1];
    expect(options.selector).toEqual({
      matchExpressions: [
        { key: PipelineRunLabel.PIPELINE_TYPE, operator: 'In', values: [PipelineRunType.BUILD] },
        { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['component'] },
        { key: PipelineRunLabel.COMPONENT_VERSION, operator: 'In', values: ['release'] },
        {
          key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL,
          operator: 'In',
          values: PUSH_BUILD_EVENT_TYPES,
        },
      ],
    });
    expect(options.limit).toBe(1);
  });

  it('uses konflux keys without version and keeps limit 1', () => {
    usePipelineRunsV2Mock.mockReturnValue([[], true, undefined, undefined, undefined]);

    renderHook(() =>
      useLatestBuildPipelineRunForComponentV2('test-ns', 'component', undefined, 'konflux'),
    );

    const options = usePipelineRunsV2Mock.mock.calls[0][1];
    expect(options.selector).toEqual({
      matchExpressions: [
        { key: 'pipelines.konflux-ci.dev/type', operator: 'In', values: [PipelineRunType.BUILD] },
        { key: 'build.konflux-ci.dev/component', operator: 'In', values: ['component'] },
      ],
    });
    expect(options.limit).toBe(1);
  });

  it('drops the limit when version is client-filtered (konflux)', () => {
    usePipelineRunsV2Mock.mockReturnValue([[], true, undefined, undefined, undefined]);

    renderHook(() =>
      useLatestBuildPipelineRunForComponentV2('test-ns', 'component', 'main', 'konflux'),
    );

    const options = usePipelineRunsV2Mock.mock.calls[0][1];
    expect(options.selector).toEqual({
      matchExpressions: [
        { key: 'pipelines.konflux-ci.dev/type', operator: 'In', values: [PipelineRunType.BUILD] },
        { key: 'build.konflux-ci.dev/component', operator: 'In', values: ['component'] },
      ],
    });
    expect(options.limit).toBeUndefined();
    expect(options.filter).toContain('build.konflux-ci.dev/version');
  });

  it('finds a match on a later page (konflux + version)', () => {
    const matchingRun = createKonfluxVersionRun('component-main-build', 'main');
    const otherVersionRun = createKonfluxVersionRun('component-other-build', 'other');
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [otherVersionRun],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);
    getNextPage.mockImplementation(() =>
      usePipelineRunsV2Mock.mockReturnValue([
        [otherVersionRun, matchingRun],
        true,
        undefined,
        getNextPage,
        { hasNextPage: false, isFetchingNextPage: false },
      ]),
    );

    const { result, rerender } = renderHook(() =>
      useLatestBuildPipelineRunForComponentV2('test-ns', 'component', 'main', 'konflux'),
    );

    expect(getNextPage).toHaveBeenCalledTimes(1);
    act(() => rerender());
    expect(result.current).toEqual([matchingRun, true, undefined]);
  });

  it('stops at the page budget and reports a definitive empty result', () => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockImplementation(() => [
      [],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);

    const { result, rerender } = renderHook(() =>
      useLatestBuildPipelineRunForComponentV2('test-ns', 'component', 'main', 'konflux'),
    );

    for (let i = 0; i < 12; i++) {
      act(() => rerender());
    }

    // MAX_SCAN_PAGES = 10 pages examined: the initial page plus 9 fetches
    expect(getNextPage).toHaveBeenCalledTimes(9);
    expect(result.current).toEqual([undefined, true, undefined]);
  });

  it('keeps loading while a scan page is in flight', () => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockReturnValue([
      [],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: true },
    ]);

    const { result } = renderHook(() =>
      useLatestBuildPipelineRunForComponentV2('test-ns', 'component', 'main', 'konflux'),
    );

    expect(result.current[1]).toBe(false);
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('keeps loading while the final budgeted page is in flight', () => {
    const getNextPage = jest.fn();
    usePipelineRunsV2Mock.mockImplementation(() => [
      [],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: false },
    ]);

    const { result, rerender } = renderHook(() =>
      useLatestBuildPipelineRunForComponentV2('test-ns', 'component', 'main', 'konflux'),
    );

    for (let i = 0; i < 12; i++) {
      act(() => rerender());
    }
    expect(getNextPage).toHaveBeenCalledTimes(9);

    // the final budgeted page is now in flight — still loading, not "not found"
    usePipelineRunsV2Mock.mockReturnValue([
      [],
      true,
      undefined,
      getNextPage,
      { hasNextPage: true, isFetchingNextPage: true },
    ]);
    act(() => rerender());
    expect(result.current[1]).toBe(false);

    // source exhausted on the final page — now the result is definitive
    usePipelineRunsV2Mock.mockReturnValue([
      [],
      true,
      undefined,
      getNextPage,
      { hasNextPage: false, isFetchingNextPage: false },
    ]);
    act(() => rerender());
    expect(result.current).toEqual([undefined, true, undefined]);
  });

  it('applies client filters before the status search (konflux + version)', () => {
    const otherVersionSuccess = createKonfluxVersionRun('other-version-build', 'other');
    const matchingSuccess = createKonfluxVersionRun('main-version-build', 'main');
    usePipelineRunsV2Mock.mockReturnValue([
      [otherVersionSuccess, matchingSuccess],
      true,
      undefined,
      undefined,
      undefined,
    ]);

    const { result } = renderHook(() =>
      useLatestSuccessfulBuildPipelineRunForComponentV2('test-ns', 'component', 'main', 'konflux'),
    );

    expect(result.current).toEqual([matchingSuccess, true, undefined]);
  });
});
