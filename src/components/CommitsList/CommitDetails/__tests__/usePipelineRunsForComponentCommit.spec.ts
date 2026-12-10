import { renderHook } from '@testing-library/react';
import { usePipelineRunsV2 } from '~/hooks/usePipelineRunsV2';
import { usePipelineRunsForComponentCommit } from '../usePipelineRunsForComponentCommit';

jest.mock('~/hooks/usePipelineRunsV2', () => ({ usePipelineRunsV2: jest.fn() }));

const usePipelineRunsV2Mock = usePipelineRunsV2 as jest.Mock;

const run = {
  metadata: {
    name: 'build-run',
    labels: { 'build.konflux-ci.dev/component': 'my-component' },
  },
};

const mockPage = (getNextPage: jest.Mock, hasNextPage: boolean, isFetchingNextPage = false) =>
  usePipelineRunsV2Mock.mockReturnValue([
    [run],
    true,
    undefined,
    getNextPage,
    { hasNextPage, isFetchingNextPage },
  ]);

describe('usePipelineRunsForComponentCommit', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('queries by component label and commit SHA', () => {
    mockPage(jest.fn(), false);
    renderHook(() => usePipelineRunsForComponentCommit('test-ns', 'my-component', 'abc123'));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith('test-ns', {
      selector: expect.objectContaining({
        matchLabels: expect.objectContaining({
          'build.konflux-ci.dev/component': 'my-component',
        }),
        filterByCommit: 'abc123',
      }),
    });
  });

  it('disables the query without a commit', () => {
    mockPage(jest.fn(), false);
    renderHook(() => usePipelineRunsForComponentCommit('test-ns', 'my-component', ''));

    expect(usePipelineRunsV2Mock).toHaveBeenCalledWith(null, expect.anything());
  });

  it('returns loaded runs without fetching more pages by default', () => {
    const getNextPage = jest.fn();
    mockPage(getNextPage, true);
    const { result } = renderHook(() =>
      usePipelineRunsForComponentCommit('test-ns', 'my-component', 'abc123'),
    );

    expect(result.current).toEqual([[run], true, undefined]);
    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('fetches remaining pages and reports not loaded until pagination ends', () => {
    const getNextPage = jest.fn();
    mockPage(getNextPage, true);
    const { result } = renderHook(() =>
      usePipelineRunsForComponentCommit('test-ns', 'my-component', 'abc123', true),
    );

    expect(getNextPage).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual([[], false, undefined]);
  });

  it('does not request a page while one is in flight', () => {
    const getNextPage = jest.fn();
    mockPage(getNextPage, true, true);
    renderHook(() => usePipelineRunsForComponentCommit('test-ns', 'my-component', 'abc123', true));

    expect(getNextPage).not.toHaveBeenCalled();
  });

  it('reports loaded once every page is fetched', () => {
    mockPage(jest.fn(), false);
    const { result } = renderHook(() =>
      usePipelineRunsForComponentCommit('test-ns', 'my-component', 'abc123', true),
    );

    expect(result.current).toEqual([[run], true, undefined]);
  });
});
