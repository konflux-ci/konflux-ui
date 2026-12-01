import { PipelineRunKind } from '~/types';
import {
  getPipelineRunComponentName,
  getPipelineRunType,
  getPipelineRunVersion,
  pipelineRunStatus,
} from '~/utils/pipeline-utils';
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
      const runType = getPipelineRunType(plr);
      return (
        textMatch(plr.metadata.name, name) &&
        (!componentName || textMatch(getPipelineRunComponentName(plr), componentName)) &&
        (!status?.length || status.includes(pipelineRunStatus(plr))) &&
        (!type?.length || type.includes(runType)) &&
        (!version || textMatch(getPipelineRunVersion(plr), version))
      );
    })
    .filter((plr) => !customFilter || customFilter(plr));
};
