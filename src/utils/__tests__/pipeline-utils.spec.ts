import { mockPipelineRuns } from '~/components/ApplicationDetails/__data__/mock-pipeline-run';
import { testTaskRuns } from '~/components/TaskRunListView/__data__/mock-TaskRun-data';
import { runStatus } from '~/consts/pipelinerun';
import {
  calculateDuration,
  getTaskRunInfrastructureDiagnostic,
  getDuration,
  getPipelineRunData,
  getRandomChars,
  pipelineRunStatus,
  pipelineRunStatusToGitOpsStatus,
  taskName,
  isPipelineV1Beta1,
  isTaskV1Beta1,
  taskTestResultStatus,
  isTaskRunInPipelineRun,
  getDisplayNameFromChildReferences,
  sortTaskRunsByTime,
} from '~/utils/pipeline-utils';
import { DataState, testPipelineRuns } from '../../__data__/pipelinerun-data';
import { PipelineRunKind, TaskRunKind, TektonResultsRun } from '../../types';

const samplePipelineRun = testPipelineRuns[DataState.SUCCEEDED];

describe('getTaskRunInfrastructureDiagnostic', () => {
  const message =
    'Last observed Pod warning: FailedMount: secret "missing" not found\n  資源 unavailable  ';
  const taskRun: TaskRunKind = { ...testTaskRuns[0], status: undefined };

  it.each<{ name: string; resource?: TaskRunKind; expected?: string }>([
    { name: 'no TaskRun' },
    { name: 'no status', resource: taskRun },
    { name: 'no conditions', resource: { ...taskRun, status: {} } },
    { name: 'empty conditions', resource: { ...taskRun, status: { conditions: [] } } },
    {
      name: 'no Succeeded condition',
      resource: {
        ...taskRun,
        status: { conditions: [{ type: 'Ready', status: 'False', message }] },
      },
    },
    {
      name: 'no message',
      resource: { ...taskRun, status: { conditions: [{ type: 'Succeeded', status: 'False' }] } },
    },
    ...[
      '',
      'Task failed',
      'TaskRun failed to finish within "1m30s".',
      'TaskRun was cancelled.',
      'last observed Pod warning: FailedMount: secret "missing" not found',
      'Last observed Pod warning FailedMount: secret "missing" not found',
    ].map((value) => ({
      name: `nonmatching message ${JSON.stringify(value)}`,
      resource: {
        ...taskRun,
        status: { conditions: [{ type: 'Succeeded', status: 'False', message: value }] },
      },
    })),
    {
      name: 'warning only on an unrelated condition',
      resource: {
        ...taskRun,
        status: {
          conditions: [
            { type: 'Ready', status: 'False', message },
            { type: 'Succeeded', status: 'False', message: 'Task failed' },
          ],
        },
      },
    },
    {
      name: 'warning only in a later Succeeded condition',
      resource: {
        ...taskRun,
        status: {
          conditions: [
            { type: 'Succeeded', status: 'False', message: 'Task failed' },
            { type: 'Succeeded', status: 'False', message },
          ],
        },
      },
    },
    {
      name: 'the first Succeeded warning when a later condition also has a warning',
      resource: {
        ...taskRun,
        status: {
          conditions: [
            { type: 'Succeeded', status: 'False', message },
            {
              type: 'Succeeded',
              status: 'False',
              message: 'Last observed Pod warning: FailedScheduling: insufficient memory',
            },
          ],
        },
      },
      expected: message,
    },
    ...[
      { name: 'a failure prefix', value: `Failure: ${message}`, expected: message },
      { name: 'leading whitespace', value: ` ${message}`, expected: message },
      {
        name: 'a timeout prefix',
        value:
          'TaskRun failed to finish within "1m30s". Last observed Pod warning: FailedMount: secret "missing" not found',
        expected: 'Last observed Pod warning: FailedMount: secret "missing" not found',
      },
      {
        name: 'a synthetic cancellation prefix (real output not yet captured)',
        value:
          'TaskRun was cancelled. Last observed Pod warning: FailedMount: secret "missing" not found',
        expected: 'Last observed Pod warning: FailedMount: secret "missing" not found',
      },
      {
        name: 'a newline separator',
        value:
          'TaskRun failed to finish within "1m30s".\nLast observed Pod warning: FailedMount: secret "missing" not found',
        expected: 'Last observed Pod warning: FailedMount: secret "missing" not found',
      },
      {
        name: 'an exact suffix containing Unicode, line breaks, markup, and trailing spaces',
        value:
          'TaskRun failed. Last observed Pod warning: FailedMount: 資源 unavailable\n  <strong>missing</strong>  ',
        expected:
          'Last observed Pod warning: FailedMount: 資源 unavailable\n  <strong>missing</strong>  ',
      },
      {
        name: 'a marker without a payload',
        value: 'Last observed Pod warning:',
        expected: 'Last observed Pod warning:',
      },
      {
        name: 'an embedded marker without a payload',
        value: 'TaskRun failed. Last observed Pod warning:',
        expected: 'Last observed Pod warning:',
      },
      {
        name: 'multiple markers beginning at the first occurrence',
        value:
          'TaskRun failed. Last observed Pod warning: FailedMount\nLast observed Pod warning: FailedScheduling',
        expected:
          'Last observed Pod warning: FailedMount\nLast observed Pod warning: FailedScheduling',
      },
      {
        name: 'a quoted exact marker even when its origin is unverified',
        value: 'Another message quoted "Last observed Pod warning: FailedMount"',
        expected: 'Last observed Pod warning: FailedMount"',
      },
    ].map(({ name, value, expected }) => ({
      name,
      resource: {
        ...taskRun,
        status: { conditions: [{ type: 'Succeeded', status: 'False', message: value }] },
      },
      expected,
    })),
    ...['False', 'Unknown', 'True'].map((status) => ({
      name: `matching message with status ${status} after another condition`,
      resource: {
        ...taskRun,
        status: {
          conditions: [
            { type: 'Ready', status: 'True', message: 'Unrelated' },
            { type: 'Succeeded', status, message },
          ],
        },
      },
      expected: message,
    })),
  ])('returns the exact diagnostic or undefined for $name', ({ resource, expected }) => {
    expect(getTaskRunInfrastructureDiagnostic(resource)).toBe(expected);
  });
});

