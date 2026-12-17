import { screen, within } from '@testing-library/react';
import { PipelineRunLabel, runStatus } from '~/consts/pipelinerun';
import { TaskRunKind } from '~/types';
import { renderWithQueryClientAndRouter } from '~/unit-test-utils/rendering-utils';
import TaskRunDetailsSection from '../TaskRunDetailsSection';

const baseTaskRun: TaskRunKind = {
  apiVersion: 'tekton.dev/v1',
  kind: 'TaskRun',
  metadata: {
    name: 'compile',
    namespace: 'team',
    labels: {},
  },
  spec: {},
  status: {},
} as unknown as TaskRunKind;

const renderSection = (taskRun: TaskRunKind, applicationName?: string) =>
  renderWithQueryClientAndRouter(
    <TaskRunDetailsSection
      taskRun={taskRun}
      taskRunName="compile"
      applicationName={applicationName}
      namespace="team"
      status={runStatus.Succeeded}
    />,
  );

describe('TaskRunDetailsSection', () => {
  it('links the legacy component when an application is available', () => {
    const taskRun = {
      ...baseTaskRun,
      metadata: {
        ...baseTaskRun.metadata,
        labels: {
          [PipelineRunLabel.COMPONENT]: 'api',
          [PipelineRunLabel.APPLICATION]: 'test-app',
        },
      },
    } as TaskRunKind;

    renderSection(taskRun);

    expect(screen.getByRole('link', { name: 'api' })).toHaveAttribute(
      'href',
      '/ns/team/applications/test-app/components/api',
    );
  });

  it('renders the legacy component as plain text when no application is available', () => {
    const taskRun = {
      ...baseTaskRun,
      metadata: {
        ...baseTaskRun.metadata,
        labels: { [PipelineRunLabel.COMPONENT]: 'api' },
      },
    } as TaskRunKind;

    renderSection(taskRun);

    expect(screen.getByText('api')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'api' })).not.toBeInTheDocument();
  });

  it('renders a dash when no component label exists', () => {
    renderSection(baseTaskRun);

    const componentGroup = screen
      .getByText('Component')
      .closest('.pf-v6-c-description-list__group');
    expect(componentGroup).not.toBeNull();
    expect(within(componentGroup as HTMLElement).getByText('-')).toBeInTheDocument();
  });
});
