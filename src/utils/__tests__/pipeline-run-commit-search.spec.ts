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

  it('matches a term contained in the konflux commit_sha annotation', () => {
    const konfluxShaRun = {
      ...revisedModelRun,
      metadata: {
        ...revisedModelRun.metadata,
        annotations: { 'build.konflux-ci.dev/commit_sha': 'abc123def' },
      },
    } as PipelineRunKind;
    expect(pipelineRunMatchesCommitSearch(konfluxShaRun, 'c123d')).toBe(true);
  });

  it('matches a term contained in the legacy commit_sha annotation (via the transition read)', () => {
    const legacyShaRun = {
      ...revisedModelRun,
      metadata: {
        ...revisedModelRun.metadata,
        annotations: { 'build.appstudio.redhat.com/commit_sha': 'abc123def' },
      },
    } as PipelineRunKind;
    expect(pipelineRunMatchesCommitSearch(legacyShaRun, 'c123d')).toBe(true);
  });

  it('does not match a term that only exists in the absent legacy commit_sha annotation', () => {
    const konfluxShaRun = {
      ...revisedModelRun,
      metadata: {
        ...revisedModelRun.metadata,
        annotations: { 'build.konflux-ci.dev/commit_sha': 'abc123def' },
      },
    } as PipelineRunKind;
    expect(pipelineRunMatchesCommitSearch(konfluxShaRun, 'unknown')).toBe(false);
  });
});
