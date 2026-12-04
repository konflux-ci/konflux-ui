import { PipelineRunKind } from '~/types';
import { pipelineRunStatus } from '~/utils/pipeline-utils';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { textMatch } from '~/utils/text-filter-utils';

export type PipelineRunsFilterState = {
  name: string;
  status?: string[];
  type?: string[];
  version?: string;
};

export const filterPipelineRuns = (
  pipelineRuns: PipelineRunKind[],
  filters: PipelineRunsFilterState,
  customFilter?: (plr: PipelineRunKind) => boolean,
  componentName?: string,
): PipelineRunKind[] => {
  const { name, status, type, version } = filters;

  return pipelineRuns
    .filter((plr) => {
      const runType = getPipelineRunMetadata(plr, 'pipelineType');
      return (
        textMatch(plr.metadata.name, name) &&
        (!componentName || textMatch(getPipelineRunMetadata(plr, 'component'), componentName)) &&
        (!status?.length || status.includes(pipelineRunStatus(plr))) &&
        (!type?.length || type.includes(runType)) &&
        (!version || textMatch(getPipelineRunMetadata(plr, 'componentVersion'), version))
      );
    })
    .filter((plr) => !customFilter || customFilter(plr));
};
