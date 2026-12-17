import { K8sResourceCommon } from './k8s';

export type NudgeMode = 'immediate' | 'validated';

export type NudgeRelationship = {
  from: string;
  to: string;
  mode?: NudgeMode;
  // Reserved for Phase 2 group-based gating; not enforced yet.
  gatingGroup?: string;
};

export type NudgeConfigCondition = {
  type: string;
  status: 'True' | 'False';
  reason: string;
  message: string;
};

export type NudgeConfigStatus = {
  conditions?: NudgeConfigCondition[];
};

export type NudgeConfigKind = K8sResourceCommon & {
  spec: {
    nudges?: NudgeRelationship[];
  };
  status?: NudgeConfigStatus;
};
