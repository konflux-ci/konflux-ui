import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Divider,
  DrawerActions,
  DrawerCloseButton,
  DrawerHead,
  DrawerPanelBody,
} from '@patternfly/react-core';
import { ElementModel, GraphElement } from '@patternfly/react-topology';
import { FeatureFlagIndicator } from '~/feature-flags/FeatureFlagIndicator';
import { useTaskRunsForPipelineRuns } from '~/hooks/useTaskRunsV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { getPipelineRunDetailsPath } from '~/utils/pipeline-run-routes';
import PipelineIcon from '../../../../assets/pipelineIcon.svg';
import { PipelineRunLabel } from '../../../../consts/pipelinerun';
import {
  PIPELINE_RUNS_DETAILS_PATH,
  COMPONENT_DETAILS_V2_PATH,
  COMPONENT_DETAILS_PATH,
  PIPELINE_RUNS_LOG_PATH,
} from '../../../../routes/paths';
import { Timestamp } from '../../../../shared/components/timestamp/Timestamp';
import { PipelineRunKind } from '../../../../types';
import {
  calculateDuration,
  pipelineRunStatus,
  isPipelineV1Beta1,
} from '../../../../utils/pipeline-utils';
import { getPipelineRunMetadata } from '../../../../utils/pipelinerun-metadata';
import RunParamsList from '../../../PipelineRun/PipelineRunDetailsView/tabs/RunParamsList';
import RunResultsList from '../../../PipelineRun/PipelineRunDetailsView/tabs/RunResultsList';
import ScanDescriptionListGroup from '../../../PipelineRun/PipelineRunDetailsView/tabs/ScanDescriptionListGroup';
import { StatusIconWithTextLabel } from '../../../topology/StatusIcon';
import { CommitWorkflowNodeModelData } from '../visualization/commit-visualization-types';

export interface PipelineSidePanelBodyProps {
  onClose: () => void;
  workflowNode: GraphElement<ElementModel, CommitWorkflowNodeModelData>;
}

