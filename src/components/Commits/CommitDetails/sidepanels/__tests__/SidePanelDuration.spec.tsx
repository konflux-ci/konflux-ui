import '@testing-library/jest-dom';
import { ElementModel, GraphElement } from '@patternfly/react-topology';
import { act, screen } from '@testing-library/react';
import { PipelineRunLabel, runStatus } from '~/consts/pipelinerun';
import { useTaskRunsForPipelineRuns } from '~/hooks/useTaskRunsV2';
import { PipelineRunKind } from '~/types';
import { mockUseNamespaceHook, renderWithQueryClient } from '~/unit-test-utils';
import {
  CommitWorkflowNodeModelData,
  CommitWorkflowNodeType,
} from '../../visualization/commit-visualization-types';
import BuildSidePanel from '../BuildSidePanel';
import IntegrationTestSidePanel from '../IntegrationTestSidePanel';

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    Link: (props) => <a href={props.to}>{props.children}</a>,
  };
});

jest.mock('~/hooks/useTaskRunsV2', () => ({
  useTaskRunsForPipelineRuns: jest.fn(),
}));

jest.mock('~/components/CommitsList/CommitDetails/usePipelineRunsForComponentCommit', () => ({
  usePipelineRunsForComponentCommit: jest.fn(() => [[], true, null]),
}));

const mockUseTaskRunsForPipelineRuns = useTaskRunsForPipelineRuns as jest.Mock;

const createPipelineRun = (status?: Record<string, string>): PipelineRunKind =>
  ({
    apiVersion: 'tekton.dev/v1',
    kind: 'PipelineRun',
    metadata: {
      name: 'test-pipeline-run',
      namespace: 'test-namespace',
      creationTimestamp: '2024-01-01T00:00:00Z',
      labels: {
        [PipelineRunLabel.APPLICATION]: 'test-app',
        [PipelineRunLabel.COMPONENT]: 'test-component',
      },
    },
    spec: {},
    status,
  }) as unknown as PipelineRunKind;

const createWorkflowNode = (
  pipelineRun: PipelineRunKind | undefined,
  workflowType: CommitWorkflowNodeType,
): GraphElement<ElementModel, CommitWorkflowNodeModelData> => {
  const workflowData: CommitWorkflowNodeModelData = {
    workflowType,
    status: runStatus.Pending,
    application: 'test-app',
    resource: pipelineRun,
  };
  return {
    getData: jest.fn(() => workflowData),
    getLabel: jest.fn(() => 'test-pipeline-run'),
  } as unknown as GraphElement<ElementModel, CommitWorkflowNodeModelData>;
};

const durationText = () => screen.getByText('Duration').closest('div')?.textContent;

describe.each([
  ['BuildSidePanel', BuildSidePanel, CommitWorkflowNodeType.BUILD],
  ['IntegrationTestSidePanel', IntegrationTestSidePanel, CommitWorkflowNodeType.APPLICATION_TEST],
] as const)('%s duration', (_name, Panel, workflowType) => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseNamespaceHook('test-namespace');
    mockUseTaskRunsForPipelineRuns.mockReturnValue([[], true, null]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const renderPanel = (pipelineRun: PipelineRunKind | undefined) =>
    renderWithQueryClient(
      <Panel workflowNode={createWorkflowNode(pipelineRun, workflowType)} onClose={jest.fn()} />,
    );

  it('shows a dash when the pipeline run has no startTime', () => {
    renderPanel(createPipelineRun({}));
    expect(durationText()).toBe('Duration-');
    expect(screen.queryByText('less than a second')).not.toBeInTheDocument();
  });

  it('shows a dash when the pipeline run has no status at all', () => {
    renderPanel(createPipelineRun(undefined));
    expect(durationText()).toBe('Duration-');
    expect(screen.queryByText('less than a second')).not.toBeInTheDocument();
  });

  it('shows the elapsed time for a completed pipeline run', () => {
    renderPanel(
      createPipelineRun({
        startTime: '2024-01-01T00:00:00Z',
        completionTime: '2024-01-01T00:05:00Z',
      }),
    );
    expect(screen.getByText('5 minutes')).toBeInTheDocument();
  });

  it('still shows "less than a second" for a run that finished instantly', () => {
    renderPanel(
      createPipelineRun({
        startTime: '2024-01-01T00:00:00Z',
        completionTime: '2024-01-01T00:00:00Z',
      }),
    );
    expect(screen.getByText('less than a second')).toBeInTheDocument();
  });

  it('shows a live duration for a running pipeline run without completionTime', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2024-01-01T00:02:00Z'));
    renderPanel(createPipelineRun({ startTime: '2024-01-01T00:00:00Z' }));
    expect(screen.getByText('2 minutes')).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('3 minutes')).toBeInTheDocument();
  });
});

describe('IntegrationTestSidePanel duration without a pipeline run', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseNamespaceHook('test-namespace');
    mockUseTaskRunsForPipelineRuns.mockReturnValue([[], true, null]);
  });

  it('shows a dash when the node has no pipeline run resource', () => {
    renderWithQueryClient(
      <IntegrationTestSidePanel
        workflowNode={createWorkflowNode(undefined, CommitWorkflowNodeType.APPLICATION_TEST)}
        onClose={jest.fn()}
      />,
    );
    expect(durationText()).toBe('Duration-');
  });
});
