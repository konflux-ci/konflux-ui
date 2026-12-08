import { defineFilters } from '~/shared/components/Filter';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { textMatch } from '~/utils/text-filter-utils';
import type { CommitRow } from './types';

export const commitsFilterConfig = defineFilters<CommitRow>()([
  {
    type: 'search',
    param: 'commitSearch',
    label: 'Commit',
    mode: 'api',
    group: 'search',
    placeholder: 'Filter by commit...',
  },
  {
    type: 'multiSelect',
    param: 'status',
    label: 'Status',
    group: 'attributes',
    filterFn: (commit, selectedStatuses) => selectedStatuses.includes(commit.status),
  },
  {
    type: 'search',
    param: 'branchVersion',
    label: 'Branch / version',
    group: 'attributes',
    filterFn: (commit, value) =>
      textMatch(commit.branch, value) ||
      commit.pipelineRuns.some((run) =>
        textMatch(getPipelineRunMetadata(run, 'componentVersion', 'konflux') ?? '', value),
      ),
  },
] as const);
