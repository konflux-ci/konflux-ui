import { PipelineRunKind } from '~/types';
import { pipelineRunMatchesCommitSearch } from '../pipeline-run-commit-search';

const revisedModelRun = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'revised-run',
    namespace: 'test-ns',
    labels: {
      'build.konflux-ci.dev/component': 'my-component',
    },
  },
  spec: {},
} as PipelineRunKind;

describe('pipelineRunMatchesCommitSearch', () => {
  it('matches the revised component-model component label', () => {
    expect(pipelineRunMatchesCommitSearch(revisedModelRun, 'my-component')).toBe(true);
  });
});
