import { PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { PipelineRunKind, PipelineRunStatus } from '~/types';
import { filterPipelineRuns } from '../pipelineruns-filter-utils';

const pipelineRuns: PipelineRunKind[] = [
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1beta1',
    metadata: {
      creationTimestamp: '2022-08-04T16:23:43Z',
      finalizers: Array['chains.tekton.dev/pipelinerun'],
      name: 'basic-node-js-first',
      namespace: 'test',
      ownerReferences: [
        {
          apiVersion: 'appstudio.redhat.com/v1alpha1',
          kind: 'Component',
          name: 'basic-node-js',
          uid: '6b79df0c-1bee-40c0-81ee-7c4d1c9a422f',
        },
      ],
      resourceVersion: '497868251',
      uid: '9c1f121c-1eb6-490f-b2d9-befbfc658df1',
      labels: {
        'appstudio.openshift.io/component': 'sample-component',
        [PipelineRunLabel.PIPELINE_TYPE]: PipelineRunType.TEST,
        [PipelineRunLabel.COMPONENT_VERSION]: 'v1.0',
      },
    },
    spec: {
      key: 'key1',
    },
    status: {
      conditions: [
        {
          status: 'True',
          type: 'Succeeded',
        },
      ],
    } as PipelineRunStatus,
  },
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1beta1',
    metadata: {
      creationTimestamp: '2022-08-04T16:23:43Z',
      finalizers: Array['chains.tekton.dev/pipelinerun'],
      name: 'basic-node-js-second',
      namespace: 'test',
      ownerReferences: [
        {
          apiVersion: 'appstudio.redhat.com/v1alpha1',
          kind: 'Component',
          name: 'basic-node-js',
          uid: '6b79df0c-1bee-40c0-81ee-7c4d1c9a422f',
        },
      ],
      resourceVersion: '497868252',
      uid: '9c1f121c-1eb6-490f-b2d9-befbfc658dfb',
      labels: {
        'appstudio.openshift.io/component': 'test-component',
        [PipelineRunLabel.PIPELINE_TYPE]: PipelineRunType.BUILD,
        [PipelineRunLabel.COMPONENT_VERSION]: 'v2.0',
      },
    },
    spec: {
      key: 'key2',
    },
  },
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1beta1',
    metadata: {
      creationTimestamp: '2022-08-04T16:23:43Z',
      finalizers: Array['chains.tekton.dev/pipelinerun'],
      name: 'basic-node-js-third',
      namespace: 'test',
      ownerReferences: [
        {
          apiVersion: 'appstudio.redhat.com/v1alpha1',
          kind: 'Component',
          name: 'basic-node-js',
          uid: '6b79df0c-1bee-40c0-81ee-7c4d1c9a422f',
        },
      ],
      resourceVersion: '497868253',
      uid: '9c1f121c-1eb6-490f-b2d9-befbfc658dfc',
      labels: {
        'appstudio.openshift.io/component': 'sample-component',
        [PipelineRunLabel.PIPELINE_TYPE]: PipelineRunType.BUILD,
        [PipelineRunLabel.COMPONENT_VERSION]: 'v1.0',
      },
    },
    spec: {
      key: 'key3',
    },
  },
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1beta1',
    metadata: {
      creationTimestamp: '2022-08-04T16:23:43Z',
      name: 'basic-node-js-queued-pac',
      namespace: 'test',
      labels: {
        'appstudio.openshift.io/component': 'sample-component',
        [PipelineRunLabel.PIPELINE_TYPE]: PipelineRunType.BUILD,
        'pipelinesascode.tekton.dev/state': 'queued',
      },
    },
    spec: {
      key: 'key4',
      status: 'PipelineRunPending',
    },
    status: {
      conditions: [
        {
          status: 'Unknown',
          type: 'Succeeded',
          reason: 'PipelineRunPending',
          message: 'PipelineRun is pending',
        },
      ],
    } as PipelineRunStatus,
  },
  {
    kind: 'PipelineRun',
    apiVersion: 'tekton.dev/v1beta1',
    metadata: {
      creationTimestamp: '2022-08-04T16:23:43Z',
      name: 'basic-node-js-queued-kueue',
      namespace: 'test',
      labels: {
        'appstudio.openshift.io/component': 'sample-component',
        [PipelineRunLabel.PIPELINE_TYPE]: PipelineRunType.BUILD,
        'kueue.x-k8s.io/queue-name': 'default-queue',
      },
    },
    spec: {
      key: 'key5',
      status: 'PipelineRunPending',
    },
    status: {
      conditions: [
        {
          status: 'Unknown',
          type: 'Succeeded',
          reason: 'PipelineRunPending',
          message: 'PipelineRun is pending',
        },
      ],
    } as PipelineRunStatus,
  },
];

