import { PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { CONFORMA_TASK, EC_TASK } from '~/consts/security';
import { taskRunMetadataSchema } from '~/consts/taskrun-metadata';
import { TektonResourceLabel } from '~/types/coreTekton';
import { buildConformaSecurityTaskRunSelector } from '../conforma-taskrun-query';

describe('buildConformaSecurityTaskRunSelector', () => {
  it('omits the application label when applicationName is undefined', () => {
    const selector = buildConformaSecurityTaskRunSelector(undefined);

    expect(selector.matchLabels).not.toHaveProperty(PipelineRunLabel.APPLICATION);
    expect(selector.matchLabels).toEqual({
      [taskRunMetadataSchema.pipelineType.legacy.key]: PipelineRunType.TEST,
    });
    expect(selector.matchExpressions).toEqual([
      {
        key: TektonResourceLabel.pipelineTask,
        operator: 'In',
        values: [EC_TASK, CONFORMA_TASK],
      },
    ]);
  });

  it('includes the application label when applicationName is provided', () => {
    const selector = buildConformaSecurityTaskRunSelector('test-app');

    expect(selector.matchLabels).toEqual(
      expect.objectContaining({
        [PipelineRunLabel.APPLICATION]: 'test-app',
        [taskRunMetadataSchema.pipelineType.legacy.key]: PipelineRunType.TEST,
      }),
    );
  });

  it('defaults to the legacy style when no style is given', () => {
    const selector = buildConformaSecurityTaskRunSelector('test-app', 'test-component');

    expect(selector.matchLabels).toEqual({
      [PipelineRunLabel.APPLICATION]: 'test-app',
      [taskRunMetadataSchema.component.legacy.key]: 'test-component',
      [taskRunMetadataSchema.pipelineType.legacy.key]: PipelineRunType.TEST,
    });
  });

  it('selects the konflux binding keys when style is "konflux"', () => {
    const selector = buildConformaSecurityTaskRunSelector('test-app', 'test-component', 'konflux');

    expect(selector.matchLabels).toEqual({
      [PipelineRunLabel.APPLICATION]: 'test-app',
      [taskRunMetadataSchema.component.konflux.key]: 'test-component',
      [taskRunMetadataSchema.pipelineType.konflux.key]: PipelineRunType.TEST,
    });
  });
});
