import type { MetadataStyle } from '~/consts/metadata-style';
import { taskRunMetadataSchema, type TaskRunMetadataField } from '~/consts/taskrun-metadata';
import { TaskRunKind } from '~/types';
import { readMetadataBinding, STYLES } from '~/utils/metadata-binding';

export type { MetadataStyle };

/**
 * Read a semantic field from a TaskRun.
 *
 * @param taskRun - the TaskRun to read.
 * @param field - the semantic field (`component`, `pipelineType`).
 * @param style - with a style, read only that style's binding. **Omitted
 * means a transition read**: prefer the konflux binding, fall back to
 * legacy, return `undefined` if neither exists — mirrors
 * `getPipelineRunMetadata` (ADR 0001 §2).
 * @returns the binding's value, or `undefined` when absent.
 */
export const getTaskRunMetadata = (
  taskRun: TaskRunKind | undefined,
  field: TaskRunMetadataField,
  style?: MetadataStyle,
): string | undefined => {
  // undefined TaskRuns are loading states at call sites
  if (!taskRun) return undefined;
  const bindings = taskRunMetadataSchema[field];
  const candidates = style ? [bindings[style]] : STYLES.map((s) => bindings[s]);
  for (const binding of candidates) {
    const value = readMetadataBinding(taskRun, binding);
    if (value !== undefined) return value;
  }
  return undefined;
};
