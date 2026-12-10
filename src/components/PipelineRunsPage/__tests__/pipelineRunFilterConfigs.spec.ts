import {
  plrNameSearchConfig,
  plrStatusFilterConfig,
  plrTypeFilterConfig,
  plrEventTypeFilterConfig,
  plrVersionFilterConfig,
} from '~/components/PipelineRunsPage/pipelineRunFilterConfigs';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { PipelineRunKind } from '~/types';
import { pipelineRunMetadataSchema } from '~/utils/pipelinerun-metadata';
import { PLRStatus } from '~/utils/plr-status-config';

const run: PipelineRunKind = {
  apiVersion: 'tekton.dev/v1',
  kind: 'PipelineRun',
  metadata: {
    name: 'component-build',
    labels: { [PipelineRunLabel.PULL_REQUEST_NUMBER_LABEL]: '123' },
  },
  spec: {},
};

describe('pipeline run filter configurations', () => {
  it('matches names case-insensitively without changing whitespace semantics', () => {
    const field = plrNameSearchConfig.fields.find(({ value }) => value === 'name');
    expect(field.filterFn(run, 'BUILD')).toBe(true);
    expect(field.filterFn(run, 'other')).toBe(false);
    expect(field.filterFn(run, ' build ')).toBe(false);
  });

  it('matches exact PR numbers', () => {
    const field = plrNameSearchConfig.fields.find(({ value }) => value === 'prNumber');
    expect(field.filterFn(run, '123')).toBe(true);
    expect(field.filterFn(run, '12')).toBe(false);
  });

  it('falls back to the integration test PR label and prefers the PaC label', () => {
    const field = plrNameSearchConfig.fields.find(({ value }) => value === 'prNumber');
    const testRun: PipelineRunKind = {
      ...run,
      metadata: {
        ...run.metadata,
        labels: { [PipelineRunLabel.TEST_PULL_REQUEST_NUMBER_LABEL]: '42' },
      },
    };
    const bothLabelsRun: PipelineRunKind = {
      ...run,
      metadata: {
        ...run.metadata,
        labels: {
          [PipelineRunLabel.PULL_REQUEST_NUMBER_LABEL]: '123',
          [PipelineRunLabel.TEST_PULL_REQUEST_NUMBER_LABEL]: '42',
        },
      },
    };
    expect(field.filterFn(testRun, '42')).toBe(true);
    expect(field.filterFn(bothLabelsRun, '123')).toBe(true);
    expect(field.filterFn(bothLabelsRun, '42')).toBe(false);
  });

  it('uses the shared status registry for client-side filtering', () => {
    expect(plrStatusFilterConfig.filterFn).toBe(PLRStatus.statusFilterFn);
    expect(plrStatusFilterConfig.mode).not.toBe('api');
  });

  it('matches versions from the application label or the new-model version annotation', () => {
    const applicationRun: PipelineRunKind = {
      ...run,
      metadata: {
        ...run.metadata,
        labels: { [pipelineRunMetadataSchema.componentVersion.legacy.key]: 'main' },
      },
    };
    const newModelRun: PipelineRunKind = {
      ...run,
      metadata: {
        ...run.metadata,
        annotations: { [pipelineRunMetadataSchema.componentVersion.konflux.key]: 'release-2.0' },
      },
    };
    expect(plrVersionFilterConfig.filterFn(applicationRun, ['main'])).toBe(true);
    expect(plrVersionFilterConfig.filterFn(newModelRun, ['main', 'release-2.0'])).toBe(true);
    expect(plrVersionFilterConfig.filterFn(newModelRun, ['release'])).toBe(false);
    expect(plrVersionFilterConfig.filterFn(run, ['main'])).toBe(false);
  });

  it('keeps type and event type filters on the API', () => {
    expect(plrTypeFilterConfig).toMatchObject({ param: 'type', mode: 'api' });
    expect(plrEventTypeFilterConfig).toMatchObject({ param: 'eventType', mode: 'api' });
  });
});
