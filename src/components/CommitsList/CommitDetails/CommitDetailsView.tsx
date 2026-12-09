import * as React from 'react';
import { useParams } from 'react-router-dom';
import { Bullseye, Content, ContentVariants, Spinner } from '@patternfly/react-core';
import {
  COMPONENT_ACTIVITY_V2_PATH,
  COMPONENT_COMMIT_DETAILS_PATH,
  COMPONENT_DETAILS_V2_PATH,
  COMPONENTS_PATH,
} from '@routes/paths';
import { RouterParams } from '@routes/utils';
import { getCommitStatusFromPipelineRuns } from '~/components/Commits/commit-status';
import { CommitIcon } from '~/components/Commits/CommitIcon';
import { DetailsPage } from '~/components/DetailsPage';
import { StatusIconWithTextLabel } from '~/components/topology/StatusIcon';
import { PipelineRunType } from '~/consts/pipelinerun';
import { useComponentV2 } from '~/hooks/useComponentsV2';
import { HttpError } from '~/k8s/error';
import ErrorEmptyState from '~/shared/components/empty-state/ErrorEmptyState';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { createCommitObjectFromPLR, getCommitShortName } from '~/utils/commits-utils';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { usePipelineRunsForComponentCommit } from './usePipelineRunsForComponentCommit';

interface CommitDetailsViewProps {
  componentName?: string;
  commitName?: string;
}

const CommitDetailsView: React.FC<CommitDetailsViewProps> = ({
  componentName: componentNameProp,
  commitName: commitNameProp,
}) => {
  const routeParams = useParams<RouterParams>();
  const componentName = componentNameProp ?? routeParams.componentName;
  const commitName = commitNameProp ?? routeParams.commitName;
  const namespace = useNamespace();

  const [component, componentLoaded, componentError] = useComponentV2(
    namespace,
    componentName,
    true,
  );
  const [pipelineRuns, pipelineRunsLoaded, pipelineRunsError] = usePipelineRunsForComponentCommit(
    namespace,
    componentName,
    commitName,
    true,
  );

  const buildPipelineRuns = React.useMemo(
    () =>
      pipelineRuns.filter(
        (run) => getPipelineRunMetadata(run, 'pipelineType', 'konflux') === PipelineRunType.BUILD,
      ),
    [pipelineRuns],
  );

  const commit = React.useMemo(
    () =>
      pipelineRunsLoaded && buildPipelineRuns.length
        ? createCommitObjectFromPLR(buildPipelineRuns[0], 'konflux')
        : null,
    [pipelineRunsLoaded, buildPipelineRuns],
  );

  const commitStatus = React.useMemo(
    () => getCommitStatusFromPipelineRuns(pipelineRuns),
    [pipelineRuns],
  );

  const commitDisplayName = getCommitShortName(commitName ?? '');

  if (!componentLoaded || !pipelineRunsLoaded) {
    return (
      <Bullseye>
        <Spinner data-test="spinner" />
      </Bullseye>
    );
  }

  if (componentError || pipelineRunsError) {
    return getErrorState(
      componentError ?? pipelineRunsError,
      true,
      componentError ? 'component' : 'commit details',
    );
  }

  if (!component || !commit) {
    return (
      <ErrorEmptyState
        httpError={HttpError.fromCode(404)}
        title="Unable to load commit details"
        body="Not found"
      />
    );
  }

  const activityPath = COMPONENT_ACTIVITY_V2_PATH.createPath({
    workspaceName: namespace,
    componentName,
  });

  return (
    <DetailsPage
      headTitle={`Commit ${commitDisplayName}`}
      title={
        <Content component={ContentVariants.h2}>
          <span className="pf-v6-u-mr-sm">
            <CommitIcon isPR={commit.isPullRequest} className="commit-details__title-icon" />{' '}
            <b>{commit.shaTitle}</b>
          </span>
          <StatusIconWithTextLabel status={commitStatus} />
        </Content>
      }
      breadcrumbs={[
        {
          path: COMPONENTS_PATH.createPath({ workspaceName: namespace }),
          name: 'Components',
        },
        {
          path: COMPONENT_DETAILS_V2_PATH.createPath({
            workspaceName: namespace,
            componentName,
          }),
          name: componentName,
        },
        {
          path: activityPath,
          name: 'Activity',
        },
        {
          path: `${activityPath}/latest-commits`,
          name: 'Latest commits',
        },
        {
          path: COMPONENT_COMMIT_DETAILS_PATH.createPath({
            workspaceName: namespace,
            componentName,
            commitName,
          }),
          name: commitDisplayName,
        },
      ]}
      actions={
        commit.shaURL
          ? [
              {
                key: 'go-to-source',
                label: 'Go to source',
                onClick: () => window.open(commit.shaURL),
              },
            ]
          : []
      }
      baseURL={COMPONENT_COMMIT_DETAILS_PATH.createPath({
        workspaceName: namespace,
        componentName,
        commitName,
      })}
      tabs={[
        {
          key: 'index',
          label: 'Details',
          isFilled: true,
        },
        {
          key: 'pipelineruns',
          label: 'Pipeline runs',
        },
      ]}
    />
  );
};

export default CommitDetailsView;
