import { PipelineRunLabel } from '~/consts/pipelinerun';
import { createTestQueryClient } from '~/unit-test-utils';
import {
  AND,
  createTektonResultsUrl,
  createTaskRunTektonResultsQueryOptions,
  DataType,
  decodeValue,
  decodeValueJson,
  EQ,
  expressionsToFilter,
  TektonResultsOptions,
  getFilteredRecord,
  getPipelineRuns,
  getTaskRuns,
  labelsToFilter,
  NEQ,
  OR,
  RecordsList,
  getTaskRunLog,
  nameFilter,
  commitSearchFilter,
  commitShaFilter,
  selectorToFilter,
} from '../tekton-results';
import { createK8sUtilMock } from '../test-utils';

const commonFetchJSONMock = createK8sUtilMock('commonFetchJSON');
const commonFetchTextMock = createK8sUtilMock('commonFetchText');

it('does not reuse one namespace or batch size for another Tekton query', async () => {
  const client = createTestQueryClient();
  commonFetchJSONMock.mockImplementation((url: string) =>
    Promise.resolve({
      records: [
        {
          data: {
            value: btoa(
              JSON.stringify({
                metadata: { name: url.includes('/first/') ? 'first-run' : 'second-run' },
              }),
            ),
          },
        },
      ],
    }),
  );
  const first = await client.fetchInfiniteQuery(
    createTaskRunTektonResultsQueryOptions('first', { limit: 10 }),
  );
  const second = await client.fetchInfiniteQuery(
    createTaskRunTektonResultsQueryOptions('second', { limit: 10 }),
  );
  expect(first.pages[0].data[0].metadata.name).toBe('first-run');
  expect(second.pages[0].data[0].metadata.name).toBe('second-run');
  commonFetchJSONMock.mockClear();
  await client.fetchInfiniteQuery(createTaskRunTektonResultsQueryOptions('second', { limit: 183 }));
  expect(commonFetchJSONMock).toHaveBeenCalledTimes(1);
  client.clear();
});
const sampleOptions: TektonResultsOptions = {
  filter: 'count > 1',
  selector: {
    matchLabels: {
      test: 'a',
    },
    matchExpressions: [
      {
        key: 'mtest',
        operator: 'Equals',
        values: ['ma'],
      },
    ],
  },
};

const mockEmptyRecordsList: RecordsList = { nextPageToken: null, records: [] };

const mockRecordsList = {
  nextPageToken: null,
  records: [
    {
      data: {
        // {"key":"test1"}
        value: 'eyJrZXkiOiJ0ZXN0MSJ9',
      },
    },
    {
      data: {
        // {"status":{"conditions":[{"status":"Unknown","type":"Succeeded","reason":"Running"}]}}
        value:
          'eyJzdGF0dXMiOnsiY29uZGl0aW9ucyI6W3sic3RhdHVzIjoiVW5rbm93biIsInR5cGUiOiJTdWNjZWVkZWQiLCJyZWFzb24iOiJSdW5uaW5nIn1dfX0=',
      },
    },
    {
      data: {
        // I have no seen status shown as Running in tekton records.
        // We add the test here to ensure when the status is not 'Unknown', we will not filter it out.
        // {"status":{"conditions":[{"status":"Running","type":"Succeeded","reason":"Running"}]}}
        value:
          'eyJzdGF0dXMiOnsiY29uZGl0aW9ucyI6W3sic3RhdHVzIjoiUnVubmluZyIsInR5cGUiOiJTdWNjZWVkZWQiLCJyZWFzb24iOiJSdW5uaW5nIn1dfX0=',
      },
    },
    // The following two records are the regular records we would get in the tekton records.
    {
      data: {
        // {"status":{"conditions":[{"status":"True","type":"Succeeded","reason":"Succeeded"}]}}
        value:
          'eyJzdGF0dXMiOnsiY29uZGl0aW9ucyI6W3sic3RhdHVzIjoiVHJ1ZSIsInR5cGUiOiJTdWNjZWVkZWQiLCJyZWFzb24iOiJTdWNjZWVkZWQifV19fQ==',
      },
    },
    {
      data: {
        // {"status":{"conditions":[{"status":"False","type":"Succeeded","reason":"Failed"}]}}
        value:
          'eyJzdGF0dXMiOnsiY29uZGl0aW9ucyI6W3sic3RhdHVzIjoiRmFsc2UiLCJ0eXBlIjoiU3VjY2VlZGVkIiwicmVhc29uIjoiRmFpbGVkIn1dfX0=',
      },
    },
  ],
} as RecordsList;

