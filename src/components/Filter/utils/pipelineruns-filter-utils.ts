import { PipelineRunKind } from '~/types';
import { pipelineRunStatus } from '~/utils/pipeline-utils';
import { getPipelineRunMetadata, type MetadataStyle } from '~/utils/pipelinerun-metadata';
import { textMatch } from '~/utils/text-filter-utils';

export type PipelineRunsFilterState = {
  name: string;
  status?: string[];
  type?: string[];
  version?: string;
};

/**
 * Client-side text/status filtering for PipelineRun lists.
 *
 * Component, type and version reads are semantic (ADR 0001 §2). Pass the
 * view's metadata `style` so reads are scoped to that binding: a
 * legacy-scoped view keeps dual-keyed runs visible under their legacy
 * component. Without a style, reads use the transition precedence
 * (konflux key preferred, legacy fallback).
 */
export const filterPipelineRuns = (
  pipelineRuns: PipelineRunKind[],
  filters: PipelineRunsFilterState,
  customFilter?: (plr: PipelineRunKind) => boolean,
  componentName?: string,
  style?: MetadataStyle,
): PipelineRunKind[] => {
  const { name, status, type, version } = filters;

  return pipelineRuns
    .filter((plr) => {
      const runType = getPipelineRunMetadata(plr, 'pipelineType', style);
      return (
        textMatch(plr.metadata.name, name) &&
        (!componentName ||
          textMatch(getPipelineRunMetadata(plr, 'component', style), componentName)) &&
        (!status?.length || status.includes(pipelineRunStatus(plr))) &&
        (!type?.length || type.includes(runType)) &&
        (!version || textMatch(getPipelineRunMetadata(plr, 'componentVersion', style), version))
      );
    })
    .filter((plr) => !customFilter || customFilter(plr));
};