describe('pipelineruns-filter-utils', () => {
  describe('filterPipelineRuns', () => {
    it('should filter pipeline runs by name', () => {
      const filters = {
        name: 'basic-node-js-first',
        status: [],
        type: [],
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result.length).toBe(1);
      expect(result[0].metadata.name).toBe('basic-node-js-first');
    });

    it('should filter pipeline runs by status', () => {
      const filters = {
        name: '',
        status: ['Succeeded'],
        type: [],
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result.length).toBe(1);
      expect(result[0].metadata.name).toBe('basic-node-js-first');
    });

    it('should filter pipeline runs by type', () => {
      const filters = {
        name: '',
        status: [],
        type: ['build'],
      };
      const expectedNames = [
        'basic-node-js-second',
        'basic-node-js-third',
        'basic-node-js-queued-pac',
        'basic-node-js-queued-kueue',
      ];

      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result.length).toBe(4);
      const resultNames = result.map((plr) => plr.metadata.name);
      expect(resultNames.sort()).toStrictEqual(expectedNames.sort());
    });

    it('should filter pipeline runs by custom filter', () => {
      const filters = {
        name: '',
        status: [],
        type: [],
      };
      const expectedNames = [
        'basic-node-js-first',
        'basic-node-js-third',
        'basic-node-js-queued-pac',
        'basic-node-js-queued-kueue',
      ];
      const customFilter = (plr: PipelineRunKind) =>
        plr.metadata.labels['appstudio.openshift.io/component'] === 'sample-component';

      const result = filterPipelineRuns(pipelineRuns, filters, customFilter);
      expect(result.length).toBe(4);
      const resultNames = result.map((plr) => plr.metadata.name);
      expect(resultNames.sort()).toStrictEqual(expectedNames.sort());
    });

    it('should filter pipeline runs by version using textMatch', () => {
      const filters = {
        name: '',
        status: [],
        type: [],
        version: 'v2.0',
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result).toHaveLength(1);
      expect(result[0].metadata.name).toBe('basic-node-js-second');
    });

    it('should match multiple pipeline runs when version text is shared', () => {
      const filters = {
        name: '',
        status: [],
        type: [],
        version: 'v1.0',
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result).toHaveLength(2);
    });

    it('should filter pipeline runs by component name when componentName is provided', () => {
      const filters = {
        name: '',
        status: [],
        type: [],
      };
      const result = filterPipelineRuns(pipelineRuns, filters, undefined, 'sample-component');
      expect(result).toHaveLength(4);
      expect(result.map((plr) => plr.metadata.name).sort()).toStrictEqual(
        [
          'basic-node-js-first',
          'basic-node-js-third',
          'basic-node-js-queued-pac',
          'basic-node-js-queued-kueue',
        ].sort(),
      );
    });

    it('should match both PAC-queued and Kueue-queued runs for a Queued selection', () => {
      const filters = {
        name: '',
        status: ['Queued'],
        type: [],
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result.map((plr) => plr.metadata.name).sort()).toStrictEqual(
        ['basic-node-js-queued-pac', 'basic-node-js-queued-kueue'].sort(),
      );
    });

    it('should not match queued runs for a Pending selection', () => {
      const filters = {
        name: '',
        status: ['Pending'],
        type: [],
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result.map((plr) => plr.metadata.name).sort()).toStrictEqual(
        ['basic-node-js-second', 'basic-node-js-third'].sort(),
      );
    });

    it('should not filter by status or type when they are undefined', () => {
      const filters = {
        name: '',
        version: '',
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result).toHaveLength(5);
    });

    it('should return all pipeline runs when version is an empty string', () => {
      const filters = {
        name: '',
        status: [],
        type: [],
        version: '',
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result).toHaveLength(5);
    });

    it('should return all pipeline runs when version is undefined (backward compat)', () => {
      const filters = {
        name: '',
        status: [],
        type: [],
      };
      const result = filterPipelineRuns(pipelineRuns, filters);
      expect(result).toHaveLength(5);
    });

    it('should filter konflux-keyed runs semantically', () => {
      const konfluxRun = {
        ...pipelineRuns[0],
        metadata: {
          ...pipelineRuns[0].metadata,
          name: 'konflux-run',
          uid: 'konflux-uid',
          labels: {
            'build.konflux-ci.dev/component': 'sample-component',
            'pipelines.konflux-ci.dev/type': 'build',
          },
          annotations: {
            'build.konflux-ci.dev/version': 'v1.0',
          },
        },
      } as PipelineRunKind;
      const result = filterPipelineRuns(
        [konfluxRun],
        { name: '', status: [], type: ['build'], version: 'v1' },
        undefined,
        'sample-component',
      );
      expect(result).toHaveLength(1);
    });

    describe('style-scoped reads', () => {
      const dualKeyedRun = {
        ...pipelineRuns[0],
        metadata: {
          ...pipelineRuns[0].metadata,
          name: 'dual-keyed-run',
          uid: 'dual-keyed-uid',
          labels: {
            ...pipelineRuns[0].metadata?.labels,
            'build.konflux-ci.dev/component': 'konflux-component',
          },
          annotations: {
            'build.konflux-ci.dev/version': 'v9.9',
          },
        },
      } as PipelineRunKind;
      const emptyFilters = { name: '', status: [], type: [] };

      it('should keep a dual-keyed run visible in a legacy-scoped view', () => {
        const result = filterPipelineRuns(
          [dualKeyedRun],
          emptyFilters,
          undefined,
          'sample-component',
          'legacy',
        );
        expect(result).toHaveLength(1);
      });

      it('should filter a dual-keyed run by its konflux component in a konflux-scoped view', () => {
        const result = filterPipelineRuns(
          [dualKeyedRun],
          emptyFilters,
          undefined,
          'konflux-component',
          'konflux',
        );
        expect(result).toHaveLength(1);
        expect(
          filterPipelineRuns(
            [dualKeyedRun],
            emptyFilters,
            undefined,
            'sample-component',
            'konflux',
          ),
        ).toHaveLength(0);
      });

      it('should filter by the version binding of the given style', () => {
        expect(
          filterPipelineRuns(
            [dualKeyedRun],
            { ...emptyFilters, version: 'v9' },
            undefined,
            undefined,
            'legacy',
          ),
        ).toHaveLength(0);
        expect(
          filterPipelineRuns(
            [dualKeyedRun],
            { ...emptyFilters, version: 'v9' },
            undefined,
            undefined,
            'konflux',
          ),
        ).toHaveLength(1);
      });
    });
  });
});
