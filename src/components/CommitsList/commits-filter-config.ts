import { defineFilters } from '~/shared/components/Filter';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import type { CommitRow } from './types';

export const commitsFilterConfig = defineFilters<CommitRow>()([
  {
    type: 'search',
    param: 'commitSearch',
    label: 'Commit',
    mode: 'api',
    group: 'search',
    placeholder: 'Filter by commit sha...',
  },
  {
    type: 'multiSelect',
    param: 'status',
    label: 'Status',
    group: 'attributes',
    filterFn: (commit, selectedStatuses) => selectedStatuses.includes(commit.status),
  },
  {
    type: 'multiSelect',
    param: 'version',
    label: 'Version',
    group: 'attributes',
    filterFn: (commit, selectedVersions) =>
      commit.pipelineRuns.some((run) =>
        selectedVersions.includes(getPipelineRunMetadata(run, 'componentVersion', 'konflux') ?? ''),
      ),
  },
] as const);