const BuildSidePanel: React.FC<React.PropsWithChildren<PipelineSidePanelBodyProps>> = ({
  workflowNode,
  onClose,
}) => {
  const namespace = useNamespace();
  const workflowData = workflowNode.getData();
  const pipelineRun = workflowData.resource as PipelineRunKind;
  const [taskRuns, taskRunsLoaded, taskRunsError] = useTaskRunsForPipelineRuns(
    namespace,
    pipelineRun?.metadata?.name ?? '',
  );

  if (!pipelineRun) {
    return null;
  }

  const duration = calculateDuration(
    typeof pipelineRun.status?.startTime === 'string' ? pipelineRun.status?.startTime : '',
    typeof pipelineRun.status?.completionTime === 'string'
      ? pipelineRun.status?.completionTime
      : '',
  );

  const pipelineStatus = pipelineRunStatus(pipelineRun);

  const results = isPipelineV1Beta1(pipelineRun)
    ? pipelineRun.status?.pipelineResults
    : pipelineRun.status?.results;

  const specParams = pipelineRun?.spec?.params;
  const legacyComponentName = getPipelineRunMetadata(pipelineRun, 'component', 'legacy');

  return (
    <>
      <DrawerHead data-test="build-side-panel-head">
        <span className="commit-side-panel__head-title">
          <Link
            to={
              workflowData?.componentName
                ? getPipelineRunDetailsPath(pipelineRun)
                : PIPELINE_RUNS_DETAILS_PATH.createPath({
                    workspaceName: namespace,
                    applicationName: workflowData?.application,
                    pipelineRunName: pipelineRun.metadata?.name,
                  })
            }
          >
            {pipelineRun.metadata?.name}
          </Link>
          <StatusIconWithTextLabel status={workflowNode.getData().status} />
        </span>
        <span className="pf-v6-u-mt-xs commit-side-panel__subtext">
          <PipelineIcon role="img" aria-label="Pipeline run" /> Pipeline run{' '}
          <FeatureFlagIndicator flags={['taskruns-kubearchive']} />
        </span>
        <DrawerActions>
          <DrawerCloseButton onClick={onClose} />
        </DrawerActions>
      </DrawerHead>
      <DrawerPanelBody data-test="build-side-panel-body">
        <DescriptionList
          data-test="pipeline-run-details"
          columnModifier={{
            default: '2Col',
          }}
        >
          <DescriptionListGroup>
            <DescriptionListTerm>Created at</DescriptionListTerm>
            <DescriptionListDescription>
              <Timestamp timestamp={pipelineRun.metadata?.creationTimestamp ?? '-'} />
            </DescriptionListDescription>
          </DescriptionListGroup>
          <DescriptionListGroup>
            <DescriptionListTerm>Duration</DescriptionListTerm>
            <DescriptionListDescription>{duration ?? '-'}</DescriptionListDescription>
          </DescriptionListGroup>
          <DescriptionListGroup>
            <DescriptionListTerm>Type</DescriptionListTerm>
            <DescriptionListDescription>Build</DescriptionListDescription>
          </DescriptionListGroup>
          <DescriptionListGroup>
            <DescriptionListTerm>Pipeline</DescriptionListTerm>
            <DescriptionListDescription>
              {pipelineRun.metadata?.labels[PipelineRunLabel.PIPELINE_NAME] ?? '-'}
            </DescriptionListDescription>
          </DescriptionListGroup>
        </DescriptionList>
        <DescriptionList
          className="pf-v6-u-mt-lg"
          data-test="pipeline-run-details"
          columnModifier={{
            default: '1Col',
          }}
        >
          <DescriptionListGroup>
            <DescriptionListTerm>Component</DescriptionListTerm>
            <DescriptionListDescription>
              {workflowData?.componentName ? (
                <Link
                  to={COMPONENT_DETAILS_V2_PATH.createPath({
                    workspaceName: namespace,
                    componentName: workflowData.componentName,
                  })}
                >
                  {workflowData.componentName}
                </Link>
              ) : legacyComponentName ? (
                pipelineRun.metadata?.labels?.[PipelineRunLabel.APPLICATION] ? (
                  <Link
                    to={COMPONENT_DETAILS_PATH.createPath({
                      workspaceName: namespace,
                      applicationName: pipelineRun.metadata.labels[PipelineRunLabel.APPLICATION],
                      componentName: legacyComponentName,
                    })}
                  >
                    {legacyComponentName}
                  </Link>
                ) : (
                  legacyComponentName
                )
              ) : (
                '-'
              )}
            </DescriptionListDescription>
          </DescriptionListGroup>
          {taskRunsLoaded && !taskRunsError && (
            <ScanDescriptionListGroup taskRuns={taskRuns} hideIfNotFound />
          )}
          <DescriptionListGroup>
            <DescriptionListDescription>
              <Link
                to={
                  workflowData?.componentName
                    ? `${getPipelineRunDetailsPath(pipelineRun)}/logs`
                    : PIPELINE_RUNS_LOG_PATH.createPath({
                        workspaceName: namespace,
                        applicationName: workflowData?.application,
                        pipelineRunName: pipelineRun.metadata?.name,
                      })
                }
              >
                View logs
              </Link>
            </DescriptionListDescription>
          </DescriptionListGroup>
        </DescriptionList>
        {results ? (
          <div className="pf-v6-u-mt-lg">
            <RunResultsList results={results} status={pipelineStatus} compressed />
          </div>
        ) : null}

        {specParams?.length && (
          <>
            <Divider style={{ padding: 'var(--pf-t--global--spacer--lg)' }} />
            <RunParamsList params={specParams} compressed />
          </>
        )}
      </DrawerPanelBody>
    </>
  );
};

export default BuildSidePanel;