const mockResponseList = [
  { key: 'test1' },
  {
    status: {
      conditions: [{ status: 'Unknown', reason: 'Running', type: 'Succeeded' }],
    },
  },
  {
    status: {
      conditions: [{ status: 'Running', reason: 'Running', type: 'Succeeded' }],
    },
  },
  {
    status: {
      conditions: [{ status: 'True', reason: 'Succeeded', type: 'Succeeded' }],
    },
  },
  {
    status: {
      conditions: [{ status: 'False', reason: 'Failed', type: 'Succeeded' }],
    },
  },
];

const mockResponseCheck = [mockResponseList, mockRecordsList] as [unknown[], RecordsList];

const mockPipelineRunReponseCheck = [
  // The pipelinerun should filter the Unknown ones out.
  mockResponseList.filter(
    (record) => !record?.status?.conditions?.some((condition) => condition.status === 'Unknown'),
  ),
  mockRecordsList,
] as [unknown[], RecordsList];

const mockLogsRecordsList = {
  nextPageToken: null,
  records: [
    {
      name: 'test-ns/results/b9f43742-3675-4a71-8d73-31c5f5080a74/records/113298cc-07f9-3ce0-85e3-5cf635eacf62',
      data: {
        value: '',
      },
    },
  ],
} as RecordsList;

const mockLogResponse = 'sample log';

