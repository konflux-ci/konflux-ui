import { PipelineRunLabel } from './pipelinerun';

export type MetadataStyle = 'legacy' | 'konflux';
export type MetadataLocation = 'label' | 'annotation';
export type MetadataBinding = { key: string; location: MetadataLocation };

/** Single source of truth for PipelineRun metadata bindings per style. */
export const pipelineRunMetadataSchema = {
  component: {
    legacy: { key: PipelineRunLabel.COMPONENT, location: 'label' },
    konflux: { key: 'build.konflux-ci.dev/component', location: 'label' },
  },
  pipelineType: {
    legacy: { key: PipelineRunLabel.PIPELINE_TYPE, location: 'label' },
    konflux: { key: 'pipelines.konflux-ci.dev/type', location: 'label' },
  },
  componentVersion: {
    legacy: { key: PipelineRunLabel.COMPONENT_VERSION, location: 'label' },
    konflux: { key: 'build.konflux-ci.dev/version', location: 'annotation' },
  },
  scenario: {
    legacy: { key: PipelineRunLabel.TEST_SERVICE_SCENARIO, location: 'label' },
    konflux: { key: PipelineRunLabel.TEST_SERVICE_SCENARIO, location: 'label' },
  },
  commitSha: {
    legacy: { key: PipelineRunLabel.COMMIT_ANNOTATION, location: 'annotation' },
    konflux: { key: 'build.konflux-ci.dev/commit_sha', location: 'annotation' },
  },
  targetBranch: {
    legacy: { key: PipelineRunLabel.COMMIT_BRANCH_ANNOTATION, location: 'annotation' },
    konflux: { key: 'build.konflux-ci.dev/target_branch', location: 'annotation' },
  },
  repo: {
    legacy: { key: PipelineRunLabel.BUILD_SERVICE_REPO_ANNOTATION, location: 'annotation' },
    konflux: { key: 'build.konflux-ci.dev/repo', location: 'annotation' },
  },
} as const satisfies Record<string, Partial<Record<MetadataStyle, MetadataBinding>>>;