describe('getDuration', () => {
  it('handles invalid values', () => {
    [0, -1, -9999].forEach((v) => expect(getDuration(v)).toBe('less than a second'));
  });

  it('returns correct durations in short format', () => {
    expect(getDuration(60 * 60 * 12)).toEqual('12 h');
    expect(getDuration(60)).toEqual('1 m');
    expect(getDuration(45)).toEqual('45 s');
  });
  it('returns correct durations in long format', () => {
    expect(getDuration(60 * 60 * 12, true)).toEqual('12 hours');
    expect(getDuration(60, true)).toEqual('1 minute');
    expect(getDuration(60 * 2, true)).toEqual('2 minutes');
    expect(getDuration(45, true)).toEqual('45 seconds');
  });
});

describe('calculateDuration', () => {
  it('should return definite duration', () => {
    let duration = calculateDuration('2020-05-22T11:57:53Z', '2020-05-22T11:57:57Z');
    expect(duration).toEqual('4 seconds');

    duration = calculateDuration('2020-05-22T11:57:53Z', '2020-05-22T12:02:20Z');
    expect(duration).toBe('4 minutes 27 seconds');

    duration = calculateDuration('2020-05-22T10:57:53Z', '2020-05-22T12:57:57Z');
    expect(duration).toBe('2 hours 4 seconds');
  });
});