describe('tekton-results', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('decoding', () => {
    it('should decode base64', () => {
      expect(decodeValue('eyJoZWxsbyI6IndvcmxkIn0=')).toEqual('{"hello":"world"}');
    });

    it('should decode base64 to JSON', () => {
      expect(decodeValueJson('eyJoZWxsbyI6IndvcmxkIn0=')).toStrictEqual({ hello: 'world' });
    });
  });

  describe('filter helpers', () => {
    it('should AND filters', () => {
      expect(AND()).toEqual('');
      expect(AND('a')).toEqual('a');
      expect(AND('a', 'b', 'c')).toEqual('a && b && c');
    });

    it('should OR filters', () => {
      expect(OR()).toEqual('');
      expect(OR('a')).toEqual('a');
      expect(OR('a', 'b', 'c')).toEqual('(a || b || c)');
    });

    it('should create equal filters', () => {
      expect(EQ('left', 'right')).toEqual('left == "right"');
    });

    it('should create not equal filters', () => {
      expect(NEQ('left', 'right')).toEqual('left != "right"');
    });

    it('should convert label selector to filters', () => {
      expect(labelsToFilter()).toEqual('');
      expect(labelsToFilter({})).toEqual('');
      expect(labelsToFilter({ foo: 'bar', 'foo/bar.com': 'test' })).toEqual(
        'data.metadata.labels["foo"] == "bar" && data.metadata.labels["foo/bar.com"] == "test"',
      );
    });
  });

  describe('expressionsToFilter', () => {
    it('should convert empty expressions', () => {
      expect(expressionsToFilter([])).toEqual('');
      expect(() =>
        expressionsToFilter([
          {
            key: 'test',
            operator: 'unknown',
          },
        ]),
      ).toThrow();
    });

    it('should convert Exists operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'Exists',
          },
        ]),
      ).toStrictEqual('data.metadata.labels.contains("test")');
    });

    it('should convert DoesNotExist operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'DoesNotExist',
          },
        ]),
      ).toStrictEqual('!data.metadata.labels.contains("test")');
    });

    it('should convert NotIn operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'NotIn',
          },
        ]),
      ).toStrictEqual('');

      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'NotIn',
            values: ['a', 'b'],
          },
        ]),
      ).toStrictEqual('data.metadata.labels["test"] != "a" && data.metadata.labels["test"] != "b"');
    });

    describe('selectorToFilter', () => {
      it('should return the name filters', () => {
        expect(
          selectorToFilter({
            filterByName: 'resource-name',
          }),
        ).toStrictEqual('data.metadata.name.contains("resource-name")');
      });

      it('should return creationTimestamp filter', () => {
        expect(
          selectorToFilter({
            filterByCreationTimestampAfter: '2021-01-01T00:00:00Z',
          }),
        ).toStrictEqual('data.metadata.creationTimestamp > "2021-01-01T00:00:00Z"');

        expect(
          selectorToFilter({
            filterByCreationTimestampAfter: 'not a timestamp',
          }),
        ).toStrictEqual('');
      });

      it('should return the label filter', () => {
        expect(
          selectorToFilter({
            matchLabels: {
              'test-label': 'resource-label',
            },
          }),
        ).toStrictEqual('data.metadata.labels["test-label"] == "resource-label"');
      });

      it('should return the expression filter', () => {
        expect(
          selectorToFilter({
            matchExpressions: [
              {
                key: 'names',
                operator: 'In',
                values: ['resource-name-1', 'resource-name-2'],
              },
            ],
          }),
        ).toStrictEqual('data.metadata.labels["names"] in ["resource-name-1","resource-name-2"]');
      });
    });

    describe('nameFilter', () => {
      it('should return the name filter', () => {
        expect(nameFilter('test-resource-name')).toStrictEqual(
          'data.metadata.name.contains("test-resource-name")',
        );
        expect(nameFilter('TEST-RESOURCE-name')).toStrictEqual(
          'data.metadata.name.contains("test-resource-name")',
        );
      });
    });

    describe('commitSearchFilter', () => {
      it('should return empty string for empty or whitespace-only input', () => {
        expect(commitSearchFilter('')).toStrictEqual('');
        expect(commitSearchFilter('   ')).toStrictEqual('');
      });

      it('should search across commit SHA labels and annotations', () => {
        const result = commitSearchFilter('abc123');
        expect(result).toContain(
          'data.metadata.labels["pipelinesascode.tekton.dev/sha"].contains("abc123")',
        );
        expect(result).toContain(
          'data.metadata.labels["pac.test.appstudio.openshift.io/sha"].contains("abc123")',
        );
        expect(result).toContain(
          'data.metadata.annotations["build.appstudio.redhat.com/commit_sha"].contains("abc123")',
        );
        expect(result).toContain(
          'data.metadata.annotations["build.konflux-ci.dev/commit_sha"].contains("abc123")',
        );
      });

      it('should match the legacy commit_sha only when the konflux annotation is absent', () => {
        const result = commitSearchFilter('abc123');
        expect(result).toContain(
          '(!("build.konflux-ci.dev/commit_sha" in data.metadata.annotations) && ' +
            'data.metadata.annotations["build.appstudio.redhat.com/commit_sha"].contains("abc123"))',
        );
      });

      it('should search across commit title annotation', () => {
        const result = commitSearchFilter('fix button');
        expect(result).toContain(
          'data.metadata.annotations["pipelinesascode.tekton.dev/sha-title"].contains("fix button")',
        );
      });

      it('should search across component labels', () => {
        const result = commitSearchFilter('my-component');
        expect(result).toContain(
          'data.metadata.labels["build.konflux-ci.dev/component"].contains("my-component")',
        );
      });

      it('should match the legacy component label only when the konflux label is absent', () => {
        const result = commitSearchFilter('my-component');
        expect(result).toContain(
          '(!("build.konflux-ci.dev/component" in data.metadata.labels) && data.metadata.labels["appstudio.openshift.io/component"].contains("my-component"))',
        );
      });

      it('should search the konflux component label first, with legacy fallback', () => {
        const result = commitSearchFilter('my-component');
        // konflux-first, matching the in-memory pipelineRunMatchesCommitSearch
        expect(result).toContain(
          'data.metadata.labels["build.konflux-ci.dev/component"].contains("my-component")',
        );
        // the legacy label only matches when the konflux key is absent
        expect(result).toContain(
          '(!("build.konflux-ci.dev/component" in data.metadata.labels) && ' +
            'data.metadata.labels["appstudio.openshift.io/component"].contains("my-component"))',
        );
      });

      it('should search across PR number label and strip # prefix', () => {
        const result = commitSearchFilter('#42');
        expect(result).toContain(
          'data.metadata.labels["pipelinesascode.tekton.dev/pull-request"].contains("42")',
        );
      });

      it('should lowercase the search term', () => {
        const result = commitSearchFilter('ABC123');
        expect(result).toContain(
          'data.metadata.labels["pipelinesascode.tekton.dev/sha"].contains("abc123")',
        );
      });

      it('should produce OR filter across all fields', () => {
        const result = commitSearchFilter('test');
        expect(result).toMatch(/\|\|/);
      });
    });

    describe('commitShaFilter', () => {
      it('should match the konflux commit_sha annotation', () => {
        const result = commitShaFilter('abc123');
        expect(result).toContain(
          'data.metadata.annotations["build.konflux-ci.dev/commit_sha"] == "abc123"',
        );
      });

      it('should keep the legacy commit_sha annotation branch', () => {
        const result = commitShaFilter('abc123');
        expect(result).toContain(
          'data.metadata.annotations["build.appstudio.redhat.com/commit_sha"] == "abc123"',
        );
      });

      it('should match the legacy commit_sha only when the konflux annotation is absent', () => {
        const result = commitShaFilter('abc123');
        expect(result).toContain(
          '(!("build.konflux-ci.dev/commit_sha" in data.metadata.annotations) && ' +
            'data.metadata.annotations["build.appstudio.redhat.com/commit_sha"] == "abc123")',
        );
      });
    });

    it('should convert In operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'In',
          },
        ]),
      ).toStrictEqual('');

      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'In',
            values: ['a', 'b'],
          },
        ]),
      ).toStrictEqual('data.metadata.labels["test"] in ["a","b"]');
    });

    it('should convert Equals operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'Equals',
          },
        ]),
      ).toStrictEqual('');

      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'Equals',
            values: ['a', 'b'],
          },
        ]),
      ).toStrictEqual('data.metadata.labels["test"] == "a"');
    });

    it('should convert NotEquals operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'NotEquals',
          },
        ]),
      ).toStrictEqual('');

      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'NotEquals',
            values: ['a', 'b'],
          },
        ]),
      ).toStrictEqual('data.metadata.labels["test"] != "a"');
    });

    it('should convert NotEqual operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'NotEqual',
          },
        ]),
      ).toStrictEqual('');

      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'NotEqual',
            values: ['a', 'b'],
          },
        ]),
      ).toStrictEqual('data.metadata.labels["test"] != "a"');
    });

    it('should convert GreaterThan operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'GreaterThan',
          },
        ]),
      ).toStrictEqual('');

      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'GreaterThan',
            values: ['5'],
          },
        ]),
      ).toStrictEqual('data.metadata.labels["test"] > 5');
    });

    it('should convert LessThan operator', () => {
      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'LessThan',
          },
        ]),
      ).toStrictEqual('');

      expect(
        expressionsToFilter([
          {
            key: 'test',
            operator: 'LessThan',
            values: ['5'],
          },
        ]),
      ).toStrictEqual('data.metadata.labels["test"] < 5');
    });
  });

  describe('createTektonResultsUrl', () => {
    it('should create minimal URL', () => {
      expect(
        createTektonResultsUrl('test-ns', [DataType.PipelineRun, DataType.PipelineRun_v1beta1]),
      ).toEqual(
        '/plugins/tekton-results/apis/results.tekton.dev/v1alpha2/parents/test-ns/results/-/records?order_by=create_time+desc&page_size=30&PartialResponse=true&fields=records.name%2Crecords.data.value.apiVersion%2Crecords.data.value.kind%2Crecords.data.value.metadata.annotations%2Crecords.data.value.metadata.labels%2Crecords.data.value.metadata.name%2Crecords.data.value.metadata.namespace%2Crecords.data.value.metadata.uid%2Crecords.data.value.metadata.creationTimestamp%2Crecords.data.value.metadata.ownerReferences%2Crecords.data.value.status.conditions%2Crecords.data.value.status.results%2Crecords.data.value.status.startTime%2Crecords.data.value.status.completionTime%2Cnext_page_token%2Crecords.data.value.spec.params%2Crecords.data.value.status.pipelineSpec.tasks%2Crecords.data.value.status.pipelineSpec.finally%2Crecords.data.value.status.pipelineResults&filter=data_type+in+%5B%22tekton.dev%2Fv1.PipelineRun%22%2C%22tekton.dev%2Fv1beta1.PipelineRun%22%5D',
      );
      expect(
        createTektonResultsUrl('test-ns', [DataType.TaskRun, DataType.TaskRun_v1beta1]),
      ).toEqual(
        '/plugins/tekton-results/apis/results.tekton.dev/v1alpha2/parents/test-ns/results/-/records?order_by=create_time+desc&page_size=30&PartialResponse=true&fields=records.name%2Crecords.data.value.apiVersion%2Crecords.data.value.kind%2Crecords.data.value.metadata.annotations%2Crecords.data.value.metadata.labels%2Crecords.data.value.metadata.name%2Crecords.data.value.metadata.namespace%2Crecords.data.value.metadata.uid%2Crecords.data.value.metadata.creationTimestamp%2Crecords.data.value.metadata.ownerReferences%2Crecords.data.value.status.conditions%2Crecords.data.value.status.results%2Crecords.data.value.status.startTime%2Crecords.data.value.status.completionTime%2Cnext_page_token%2Crecords.data.value.status.podName%2Crecords.data.value.status.taskSpec.description%2Crecords.data.value.spec.taskRef.params%2Crecords.data.value.spec.taskRef.name%2Crecords.data.value.spec.params%2Crecords.data.value.spec.containers%2Crecords.data.value.spec.status%2Crecords.data.value.status.taskResults%2Crecords.data.value.status.containerStatuses&filter=data_type+in+%5B%22tekton.dev%2Fv1.TaskRun%22%2C%22tekton.dev%2Fv1beta1.TaskRun%22%5D',
      );
    });

    it('should create URL with nextPageToken', () => {
      expect(
        createTektonResultsUrl(
          'test-ns',
          [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
          null,
          null,
          'test-token',
        ),
      ).toContain('page_token=test-token');
    });

    it('should create URL with filter', () => {
      expect(
        createTektonResultsUrl(
          'test-ns',
          [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
          'foo=bar',
        ),
      ).toEqual(
        '/plugins/tekton-results/apis/results.tekton.dev/v1alpha2/parents/test-ns/results/-/records?order_by=create_time+desc&page_size=30&PartialResponse=true&fields=records.name%2Crecords.data.value.apiVersion%2Crecords.data.value.kind%2Crecords.data.value.metadata.annotations%2Crecords.data.value.metadata.labels%2Crecords.data.value.metadata.name%2Crecords.data.value.metadata.namespace%2Crecords.data.value.metadata.uid%2Crecords.data.value.metadata.creationTimestamp%2Crecords.data.value.metadata.ownerReferences%2Crecords.data.value.status.conditions%2Crecords.data.value.status.results%2Crecords.data.value.status.startTime%2Crecords.data.value.status.completionTime%2Cnext_page_token%2Crecords.data.value.spec.params%2Crecords.data.value.status.pipelineSpec.tasks%2Crecords.data.value.status.pipelineSpec.finally%2Crecords.data.value.status.pipelineResults&filter=data_type+in+%5B%22tekton.dev%2Fv1.PipelineRun%22%2C%22tekton.dev%2Fv1beta1.PipelineRun%22%5D+%26%26+foo%3Dbar',
      );
    });

    it('should create URL with page size', () => {
      // default page size
      expect(
        createTektonResultsUrl('test-ns', [DataType.PipelineRun, DataType.PipelineRun_v1beta1]),
      ).toContain('page_size=30');
      // min page size
      expect(
        createTektonResultsUrl(
          'test-ns',
          [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
          '',
          {
            pageSize: 1,
          },
        ),
      ).toContain('page_size=5');

      // min page size
      expect(
        createTektonResultsUrl(
          'test-ns',
          [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
          '',
          {
            pageSize: 11000,
          },
        ),
      ).toContain('page_size=10000');
    });

    it('should create URL using limit to affect page size', () => {
      expect(
        createTektonResultsUrl(
          'test-ns',
          [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
          '',
          {
            pageSize: 10,
            limit: 5,
          },
        ),
      ).toContain('page_size=5');
    });

    it('should create URL merging filters', () => {
      expect(
        createTektonResultsUrl(
          'test-ns',
          [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
          'foo=bar',
          sampleOptions,
        ),
      ).toContain(
        '/plugins/tekton-results/apis/results.tekton.dev/v1alpha2/parents/test-ns/results/-/records?order_by=create_time+desc&page_size=30&PartialResponse=true&fields=records.name%2Crecords.data.value.apiVersion%2Crecords.data.value.kind%2Crecords.data.value.metadata.annotations%2Crecords.data.value.metadata.labels%2Crecords.data.value.metadata.name%2Crecords.data.value.metadata.namespace%2Crecords.data.value.metadata.uid%2Crecords.data.value.metadata.creationTimestamp%2Crecords.data.value.metadata.ownerReferences%2Crecords.data.value.status.conditions%2Crecords.data.value.status.results%2Crecords.data.value.status.startTime%2Crecords.data.value.status.completionTime%2Cnext_page_token%2Crecords.data.value.spec.params%2Crecords.data.value.status.pipelineSpec.tasks%2Crecords.data.value.status.pipelineSpec.finally%2Crecords.data.value.status.pipelineResults&filter=data_type+in+%5B%22tekton.dev%2Fv1.PipelineRun%22%2C%22tekton.dev%2Fv1beta1.PipelineRun%22%5D+%26%26+foo%3Dbar+%26%26+data.metadata.labels%5B%22test%22%5D+%3D%3D+%22a%22+%26%26+data.metadata.labels%5B%22mtest%22%5D+%3D%3D+%22ma%22+%26%26+count+%3E+1',
      );
    });
  });

  describe('getFilteredRecord', () => {
    it('should return cached value', async () => {
      commonFetchJSONMock.mockReturnValue(mockEmptyRecordsList);

      await getFilteredRecord('test-ns', [DataType.PipelineRun, DataType.PipelineRun_v1beta1]);
      await getFilteredRecord('test-ns', [DataType.PipelineRun, DataType.PipelineRun_v1beta1]);
      expect(commonFetchJSONMock).toHaveBeenCalledTimes(2);

      commonFetchJSONMock.mockClear();

      await getFilteredRecord(
        'test-ns',
        [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
        null,
        null,
        null,
        'cache-key',
      );
      await getFilteredRecord(
        'test-ns',
        [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
        null,
        null,
        null,
        'cache-key',
      );
      expect(commonFetchJSONMock).toHaveBeenCalledTimes(1);
    });

    it('should return empty list for 404 errors', async () => {
      commonFetchJSONMock.mockImplementation(() => {
        throw {
          code: 404,
        };
      });
      const result = await getFilteredRecord('test-ns', [
        DataType.PipelineRun,
        DataType.PipelineRun_v1beta1,
      ]);
      expect(result).toEqual([[], { nextPageToken: null, records: [] }]);
    });

    it('should throw error when non 404 error', async () => {
      commonFetchJSONMock.mockImplementation(() => {
        throw {
          code: 502,
        };
      });
      await expect(
        getFilteredRecord('test-ns', [DataType.PipelineRun, DataType.PipelineRun_v1beta1]),
      ).rejects.toBeTruthy();
    });

    it('should return record list and decoded value', async () => {
      commonFetchJSONMock.mockReturnValue(mockRecordsList);
      expect(
        await getFilteredRecord('test-ns', [DataType.PipelineRun, DataType.PipelineRun_v1beta1]),
      ).toEqual(mockResponseCheck);
    });

    it('should return record list and decoded value', async () => {
      commonFetchJSONMock.mockReturnValue(mockRecordsList);
      expect(
        await getFilteredRecord(
          'test-ns',
          [DataType.PipelineRun, DataType.PipelineRun_v1beta1],
          null,
          { limit: 1 },
        ),
      ).toEqual([
        [mockResponseCheck[0][0]],
        {
          nextPageToken: null,
          records: [mockResponseCheck[1].records[0]],
        },
      ]);
    });
  });

  describe('getPipelineRuns', () => {
    it('should return record list and decoded value', async () => {
      commonFetchJSONMock.mockReturnValue(mockRecordsList);
      expect(await getPipelineRuns('test-ns')).toEqual(mockPipelineRunReponseCheck);
    });

    it('should query tekton results with options', async () => {
      await getPipelineRuns('test-ns', sampleOptions, 'test-token');
      expect(commonFetchJSONMock).toHaveBeenCalledWith(
        '/plugins/tekton-results/apis/results.tekton.dev/v1alpha2/parents/test-ns/results/-/records?order_by=create_time+desc&page_size=30&page_token=test-token&PartialResponse=true&fields=records.name%2Crecords.data.value.apiVersion%2Crecords.data.value.kind%2Crecords.data.value.metadata.annotations%2Crecords.data.value.metadata.labels%2Crecords.data.value.metadata.name%2Crecords.data.value.metadata.namespace%2Crecords.data.value.metadata.uid%2Crecords.data.value.metadata.creationTimestamp%2Crecords.data.value.metadata.ownerReferences%2Crecords.data.value.status.conditions%2Crecords.data.value.status.results%2Crecords.data.value.status.startTime%2Crecords.data.value.status.completionTime%2Cnext_page_token%2Crecords.data.value.spec.params%2Crecords.data.value.status.pipelineSpec.tasks%2Crecords.data.value.status.pipelineSpec.finally%2Crecords.data.value.status.pipelineResults&filter=data_type+in+%5B%22tekton.dev%2Fv1.PipelineRun%22%2C%22tekton.dev%2Fv1beta1.PipelineRun%22%5D+%26%26+data.metadata.labels%5B%22test%22%5D+%3D%3D+%22a%22+%26%26+data.metadata.labels%5B%22mtest%22%5D+%3D%3D+%22ma%22+%26%26+count+%3E+1',
      );
    });
  });

  describe('getTaskRuns', () => {
    it('should return record list and decoded value', async () => {
      commonFetchJSONMock.mockReturnValue(mockRecordsList);
      expect(await getTaskRuns('test-ns')).toEqual(mockResponseCheck);
    });

    it('should query tekton results with options', async () => {
      await getTaskRuns('test-ns', sampleOptions, 'test-token');
      expect(commonFetchJSONMock).toHaveBeenCalledWith(
        '/plugins/tekton-results/apis/results.tekton.dev/v1alpha2/parents/test-ns/results/-/records?order_by=create_time+desc&page_size=30&page_token=test-token&PartialResponse=true&fields=records.name%2Crecords.data.value.apiVersion%2Crecords.data.value.kind%2Crecords.data.value.metadata.annotations%2Crecords.data.value.metadata.labels%2Crecords.data.value.metadata.name%2Crecords.data.value.metadata.namespace%2Crecords.data.value.metadata.uid%2Crecords.data.value.metadata.creationTimestamp%2Crecords.data.value.metadata.ownerReferences%2Crecords.data.value.status.conditions%2Crecords.data.value.status.results%2Crecords.data.value.status.startTime%2Crecords.data.value.status.completionTime%2Cnext_page_token%2Crecords.data.value.status.podName%2Crecords.data.value.status.taskSpec.description%2Crecords.data.value.spec.taskRef.params%2Crecords.data.value.spec.taskRef.name%2Crecords.data.value.spec.params%2Crecords.data.value.spec.containers%2Crecords.data.value.spec.status%2Crecords.data.value.status.taskResults%2Crecords.data.value.status.containerStatuses&filter=data_type+in+%5B%22tekton.dev%2Fv1.TaskRun%22%2C%22tekton.dev%2Fv1beta1.TaskRun%22%5D+%26%26+data.metadata.labels%5B%22test%22%5D+%3D%3D+%22a%22+%26%26+data.metadata.labels%5B%22mtest%22%5D+%3D%3D+%22ma%22+%26%26+count+%3E+1',
      );
    });
  });

  describe('getTaskRunLog', () => {
    it('should return the latest component build task run', async () => {
      commonFetchJSONMock.mockReturnValueOnce(mockLogsRecordsList);
      commonFetchTextMock.mockReturnValueOnce(Promise.resolve(mockLogResponse));
      expect(await getTaskRunLog('test-ns', 'test-id', 'pipelinerun-uid')).toEqual('sample log');
      expect(commonFetchTextMock.mock.calls).toEqual([
        [
          '/plugins/tekton-results/apis/results.tekton.dev/v1alpha2/parents/test-ns/results/pipelinerun-uid/logs/test-id',
        ],
      ]);
    });

    it('should throw error 404 if record not found', async () => {
      commonFetchTextMock.mockClear().mockRejectedValue({ code: 404 });
      await expect(getTaskRunLog('test-ns', 'sample-task-run', 'test')).rejects.toEqual({
        code: 404,
      });
    });

    it('preserves a gateway timeout instead of reporting a missing log', async () => {
      const error = { code: 504, message: 'Gateway Timeout' };
      commonFetchTextMock.mockRejectedValue(error);
      await expect(getTaskRunLog('test-ns', 'sample-task-run', 'test')).rejects.toBe(error);
    });
  });

  it('includes integration commit annotations in a group-scoped Tekton Results query', () => {
    const filter = selectorToFilter({
      matchLabels: { [PipelineRunLabel.COMPONENT_GROUP]: 'checkout' },
      filterByCommit: 'sha',
    });
    expect(filter).toContain(
      'data.metadata.annotations["pac.test.appstudio.openshift.io/sha"] == "sha"',
    );
    expect(filter).toContain(
      'data.metadata.labels["appstudio.openshift.io/component-group"] == "checkout"',
    );
  });
});
