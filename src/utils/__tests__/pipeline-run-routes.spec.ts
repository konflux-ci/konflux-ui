import { DataState, testPipelineRuns } from '~/__data__/pipelinerun-data';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { TaskRunKind, TektonResourceLabel } from '~/types';
import {
  getGroupSnapshotPipelineRunsPath,
  getIntegrationTestPipelineRunsPath,
  getPipelineRunDetailsPath,
  getPipelineRunBreadcrumbs,
  getTaskRunDetailsPath,
} from '../pipeline-run-routes';

const run = (labels?: Record<string, string>) => ({
  ...testPipelineRuns[DataState.SUCCEEDED],
  metadata: { name: 'build-1', namespace: 'team', labels },
});

describe('task run navigation', () => {
  const task: TaskRunKind = {
    apiVersion: 'tekton.dev/v1',
    kind: 'TaskRun',
    metadata: { name: 'compile', labels: { [TektonResourceLabel.pipelinerun]: 'build-1' } },
    spec: {},
  };

  it('uses the nested namespace route for a task in a run without an application', () => {
    expect(getTaskRunDetailsPath(task, 'team', run())).toBe(
      '/ns/team/pipelineruns/build-1/taskruns/compile',
    );
  });

  it('uses the parent application even when the task has no application label', () => {
    expect(
      getTaskRunDetailsPath(task, 'team', run({ [PipelineRunLabel.APPLICATION]: 'app' })),
    ).toBe('/ns/team/applications/app/taskruns/compile');
  });

  it('uses the known parent rather than conflicting task ownership labels', () => {
    expect(
      getTaskRunDetailsPath(
        {
          ...task,
          metadata: { ...task.metadata, labels: { [PipelineRunLabel.APPLICATION]: 'old-app' } },
        },
        'team',
        run(),
      ),
    ).toBe('/ns/team/pipelineruns/build-1/taskruns/compile');
  });

  it('uses task labels when no parent resource is available', () => {
    expect(getTaskRunDetailsPath(task, 'team')).toBe(
      '/ns/team/pipelineruns/build-1/taskruns/compile',
    );
  });

  it('does not invent a destination for an orphaned task', () => {
    expect(
      getTaskRunDetailsPath({ ...task, metadata: { name: 'orphan' } }, 'team'),
    ).toBeUndefined();
  });
});