describe('getRandomCharacters', () => {
  it('should return 6 digit random alphanumeric characters as default', () => {
    const randomOutput = getRandomChars();
    expect(randomOutput).toHaveLength(6);
  });

  it('should return 2 digit random alphanumeric characters', () => {
    const randomOutput = getRandomChars(2);
    expect(randomOutput).toHaveLength(2);
  });
});

describe('getPipelineRunData', () => {
  it('should return null', () => {
    expect(getPipelineRunData(null)).toBeNull();
  });

  it('should have a different name for the new pipelinerun created out of the old pipelinerun', () => {
    const runData = getPipelineRunData(samplePipelineRun);
    expect(runData.metadata.name).not.toBe(samplePipelineRun.metadata.name);
  });

  it('should not contain the last applied configuration for the new pipelinerun object', () => {
    const pipelineRunWithLastAppliedConf: PipelineRunKind = {
      ...samplePipelineRun,
      metadata: {
        ...samplePipelineRun.metadata,
        annotations: {
          ...samplePipelineRun.metadata.annotations,
          ['kubectl.kubernetes.io/last-applied-configuration']: `{
            apiVersion: 'v1',
            kind: 'PipelineRun',
          }`,
        },
      },
    };
    const runData = getPipelineRunData(pipelineRunWithLastAppliedConf);
    expect(runData.metadata['kubectl.kubernetes.io/last-applied-configuration']).not.toBeDefined();
  });

  it('should set generateName field when the option is passed', () => {
    const runData = getPipelineRunData(samplePipelineRun, { generateName: true });
    expect(runData.metadata.name).not.toBeDefined();
    expect(runData.metadata.generateName).toBe(`${samplePipelineRun.metadata.generateName}`);
  });

  it('should set metadata.name field when the generateName option is not passed', () => {
    const runData = getPipelineRunData(samplePipelineRun);
    expect(runData.metadata.generateName).not.toBeDefined();
    expect(runData.metadata.name).toBeDefined();
  });

  it('should use legacy resolver format for beta1 pipelineruns', () => {
    const pipelineRun = {
      ...samplePipelineRun,
      apiVersion: 'tekton.dev/v1beta1',
      spec: {
        pipelineRef: {
          name: 'test',
          bundle: 'test',
        },
      },
    };
    const runData = getPipelineRunData(pipelineRun);
    expect(runData.spec.pipelineRef).toEqual({ name: 'test', bundle: 'test' });
  });
});

