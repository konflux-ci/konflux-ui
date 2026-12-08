import * as React from 'react';
import { Link } from 'react-router-dom';
import { Truncate } from '@patternfly/react-core';
import { COMPONENT_COMMIT_DETAILS_PATH } from '@routes/paths';
import { useCommitActions } from '~/components/Commits/commit-actions';
import CommitLabel from '~/components/Commits/commit-label/CommitLabel';
import { CommitIcon } from '~/components/Commits/CommitIcon';
import { StatusIconWithText } from '~/components/StatusIcon/StatusIcon';
import { RUN_STATUS_PRIORITY, runStatus } from '~/consts/pipelinerun';
import ActionMenu from '~/shared/components/action-menu/ActionMenu';
import ExternalLink from '~/shared/components/links/ExternalLink';
import { ColumnDefinition } from '~/shared/components/TableV2';
import { Timestamp } from '~/shared/components/timestamp/Timestamp';
import { createRepoBranchURL } from '~/utils/commits-utils';
import type { CommitRow } from './types';

const CommitActionsCell: React.FC<{ commit: CommitRow }> = ({ commit }) => {
  const actions = useCommitActions(commit);
  return <ActionMenu actions={actions} />;
};

const statusWeight = (status: runStatus) => RUN_STATUS_PRIORITY[status] ?? 0;

export const commitsTableColumns: ColumnDefinition<CommitRow>[] = [
  {
    id: 'commit',
    header: 'Commit',
    accessorFn: (row) => row.shaTitle ?? '',
    pinned: 'start',
    nonHidable: true,
    sortable: true,
    size: 4,
    cell: (info) => {
      const commit = info.row.original;
      const namespace = commit.pipelineRuns[0]?.metadata?.namespace ?? '';
      const componentName = commit.components[0] ?? '';
      const pullRequestLabel = commit.isPullRequest ? `#${commit.pullRequestNumber} ` : '';

      return (
        <>
          <CommitIcon isPR={commit.isPullRequest} className="sha-title-icon" />
          <Link
            to={COMPONENT_COMMIT_DETAILS_PATH.createPath({
              workspaceName: namespace,
              componentName,
              commitName: commit.sha,
            })}
          >
            {pullRequestLabel}
            {commit.shaTitle}
          </Link>
          {commit.shaURL ? (
            <>
              {' '}
              <CommitLabel
                gitProvider={commit.gitProvider}
                sha={commit.sha}
                shaURL={commit.shaURL}
              />
            </>
          ) : null}
        </>
      );
    },
  },
  {
    id: 'branch',
    header: 'Branch',
    accessorFn: (row) => row.branch,
    sortable: true,
    size: 2,
    cell: (info) => {
      const commit = info.row.original;
      const branchUrl = createRepoBranchURL(commit);
      return branchUrl ? (
        <ExternalLink href={branchUrl} text={commit.branch} />
      ) : (
        <>{commit.branch || '-'}</>
      );
    },
  },
  {
    id: 'byUser',
    header: 'By user',
    accessorFn: (row) => row.user,
    sortable: true,
    size: 2,
    cell: (info) => <Truncate content={info.row.original.user || '-'} />,
  },
  {
    id: 'creationTime',
    header: 'Latest commit at',
    accessorFn: (row) => row.creationTime ?? '',
    sortable: true,
    size: 2,
    cell: (info) => <Timestamp timestamp={info.row.original.creationTime} />,
  },
  {
    id: 'status',
    header: 'Status',
    accessorFn: (row) => row.status,
    sortable: true,
    size: 2,
    sortFn: (rowA, rowB) => statusWeight(rowA.original.status) - statusWeight(rowB.original.status),
    cell: (info) => <StatusIconWithText status={info.row.original.status} />,
  },
  {
    id: 'actions',
    header: '',
    pinned: 'end',
    nonHidable: true,
    width: '48px',
    cell: (info) => <CommitActionsCell commit={info.row.original} />,
  },
];