describe('pipeline run navigation', () => {
  it('prefers the application route even when a group is present', () => {
    expect(
      getPipelineRunDetailsPath(
        run({
          [PipelineRunLabel.APPLICATION]: 'app',
          [PipelineRunLabel.COMPONENT_GROUP]: 'group',
        }),
      ),
    ).toBe('/ns/team/applications/app/pipelineruns/build-1');
  });

  it('opens the namespace route without an application label', () => {
    expect(getPipelineRunDetailsPath(run())).toBe('/ns/team/pipelineruns/build-1');
  });

  it('returns a group integration test to that test pipeline run list', () => {
    const groupRun = run({
      [PipelineRunLabel.COMPONENT_GROUP]: 'checkout',
      [PipelineRunLabel.APPLICATION]: 'app',
    });
    expect(getIntegrationTestPipelineRunsPath(groupRun, 'team', 'enterprise-contract')).toBe(
      '/ns/team/groups/checkout/integrationtests/enterprise-contract/pipelineruns',
    );
    expect(getPipelineRunBreadcrumbs(groupRun, 'enterprise-contract')?.[2]).toEqual({
      name: 'Pipeline runs',
      path: '/ns/team/groups/checkout/integrationtests/enterprise-contract/pipelineruns',
    });
  });

  it('returns a group snapshot run to that snapshot pipeline run list', () => {
    const groupRun = run({
      [PipelineRunLabel.COMPONENT_GROUP]: 'checkout',
      [PipelineRunLabel.APPLICATION]: 'app',
    });
    expect(getGroupSnapshotPipelineRunsPath(groupRun, 'team', 'snap-1')).toBe(
      '/ns/team/groups/checkout/snapshots/snap-1/pipelineruns',
    );
    expect(getPipelineRunBreadcrumbs(groupRun, undefined, 'snap-1')?.[2]).toEqual({
      name: 'Pipeline runs',
      path: '/ns/team/groups/checkout/snapshots/snap-1/pipelineruns',
    });
  });

  it('does not build a group snapshot list for an application snapshot', () => {
    expect(
      getGroupSnapshotPipelineRunsPath(
        run({ [PipelineRunLabel.APPLICATION]: 'app' }),
        'team',
        'snap-1',
      ),
    ).toBeUndefined();
  });

  it('returns an application integration test to the application pipeline run list', () => {
    expect(
      getIntegrationTestPipelineRunsPath(
        run({ [PipelineRunLabel.APPLICATION]: 'app' }),
        'team',
        'enterprise-contract',
      ),
    ).toBe('/ns/team/applications/app/integrationtests/enterprise-contract/pipelineruns');
  });

  it('uses the build component name when the old component label is absent', () => {
    expect(
      getPipelineRunBreadcrumbs(
        run({ [PipelineRunLabel.BUILD_COMPONENT]: 'devfile-sample-code-with-quarkus' }),
      ),
    ).toEqual([
      { name: 'Components', path: '/ns/team/components' },
      {
        name: 'devfile-sample-code-with-quarkus',
        path: '/ns/team/components/devfile-sample-code-with-quarkus',
      },
      {
        name: 'Pipeline runs',
        path: '/ns/team/components/devfile-sample-code-with-quarkus/activity/pipelineruns',
      },
      { name: 'build-1', path: '/ns/team/pipelineruns/build-1' },
    ]);
  });

  it('uses the queried group when the run has no group label', () => {
    expect(
      getPipelineRunBreadcrumbs(
        run({ [PipelineRunLabel.COMPONENT]: 'api' }),
        undefined,
        undefined,
        'djanaki-samples',
      ),
    ).toEqual([
      { name: 'Groups', path: '/ns/team/groups' },
      { name: 'djanaki-samples', path: '/ns/team/groups/djanaki-samples' },
      { name: 'Pipeline runs', path: '/ns/team/groups/djanaki-samples/pipelineruns' },
      { name: 'build-1', path: '/ns/team/pipelineruns/build-1' },
    ]);
  });

  it('uses the component activity list when a group label has no group query', () => {
    expect(
      getPipelineRunBreadcrumbs(
        run({
          [PipelineRunLabel.COMPONENT_GROUP]: 'group',
          [PipelineRunLabel.COMPONENT]: 'api',
        }),
      ),
    ).toEqual([
      { name: 'Components', path: '/ns/team/components' },
      { name: 'api', path: '/ns/team/components/api' },
      { name: 'Pipeline runs', path: '/ns/team/components/api/activity/pipelineruns' },
      { name: 'build-1', path: '/ns/team/pipelineruns/build-1' },
    ]);
  });

  it('uses the queried group when the run also has a component and a group label', () => {
    expect(
      getPipelineRunBreadcrumbs(
        run({
          [PipelineRunLabel.COMPONENT_GROUP]: 'group',
          [PipelineRunLabel.COMPONENT]: 'api',
        }),
        undefined,
        undefined,
        'djanaki-samples',
      ),
    ).toEqual([
      { name: 'Groups', path: '/ns/team/groups' },
      { name: 'djanaki-samples', path: '/ns/team/groups/djanaki-samples' },
      { name: 'Pipeline runs', path: '/ns/team/groups/djanaki-samples/pipelineruns' },
      { name: 'build-1', path: '/ns/team/pipelineruns/build-1' },
    ]);
  });

  it('keeps the group list when the details link also carries a version', () => {
    expect(
      getPipelineRunBreadcrumbs(
        run({ [PipelineRunLabel.COMPONENT]: 'api' }),
        undefined,
        undefined,
        'djanaki-samples',
        'main',
      )?.[2],
    ).toEqual({
      name: 'Pipeline runs',
      path: '/ns/team/groups/djanaki-samples/pipelineruns',
    });
  });

  it('uses the version activity list when the details link carries a version', () => {
    expect(
      getPipelineRunBreadcrumbs(
        run({
          [PipelineRunLabel.COMPONENT]: 'api',
          [PipelineRunLabel.COMPONENT_VERSION]: 'other',
        }),
        undefined,
        undefined,
        undefined,
        'main',
      ),
    ).toEqual([
      { name: 'Components', path: '/ns/team/components' },
      { name: 'api', path: '/ns/team/components/api' },
      {
        name: 'Pipeline runs',
        path: '/ns/team/components/api/versions/main/activity/pipelineruns',
      },
      { name: 'build-1', path: '/ns/team/pipelineruns/build-1' },
    ]);
  });

  it('falls back to the component without inventing a version', () => {
    expect(getPipelineRunBreadcrumbs(run({ [PipelineRunLabel.COMPONENT]: 'api' }))).toEqual([
      { name: 'Components', path: '/ns/team/components' },
      { name: 'api', path: '/ns/team/components/api' },
      { name: 'Pipeline runs', path: '/ns/team/components/api/activity/pipelineruns' },
      { name: 'build-1', path: '/ns/team/pipelineruns/build-1' },
    ]);
  });

  it.each([
    undefined,
    {},
    { [PipelineRunLabel.COMPONENT_GROUP]: '', [PipelineRunLabel.COMPONENT]: '' },
  ])('omits breadcrumbs when ownership labels are absent: %s', (labels) => {
    expect(getPipelineRunBreadcrumbs(run(labels))).toBeUndefined();
  });
});