describe('pipelineRunStatus', () => {
  it('should return Pending status for pipelineruns with no status or no conditions', () => {
    expect(pipelineRunStatus(testPipelineRuns[DataState.STATUS_WITHOUT_CONDITIONS])).toBe(
      'Pending',
    );
    expect(pipelineRunStatus(testPipelineRuns[DataState.STATUS_WITHOUT_CONDITION_TYPE])).toBe(
      'Pending',
    );
    expect(pipelineRunStatus(testPipelineRuns[DataState.STATUS_WITH_EMPTY_CONDITIONS])).toBe(
      'Pending',
    );
  });

  it('should return Pending status for pipelinerun status  with type as "Succeeded" & Pending condition', () => {
    expect(pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_PENDING])).toBe('Pending');
  });

  it('should return Queued status for pipelineruns waiting in a PAC or Kueue queue', () => {
    expect(pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_QUEUED_PAC])).toBe(
      runStatus.Queued,
    );
    expect(pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_QUEUED_KUEUE])).toBe(
      runStatus.Queued,
    );
  });

  it('should return Pending status for a pending pipelinerun without a queue label', () => {
    expect(pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_PENDING_NO_QUEUE_LABEL])).toBe(
      runStatus.Pending,
    );
  });

  it('should return Running status for pipelinerun status with type as "Succeeded" & status as "Unknown"', () => {
    const reducerOutput = pipelineRunStatus(testPipelineRuns[DataState.RUNNING]);
    expect(reducerOutput).toBe('Running');
  });

  it('should return Succeeded status for pipelinerun status with type as "Succeeded" & status as "True"', () => {
    const reducerOutput = pipelineRunStatus(testPipelineRuns[DataState.SUCCEEDED]);
    expect(reducerOutput).toBe('Succeeded');
  });

  it('should return failed status for all the failed pipelineruns"', () => {
    expect(pipelineRunStatus(testPipelineRuns[DataState.FAILED])).toBe('Failed');
    expect(pipelineRunStatus(testPipelineRuns[DataState.STATUS_WITH_UNKNOWN_REASON])).toBe(
      'Failed',
    );
    expect(pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_STOPPING])).toBe('Failed');
    expect(pipelineRunStatus(testPipelineRuns[DataState.TASK_RUN_STOPPING])).toBe('Failed');
  });

  it('should return Cancelled status for pipelinerun status with reason as "StoppedRunFinally" and "CancelledRunFinally"', () => {
    expect(pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_STOPPED])).toBe('Cancelled');
    expect(pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_CANCELLED])).toBe('Cancelled');
    expect(pipelineRunStatus(testPipelineRuns[DataState.TASK_RUN_CANCELLED])).toBe('Cancelled');
  });

  it('should return Cancelling status for pipelinerun which is cancelled but finishing the current execution', () => {
    const reducerOutput = pipelineRunStatus(testPipelineRuns[DataState.PIPELINE_RUN_CANCELLING]);
    expect(reducerOutput).toBe('Cancelling');
  });

  it('should return Skipped status for pipleinerun with reason as "ConditionCheckFailed"', () => {
    expect(pipelineRunStatus(testPipelineRuns[DataState.SKIPPED])).toBe('Skipped');
  });
});

describe('pipelineRunStatusToGitOpsStatus', () => {
  it('should return the default case', () => {
    expect(pipelineRunStatusToGitOpsStatus('-')).toBe('Unknown');
  });

  it('should return the valid gitops statuses', () => {
    expect(pipelineRunStatusToGitOpsStatus(runStatus.Succeeded)).toBe('Healthy');
    expect(pipelineRunStatusToGitOpsStatus(runStatus.Failed)).toBe('Degraded');
    expect(pipelineRunStatusToGitOpsStatus(runStatus.Running)).toBe('Progressing');
    expect(pipelineRunStatusToGitOpsStatus(runStatus.Pending)).toBe('Progressing');
    expect(pipelineRunStatusToGitOpsStatus(runStatus.Cancelled)).toBe('Suspended');
    expect(pipelineRunStatusToGitOpsStatus(runStatus.Cancelling)).toBe('Suspended');
    expect(pipelineRunStatusToGitOpsStatus(runStatus.Skipped)).toBe('Missing');
  });
});

describe('taskName', () => {
  it('should try to find out correct task name from taskRef or labels', () => {
    expect(taskName({ spec: { taskRef: { name: 'my-task' } } } as TaskRunKind)).toBe('my-task');
    expect(
      taskName({
        spec: {},
        metadata: { labels: { ['tekton.dev/pipelineTask']: 'my-task' } },
      } as unknown as TaskRunKind),
    ).toBe('my-task');
    expect(
      taskName({
        spec: {},
        metadata: { labels: { ['tekton.dev/task']: 'my-task' } },
      } as unknown as TaskRunKind),
    ).toBe('my-task');
    expect(
      taskName({
        metadata: { labels: {} },
        spec: { taskRef: { params: [{ name: 'name', value: 'my-task' }] } },
      } as TaskRunKind),
    ).toBe('my-task');
    expect(
      taskName({
        metadata: { labels: {} },
        spec: { taskRef: { params: [{ name: 'myparam', value: 'my-task' }] } },
      } as TaskRunKind),
    ).toBe(undefined);
  });
});

