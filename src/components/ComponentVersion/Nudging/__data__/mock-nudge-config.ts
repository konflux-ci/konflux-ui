import { NudgeConfigKind } from '~/types';

export const mockNudgeConfig: NudgeConfigKind = {
  apiVersion: 'appstudio.redhat.com/v1beta2',
  kind: 'NudgeConfig',
  metadata: { name: 'nudge-config', namespace: 'test-ns' },
  spec: {
    nudges: [
      {
        from: { component: 'app1', version: 'stable' },
        to: { component: 'app2', version: 'stable' },
      },
      {
        from: { component: 'app1', version: 'stable' },
        to: { component: 'app2', version: 'next' },
      },
      {
        from: { component: 'app2', version: 'stable' },
        to: { component: 'app3', version: 'stable' },
        mode: 'validated',
      },
      {
        from: { component: 'app4', version: 'stable' },
        to: { component: 'app1', version: 'stable' },
        mode: 'immediate',
      },
    ],
  },
};
