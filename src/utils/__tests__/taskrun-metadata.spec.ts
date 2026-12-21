import { PipelineRunLabel } from '~/consts/pipelinerun';
import { TaskRunKind } from '~/types';
import { getTaskRunMetadata } from '../taskrun-metadata';

const createTaskRun = (metadata: { labels?: Record<string, string> }): TaskRunKind =>
  ({ apiVersion: 'tekton.dev/v1', kind: 'TaskRun', metadata }) as TaskRunKind;

describe('taskrun-metadata', () => {
  describe('getTaskRunMetadata', () => {
    it('should read the legacy component label', () => {
      const taskRun = createTaskRun({
        labels: { [PipelineRunLabel.COMPONENT]: 'api' },
      });
      expect(getTaskRunMetadata(taskRun, 'component')).toBe('api');
      expect(getTaskRunMetadata(taskRun, 'component', 'legacy')).toBe('api');
    });

    it('should read the konflux component label', () => {
      const taskRun = createTaskRun({
        labels: { 'build.konflux-ci.dev/component': 'api' },
      });
      expect(getTaskRunMetadata(taskRun, 'component')).toBe('api');
      expect(getTaskRunMetadata(taskRun, 'component', 'konflux')).toBe('api');
    });

    it('should prefer the konflux binding when both exist', () => {
      const taskRun = createTaskRun({
        labels: {
          [PipelineRunLabel.COMPONENT]: 'old',
          'build.konflux-ci.dev/component': 'new',
        },
      });
      expect(getTaskRunMetadata(taskRun, 'component')).toBe('new');
    });

    it('should read the pipelineType label in both styles', () => {
      const legacyRun = createTaskRun({
        labels: { [PipelineRunLabel.PIPELINE_TYPE]: 'build' },
      });
      expect(getTaskRunMetadata(legacyRun, 'pipelineType')).toBe('build');
      expect(getTaskRunMetadata(legacyRun, 'pipelineType', 'legacy')).toBe('build');

      const konfluxRun = createTaskRun({
        labels: { 'pipelines.konflux-ci.dev/type': 'build' },
      });
      expect(getTaskRunMetadata(konfluxRun, 'pipelineType')).toBe('build');
      expect(getTaskRunMetadata(konfluxRun, 'pipelineType', 'konflux')).toBe('build');
    });

    it('should ignore the other style in a style-scoped read', () => {
      const taskRun = createTaskRun({
        labels: { 'build.konflux-ci.dev/component': 'api' },
      });
      expect(getTaskRunMetadata(taskRun, 'component', 'legacy')).toBeUndefined();
    });

    it('should return undefined when neither binding exists', () => {
      const taskRun = createTaskRun({});
      expect(getTaskRunMetadata(taskRun, 'component')).toBeUndefined();
      expect(getTaskRunMetadata(taskRun, 'component', 'legacy')).toBeUndefined();
      expect(getTaskRunMetadata(taskRun, 'component', 'konflux')).toBeUndefined();
    });

    it('should return undefined for an undefined TaskRun (loading states)', () => {
      expect(getTaskRunMetadata(undefined, 'component')).toBeUndefined();
      expect(getTaskRunMetadata(undefined, 'component', 'legacy')).toBeUndefined();
    });
  });
});
