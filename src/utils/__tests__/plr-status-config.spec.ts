import { DataState, testPipelineRuns } from '~/__data__/pipelinerun-data';
import { runStatus } from '~/consts/pipelinerun';
import {
  CANCELLABLE_PLR_STATUSES,
  isCancellableStatus,
  isPreStartPipelineRunStatus,
  PIPELINE_RUN_STATUS_REGISTRY,
  PRE_START_PLR_STATUSES,
} from '../plr-status-config';

describe('PRE_START_PLR_STATUSES', () => {
  it('should include Queued and Pending only', () => {
    const preStart = PIPELINE_RUN_STATUS_REGISTRY.getStatusesByTag('pre-start');
    expect(preStart).toEqual(PRE_START_PLR_STATUSES);
    expect(preStart).toHaveLength(2);
    expect(preStart).toContain(runStatus.Queued);
    expect(preStart).toContain(runStatus.Pending);
  });

  it('should match getStatusesByTag pre-start from registry', () => {
    expect(PRE_START_PLR_STATUSES).toEqual(
      PIPELINE_RUN_STATUS_REGISTRY.getStatusesByTag('pre-start'),
    );
  });
});

describe('isPreStartPipelineRunStatus', () => {
  it('should return true for Pending and Queued', () => {
    expect(isPreStartPipelineRunStatus(runStatus.Pending)).toBe(true);
    expect(isPreStartPipelineRunStatus(runStatus.Queued)).toBe(true);
  });

  it('should return false for Running and terminal statuses', () => {
    expect(isPreStartPipelineRunStatus(runStatus.Running)).toBe(false);
    expect(isPreStartPipelineRunStatus(runStatus.Succeeded)).toBe(false);
    expect(isPreStartPipelineRunStatus(runStatus.Failed)).toBe(false);
  });
});

describe('CANCELLABLE_PLR_STATUSES', () => {
  it('should include Queued, Pending, and Running', () => {
    const cancellable = PIPELINE_RUN_STATUS_REGISTRY.getStatusesByTag('cancellable');
    expect(cancellable).toEqual(CANCELLABLE_PLR_STATUSES);
    expect(cancellable).toHaveLength(3);
  });

  it('should match getStatusesByTag cancellable from registry', () => {
    expect(CANCELLABLE_PLR_STATUSES).toEqual(
      PIPELINE_RUN_STATUS_REGISTRY.getStatusesByTag('cancellable'),
    );
  });
});

describe('isCancellableStatus', () => {
  it('should return true for a Running PipelineRun', () => {
    expect(isCancellableStatus(testPipelineRuns[DataState.RUNNING])).toBe(true);
  });

  it('should return true for a Pending PipelineRun', () => {
    expect(isCancellableStatus(testPipelineRuns[DataState.PIPELINE_RUN_PENDING])).toBe(true);
  });

  it('should return true for a Queued PipelineRun', () => {
    expect(isCancellableStatus(testPipelineRuns[DataState.PIPELINE_RUN_QUEUED_PAC])).toBe(true);
  });

  it('should return false for a Succeeded PipelineRun', () => {
    expect(isCancellableStatus(testPipelineRuns[DataState.SUCCEEDED])).toBe(false);
  });

  it('should return false for a Failed PipelineRun', () => {
    expect(isCancellableStatus(testPipelineRuns[DataState.FAILED])).toBe(false);
  });

  it('should return false for a Cancelled PipelineRun', () => {
    expect(isCancellableStatus(testPipelineRuns[DataState.PIPELINE_RUN_CANCELLED])).toBe(false);
  });

  it('should return false for null', () => {
    expect(isCancellableStatus(null)).toBe(false);
  });

  it('should return false for undefined', () => {
    expect(isCancellableStatus(undefined)).toBe(false);
  });
});
