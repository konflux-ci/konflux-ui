import { ComponentKind, NudgeConfigKind, NudgeMode, NudgeRelationship } from '~/types';

/**
 * Status message that lists Components referenced by nudges and missing from the namespace.
 *
 * @param nudgeConfig - The namespace NudgeConfig, or null when it is absent.
 * @returns The stale-reference message, when the status publishes one.
 */
export const getStaleReferencesMessage = (
  nudgeConfig: NudgeConfigKind | null,
): string | undefined =>
  nudgeConfig?.status?.conditions?.find((condition) =>
    /missing '(?:from|to)' component\(s\)/.test(condition.message),
  )?.message;

const quotedNamespace = (message: string): string | undefined =>
  message.match(/namespace\s+["“]([^"”]+)["”]/)?.[1];

export type MissingNudgeSides = {
  from: string[];
  to: string[];
};

const namesInSegment = (segment: string | undefined): string[] => {
  if (!segment) {
    return [];
  }
  return [
    ...new Set(
      segment
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ];
};

/**
 * Reads missing `from` and `to` component names from a NudgeConfig status message.
 * A segment is present only when that side has missing entries. Names for another
 * namespace are ignored.
 *
 * @param message - `status.conditions` message, when present.
 * @param namespace - Namespace of the NudgeConfig being shown.
 * @returns Missing names for each side. Either list is empty when that side is complete.
 */
export const parseMissingNudgeSides = (
  message: string | undefined,
  namespace: string,
): MissingNudgeSides => {
  if (!message) {
    return { from: [], to: [] };
  }
  const messageNamespace = quotedNamespace(message);
  if (messageNamespace && messageNamespace !== namespace) {
    return { from: [], to: [] };
  }

  return {
    from: namesInSegment(message.match(/missing 'from' component\(s\):\s*([^;]+)/)?.[1]),
    to: namesInSegment(message.match(/missing 'to' component\(s\):\s*([^;]+)/)?.[1]),
  };
};

const componentExists = (name: string, components: ComponentKind[]): boolean =>
  components.some((item) => item.metadata?.name === name);

/**
 * Whether this nudge points at a Component that is not in the namespace.
 * The Component list is preferred because the status message updates only on the next build.
 * `from` and `to` are checked separately, by Component name.
 *
 * @param nudge - One `spec.nudges` entry.
 * @param components - Components in the namespace, when that list has loaded. Omit it to use `missing`.
 * @param missing - Names parsed from the status message.
 * @returns True when `from` or `to` is missing.
 */
export const isNudgeRelationshipStale = (
  nudge: NudgeRelationship,
  components: ComponentKind[] | undefined,
  missing: MissingNudgeSides | undefined,
): boolean => {
  if (components) {
    return !componentExists(nudge.from, components) || !componentExists(nudge.to, components);
  }
  return Boolean(missing?.from.includes(nudge.from) || missing?.to.includes(nudge.to));
};

export const getOutgoingNudges = (
  nudgeConfig: NudgeConfigKind | null,
  componentName: string | undefined,
): NudgeRelationship[] => nudgeConfig?.spec.nudges?.filter((n) => n.from === componentName) ?? [];

export const getIncomingNudges = (
  nudgeConfig: NudgeConfigKind | null,
  componentName: string | undefined,
): NudgeRelationship[] => nudgeConfig?.spec.nudges?.filter((n) => n.to === componentName) ?? [];

export const getNudgeMode = (nudge: NudgeRelationship): NudgeMode => nudge.mode ?? 'immediate';