describe('isTaskV1Beta1', () => {
  it('should identify correct api version', () => {
    expect(isTaskV1Beta1({ apiVersion: 'tekton.dev/v1beta1' } as TaskRunKind)).toBe(true);
    expect(isTaskV1Beta1({ apiVersion: 'tekton.dev/v1' } as TaskRunKind)).toBe(false);
  });
});

describe('isPipelineV1Beta1', () => {
  it('should identify correct api version', () => {
    expect(isPipelineV1Beta1({ apiVersion: 'tekton.dev/v1beta1' } as PipelineRunKind)).toBe(true);
    expect(isPipelineV1Beta1({ apiVersion: 'tekton.dev/v1' } as PipelineRunKind)).toBe(false);
  });
});

describe('taskTestResultStatus', () => {
  it('should return ERROR status with numeric fields', () => {
    const resultsWithTestOutputError =
      testPipelineRuns[DataState.STATUS_WITH_TEST_OUTPUT_ERROR].status.results;
    expect(taskTestResultStatus(resultsWithTestOutputError as TektonResultsRun[])).toMatchObject({
      result: 'ERROR',
      note: 'Simulated failure for testing TEST_OUTPUT reporting',
      successes: 0,
      failures: 1,
      warnings: 0,
    });
  });

  it('should return undefined if neither HACBS_TEST_OUTPUT nor TEST_OUTPUT results are present', () => {
    const resultsWithoutTestOutputInfo =
      testPipelineRuns[DataState.STATUS_WITHOUT_TEST_OUTPUT_INFO].status.results;
    expect(
      taskTestResultStatus(resultsWithoutTestOutputInfo as TektonResultsRun[]),
    ).toBeUndefined();
  });

  it('should return undefined if no valid status/result is provided from TEST_OUTPUT', () => {
    const resultsWithInvalidTestOutputResult =
      testPipelineRuns[DataState.STATUS_WITH_INVALID_TEST_OUTPUT_RESULT].status.results;
    expect(
      taskTestResultStatus(resultsWithInvalidTestOutputResult as TektonResultsRun[]),
    ).toBeUndefined();
  });

  it('should return SUCCESS with numeric fields for a successful TEST_OUTPUT result', () => {
    const resultsWithTestOutputSuccess =
      testPipelineRuns[DataState.STATUS_WITH_TEST_OUTPUT_SUCCESS].status.results;
    expect(taskTestResultStatus(resultsWithTestOutputSuccess as TektonResultsRun[])).toMatchObject({
      note: 'Simulated success for testing TEST_OUTPUT reporting',
      result: 'SUCCESS',
      successes: 1,
      failures: 0,
      warnings: 0,
    });
  });

  it('should return undefined for invalid JSON in TEST_OUTPUT value', () => {
    const resultsWithInvalidTestOutputJsonValue =
      testPipelineRuns[DataState.STATUS_WITH_INVALID_TEST_OUTPUT_JSON_VALUE].status.results;
    expect(
      taskTestResultStatus(resultsWithInvalidTestOutputJsonValue as TektonResultsRun[]),
    ).toBeUndefined();
  });

  it('should return undefined numeric fields when TEST_OUTPUT has no counts', () => {
    const results: TektonResultsRun[] = [
      {
        name: 'TEST_OUTPUT',
        value: '{"result": "SUCCESS", "note": "old format"}',
      },
    ];
    const status = taskTestResultStatus(results);
    expect(status).toEqual({
      result: 'SUCCESS',
      note: 'old format',
      successes: undefined,
      failures: undefined,
      warnings: undefined,
    });
  });
});

describe('isTaskRunInPipelineRun', () => {
  it('should return false if pipeline run is undefined', () => {
    expect(isTaskRunInPipelineRun(undefined, 'taskrun')).toBe(false);
  });

  it('should return false if task run is not in pipeline run', () => {
    expect(isTaskRunInPipelineRun(mockPipelineRuns[0] as PipelineRunKind, 'missing-taskrun')).toBe(
      false,
    );
  });

  it('should return true if task run is in pipeline run', () => {
    expect(isTaskRunInPipelineRun(mockPipelineRuns[0] as PipelineRunKind, 'clone-repository')).toBe(
      true,
    );
  });
});

