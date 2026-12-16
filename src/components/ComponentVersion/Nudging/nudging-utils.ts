import { NudgeConfigKind, NudgeMode, NudgeRelationship } from '~/types';

export const getOutgoingNudges = (
  nudgeConfig: NudgeConfigKind | null,
  componentName: string | undefined,
  version: string | undefined,
): NudgeRelationship[] =>
  nudgeConfig?.spec.nudges?.filter(
    (n) => n.from.component === componentName && n.from.version === version,
  ) ?? [];

export const getIncomingNudges = (
  nudgeConfig: NudgeConfigKind | null,
  componentName: string | undefined,
  version: string | undefined,
): NudgeRelationship[] =>
  nudgeConfig?.spec.nudges?.filter(
    (n) => n.to.component === componentName && n.to.version === version,
  ) ?? [];

export const getNudgeMode = (nudge: NudgeRelationship): NudgeMode => nudge.mode ?? 'immediate';
