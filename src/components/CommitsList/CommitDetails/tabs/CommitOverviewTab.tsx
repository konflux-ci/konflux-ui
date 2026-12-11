import * as React from 'react';
import { useParams } from 'react-router-dom';
import {
  Bullseye,
  Content,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  EmptyState,
  EmptyStateBody,
  Flex,
  FlexItem,
  Spinner,
} from '@patternfly/react-core';
import { RouterParams } from '@routes/utils';
import CommitLabel from '~/components/Commits/commit-label/CommitLabel';
import { getCommitStatusFromPipelineRuns } from '~/components/Commits/commit-status';
import { StatusIconWithTextLabel } from '~/components/topology/StatusIcon';
import { PipelineRunType } from '~/consts/pipelinerun';
import ExternalLink from '~/shared/components/links/ExternalLink';
import { Timestamp } from '~/shared/components/timestamp/Timestamp';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import {
  createCommitObjectFromPLR,
  createRepoBranchURL,
  createRepoPullRequestURL,
} from '~/utils/commits-utils';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { usePipelineRunsForComponentCommit } from '../usePipelineRunsForComponentCommit';
import ComponentCommitVisualization from '../visualization/ComponentCommitVisualization';

const CommitOverviewTab: React.FC = () => {
  const { componentName, commitName } = useParams<RouterParams>();
  const namespace = useNamespace();
  const [pipelineRuns, loaded, error] = usePipelineRunsForComponentCommit(
    namespace,
    componentName,
    commitName,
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
      loaded && buildPipelineRuns.length
        ? createCommitObjectFromPLR(buildPipelineRuns[0], 'konflux')
        : null,
    [loaded, buildPipelineRuns],
  );

  const commitStatus = React.useMemo(
    () => getCommitStatusFromPipelineRuns(pipelineRuns),
    [pipelineRuns],
  );

  if (!loaded) {
    return (
      <Bullseye>
        <Spinner data-test="spinner" />
      </Bullseye>
    );
  }

  if (error) {
    return getErrorState(error, loaded, 'commit');
  }

  if (!commit) {
    return (
      <EmptyState titleText="Commit not found" headingLevel="h4" data-test="commit-not-found">
        <EmptyStateBody>
          No data was found for commit {commitName} in component {componentName}.
        </EmptyStateBody>
      </EmptyState>
    );
  }

  return (
    <>
      <Content component="p">Events progression triggered by the commit.</Content>
      <ComponentCommitVisualization commit={commit} componentName={componentName} />
      <Flex className="pf-v6-u-py-lg">
        <FlexItem flex={{ default: 'flex_3' }}>
          <DescriptionList data-test="commit-details" columnModifier={{ default: '1Col' }}>
            <DescriptionListGroup>
              <DescriptionListTerm>Commit</DescriptionListTerm>
              <DescriptionListDescription>
                <CommitLabel
                  gitProvider={commit.gitProvider}
                  sha={commit.sha}
                  shaURL={commit.shaURL}
                />
              </DescriptionListDescription>
            </DescriptionListGroup>
            {commit.isPullRequest ? (
              <DescriptionListGroup>
                <DescriptionListTerm>Pull request</DescriptionListTerm>
                <DescriptionListDescription>
                  {createRepoPullRequestURL(commit) ? (
                    <ExternalLink
                      href={createRepoPullRequestURL(commit)}
                      text={`${commit.pullRequestNumber}`}
                    />
                  ) : (
                    commit.pullRequestNumber
                  )}
                </DescriptionListDescription>
              </DescriptionListGroup>
            ) : null}
            <DescriptionListGroup>
              <DescriptionListTerm>Branch</DescriptionListTerm>
              <DescriptionListDescription>
                {createRepoBranchURL(commit) ? (
                  <ExternalLink href={createRepoBranchURL(commit)} text={commit.branch} />
                ) : (
                  commit.branch || '-'
                )}
              </DescriptionListDescription>
            </DescriptionListGroup>
            <DescriptionListGroup>
              <DescriptionListTerm>By</DescriptionListTerm>
              <DescriptionListDescription>{commit.user || '-'}</DescriptionListDescription>
            </DescriptionListGroup>
            <DescriptionListGroup>
              <DescriptionListTerm>Created at</DescriptionListTerm>
              <DescriptionListDescription>
                <Timestamp timestamp={commit.creationTime} />
              </DescriptionListDescription>
            </DescriptionListGroup>
          </DescriptionList>
        </FlexItem>
        <FlexItem flex={{ default: 'flex_3' }}>
          <DescriptionList data-test="commit-details" columnModifier={{ default: '1Col' }}>
            <DescriptionListGroup>
              <DescriptionListTerm>Status</DescriptionListTerm>
              <DescriptionListDescription>
                <StatusIconWithTextLabel status={commitStatus} />
              </DescriptionListDescription>
            </DescriptionListGroup>
            <DescriptionListGroup>
              <DescriptionListTerm>Component</DescriptionListTerm>
              <DescriptionListDescription>{componentName}</DescriptionListDescription>
            </DescriptionListGroup>
          </DescriptionList>
        </FlexItem>
      </Flex>
    </>
  );
};

export default CommitOverviewTab;