describe('getDisplayNameFromChildReferences', () => {
  const pipelineRunWithChildRefs = {
    status: {
      childReferences: [
        { name: 'build-task-run-1', pipelineTaskName: 'build', displayName: 'Build linux/amd64' },
        { name: 'build-task-run-2', pipelineTaskName: 'build', displayName: 'Build linux/arm64' },
        { name: 'test-task-run', pipelineTaskName: 'test' },
      ],
    },
  } as PipelineRunKind;

  it('should return displayName when childReference matches', () => {
    expect(getDisplayNameFromChildReferences(pipelineRunWithChildRefs, 'build-task-run-1')).toBe(
      'Build linux/amd64',
    );
    expect(getDisplayNameFromChildReferences(pipelineRunWithChildRefs, 'build-task-run-2')).toBe(
      'Build linux/arm64',
    );
  });

  it('should return undefined when childReference has no displayName', () => {
    expect(
      getDisplayNameFromChildReferences(pipelineRunWithChildRefs, 'test-task-run'),
    ).toBeUndefined();
  });

  it('should return undefined when taskRunName does not match any childReference', () => {
    expect(
      getDisplayNameFromChildReferences(pipelineRunWithChildRefs, 'non-existent'),
    ).toBeUndefined();
  });

  it('should return undefined when pipelineRun is undefined', () => {
    expect(getDisplayNameFromChildReferences(undefined, 'build-task-run-1')).toBeUndefined();
  });

  it('should return undefined when taskRunName is undefined', () => {
    expect(getDisplayNameFromChildReferences(pipelineRunWithChildRefs, undefined)).toBeUndefined();
  });

  it('should return undefined when pipelineRun has no childReferences', () => {
    const pipelineRunNoRefs = { status: {} } as PipelineRunKind;
    expect(
      getDisplayNameFromChildReferences(pipelineRunNoRefs, 'build-task-run-1'),
    ).toBeUndefined();
  });
});

describe('sortTaskRunsByTime', () => {
  it('returns empty array when task runs are undefined or empty', () => {
    expect(sortTaskRunsByTime()).toEqual([]);
    expect(sortTaskRunsByTime([])).toEqual([]);
  });

  it('sorts alphabetically by name when completion times are equal', () => {
    const sorted = sortTaskRunsByTime(testTaskRuns);

    expect(sorted.map((tr) => tr.metadata?.name)).toEqual(['example', 'example-234']);
  });

  it('sorts completed task runs before runs without completionTime', () => {
    const taskRuns = [
      testTaskRuns[0],
      {
        ...testTaskRuns[1],
        metadata: {
          ...testTaskRuns[1].metadata,
          name: 'example-task-running',
        },
        status: {
          ...testTaskRuns[1].status,
          completionTime: undefined,
        },
      },
    ];

    const sorted = sortTaskRunsByTime(taskRuns);

    expect(sorted.map((tr) => tr.metadata?.name)).toEqual(['example', 'example-task-running']);
  });

  it('sorts by completionTime with newest first', () => {
    const taskRuns = [
      {
        ...testTaskRuns[0],
        metadata: { ...testTaskRuns[0].metadata, name: 'older-run' },
        status: {
          ...testTaskRuns[0].status,
          completionTime: '2022-08-15T14:14:08Z',
        },
      },
      {
        ...testTaskRuns[1],
        metadata: { ...testTaskRuns[1].metadata, name: 'newer-run' },
        status: {
          ...testTaskRuns[1].status,
          completionTime: '2022-08-16T14:14:08Z',
        },
      },
    ];

    const sorted = sortTaskRunsByTime(taskRuns);

    expect(sorted.map((tr) => tr.metadata?.name)).toEqual(['newer-run', 'older-run']);
  });
});
