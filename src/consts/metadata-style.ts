/**
 * Resource-agnostic metadata-style types shared by every per-resource
 * semantic metadata schema (`pipelineRunMetadataSchema`,
 * `taskRunMetadataSchema`, ...). See ADR 0001 §6: schemas and readers are
 * per resource kind, but may share one generic internal implementation.
 */
export type MetadataStyle = 'legacy' | 'konflux';
export type MetadataLocation = 'label' | 'annotation';
export type MetadataBinding = { key: string; location: MetadataLocation };
