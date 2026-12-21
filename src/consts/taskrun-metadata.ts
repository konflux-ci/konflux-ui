import type { MetadataBinding, MetadataStyle } from './metadata-style';
import { pipelineRunMetadataSchema } from './pipelinerun-metadata';

/**
 * TaskRun metadata bindings. `component` and `pipelineType` are aliased
 * (not re-declared) from the PipelineRun schema's binding objects, since
 * new-model TaskRuns carry the identical konflux keys — ADR 0001 §6: schemas
 * are per resource kind, but may share bindings explicitly rather than
 * through a global key-to-field lookup. Because these are the same objects,
 * not copies, a key change to the PipelineRun schema's `component` or
 * `pipelineType` binding applies here too.
 */
export const taskRunMetadataSchema = {
  component: pipelineRunMetadataSchema.component,
  pipelineType: pipelineRunMetadataSchema.pipelineType,
} as const satisfies Record<string, Partial<Record<MetadataStyle, MetadataBinding>>>;

export type TaskRunMetadataField = keyof typeof taskRunMetadataSchema;
