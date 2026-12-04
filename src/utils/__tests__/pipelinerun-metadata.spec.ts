import { PipelineRunLabel } from '~/consts/pipelinerun';
import { PipelineRunKind } from '~/types';
import {
  applyPipelineRunClientFilters,
  buildPipelineRunListQueryPlan,
  getPipelineRunMetadata,
  PipelineRunMetadataFilter,
  toPipelineRunK8sQueryPlan,
  toPipelineRunTektonResultsFilter,
} from '../pipelinerun-metadata';

const createRun = (metadata: {
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
}): PipelineRunKind =>
  ({ apiVersion: 'tekton.dev/v1beta1', kind: 'PipelineRun', metadata }) as PipelineRunKind;

describe('pipelinerun-metadata', () => {
  describe('getPipelineRunMetadata', () => {
    it('should read the legacy component label', () => {
      const run = createRun({
        labels: { [PipelineRunLabel.COMPONENT]: 'api' },
      });
      expect(getPipelineRunMetadata(run, 'component')).toBe('api');
      expect(getPipelineRunMetadata(run, 'component', 'legacy')).toBe('api');
    });

    it('should read the konflux component label', () => {
      const run = createRun({
        labels: { 'build.konflux-ci.dev/component': 'api' },
      });
      expect(getPipelineRunMetadata(run, 'component')).toBe('api');
      expect(getPipelineRunMetadata(run, 'component', 'konflux')).toBe('api');
    });

    it('should prefer the konflux binding when both exist', () => {
      const run = createRun({
        labels: {
          [PipelineRunLabel.COMPONENT]: 'old',
          'build.konflux-ci.dev/component': 'new',
        },
      });
      expect(getPipelineRunMetadata(run, 'component')).toBe('new');
    });

    it('should read the konflux version from annotations and the legacy version from labels', () => {
      const run = createRun({
        labels: { [PipelineRunLabel.COMPONENT_VERSION]: 'v1' },
        annotations: { 'build.konflux-ci.dev/version': 'v2' },
      });
      expect(getPipelineRunMetadata(run, 'componentVersion')).toBe('v2');
      expect(getPipelineRunMetadata(run, 'componentVersion', 'legacy')).toBe('v1');
      expect(getPipelineRunMetadata(run, 'componentVersion', 'konflux')).toBe('v2');
    });

    it('should return undefined when neither binding exists', () => {
      const run = createRun({});
      (['component', 'pipelineType', 'componentVersion'] as const).forEach((field) => {
        expect(getPipelineRunMetadata(run, field)).toBeUndefined();
        expect(getPipelineRunMetadata(run, field, 'legacy')).toBeUndefined();
        expect(getPipelineRunMetadata(run, field, 'konflux')).toBeUndefined();
      });
    });

    it('should ignore the other style in a style-scoped read', () => {
      const run = createRun({
        labels: { 'build.konflux-ci.dev/component': 'api' },
      });
      expect(getPipelineRunMetadata(run, 'component', 'legacy')).toBeUndefined();
    });

    it('should return undefined for an undefined run (loading states)', () => {
      expect(getPipelineRunMetadata(undefined, 'component')).toBeUndefined();
      expect(getPipelineRunMetadata(undefined, 'component', 'legacy')).toBeUndefined();
    });
  });

  describe('toPipelineRunK8sQueryPlan', () => {
    it('should generate a selector for in-filters on label bindings (style-scoped)', () => {
      const plan = toPipelineRunK8sQueryPlan({
        style: 'konflux',
        filters: [
          { field: 'component', operator: 'in', values: ['api'] },
          { field: 'componentVersion', operator: 'in', values: ['v1'] },
        ],
      });
      expect(plan).toEqual({
        selectors: [
          {
            matchExpressions: [
              { key: 'build.konflux-ci.dev/component', operator: 'In', values: ['api'] },
            ],
          },
        ],
        clientFilters: [{ field: 'componentVersion', operator: 'in', values: ['v1'] }],
      });
    });

    it('should use legacy keys for legacy style', () => {
      const plan = toPipelineRunK8sQueryPlan({
        style: 'legacy',
        filters: [
          { field: 'component', operator: 'in', values: ['api'] },
          { field: 'componentVersion', operator: 'in', values: ['v1'] },
        ],
      });
      expect(plan.selectors).toEqual([
        {
          matchExpressions: [
            { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['api'] },
            { key: PipelineRunLabel.COMPONENT_VERSION, operator: 'In', values: ['v1'] },
          ],
        },
      ]);
      expect(plan.clientFilters).toEqual([]);
    });

    it('should return contains and annotation-backed filters as client filters', () => {
      const filters: PipelineRunMetadataFilter[] = [
        { field: 'component', operator: 'contains', values: ['ap'] },
        { field: 'componentVersion', operator: 'in', values: ['v1'] },
      ];
      const plan = toPipelineRunK8sQueryPlan({ style: 'konflux', filters });
      expect(plan.selectors).toEqual([]);
      expect(plan.clientFilters).toEqual(filters);
    });

    it('should put only one field on per-style selectors for mixed queries', () => {
      const plan = toPipelineRunK8sQueryPlan({
        filters: [
          { field: 'component', operator: 'in', values: ['api'] },
          { field: 'pipelineType', operator: 'in', values: ['build'] },
        ],
      });
      expect(plan.selectors).toEqual([
        {
          matchExpressions: [
            { key: 'build.konflux-ci.dev/component', operator: 'In', values: ['api'] },
          ],
        },
        {
          matchExpressions: [
            { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['api'] },
            { key: 'build.konflux-ci.dev/component', operator: 'DoesNotExist' },
          ],
        },
      ]);
      expect(plan.clientFilters).toEqual([
        { field: 'pipelineType', operator: 'in', values: ['build'] },
      ]);
    });

    it('should return an empty plan for empty filters and empty values', () => {
      expect(toPipelineRunK8sQueryPlan({ filters: [] })).toEqual({
        selectors: [],
        clientFilters: [],
      });
      expect(
        toPipelineRunK8sQueryPlan({
          filters: [{ field: 'component', operator: 'in', values: [] }],
        }),
      ).toEqual({ selectors: [], clientFilters: [] });
    });
  });

  describe('toPipelineRunTektonResultsFilter', () => {
    it('should push in-filters to CEL with OR-ed bindings for mixed queries', () => {
      const plan = toPipelineRunTektonResultsFilter({
        filters: [{ field: 'component', operator: 'in', values: ['api'] }],
      });
      expect(plan.cel).toBe(
        `(data.metadata.labels["build.konflux-ci.dev/component"] == "api" || ` +
          `(!data.metadata.labels.contains("build.konflux-ci.dev/component") && ` +
          `data.metadata.labels["${PipelineRunLabel.COMPONENT}"] == "api"))`,
      );
      expect(plan.clientFilters).toEqual([]);
    });

    it('should push annotation-backed in-filters to CEL', () => {
      const plan = toPipelineRunTektonResultsFilter({
        style: 'konflux',
        filters: [{ field: 'componentVersion', operator: 'in', values: ['v1'] }],
      });
      expect(plan.cel).toBe('data.metadata.annotations["build.konflux-ci.dev/version"] == "v1"');
      expect(plan.clientFilters).toEqual([]);
    });

    it('should use only the scoped style binding', () => {
      const plan = toPipelineRunTektonResultsFilter({
        style: 'legacy',
        filters: [{ field: 'pipelineType', operator: 'in', values: ['build'] }],
      });
      expect(plan.cel).toBe(`data.metadata.labels["${PipelineRunLabel.PIPELINE_TYPE}"] == "build"`);
      expect(plan.cel).not.toContain('pipelines.konflux-ci.dev');
    });

    it('should use IN for multiple values', () => {
      const plan = toPipelineRunTektonResultsFilter({
        filters: [{ field: 'component', operator: 'in', values: ['api', 'web'] }],
      });
      expect(plan.cel).toBe(
        `(data.metadata.labels["build.konflux-ci.dev/component"] in ["api","web"] || ` +
          `(!data.metadata.labels.contains("build.konflux-ci.dev/component") && ` +
          `data.metadata.labels["${PipelineRunLabel.COMPONENT}"] in ["api","web"]))`,
      );
    });

    it('should keep contains filters client-side', () => {
      const filter: PipelineRunMetadataFilter = {
        field: 'component',
        operator: 'contains',
        values: ['ap'],
      };
      const plan = toPipelineRunTektonResultsFilter({ filters: [filter] });
      expect(plan.cel).toBe('');
      expect(plan.clientFilters).toEqual([filter]);
    });

    it('should escape double quotes and backslashes in CEL values', () => {
      const plan = toPipelineRunTektonResultsFilter({
        filters: [{ field: 'component', operator: 'in', values: ['a"b\\c'] }],
      });
      expect(plan.cel).toBe(
        `(data.metadata.labels["build.konflux-ci.dev/component"] == "a\\"b\\\\c" || ` +
          `(!data.metadata.labels.contains("build.konflux-ci.dev/component") && ` +
          `data.metadata.labels["${PipelineRunLabel.COMPONENT}"] == "a\\"b\\\\c"))`,
      );
      expect(plan.clientFilters).toEqual([]);
    });

    it('should AND multiple in-filters', () => {
      const plan = toPipelineRunTektonResultsFilter({
        filters: [
          { field: 'component', operator: 'in', values: ['api'] },
          { field: 'pipelineType', operator: 'in', values: ['build'] },
        ],
      });
      expect(plan.cel).toContain('&&');
      expect(plan.cel).toContain('build.konflux-ci.dev/component');
      expect(plan.cel).toContain(PipelineRunLabel.PIPELINE_TYPE);
    });

    it('should return an empty plan for no expressible filters', () => {
      expect(toPipelineRunTektonResultsFilter({ filters: [] })).toEqual({
        cel: '',
        clientFilters: [],
      });
      expect(
        toPipelineRunTektonResultsFilter({
          filters: [{ field: 'component', operator: 'in', values: [] }],
        }),
      ).toEqual({ cel: '', clientFilters: [] });
    });
  });

  describe('applyPipelineRunClientFilters', () => {
    it('should apply in-filters exactly', () => {
      const runs = [
        createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'api' } }),
        createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'web' } }),
      ];
      const filtered = applyPipelineRunClientFilters(runs, [
        { field: 'component', operator: 'in', values: ['api'] },
      ]);
      expect(filtered).toEqual([runs[0]]);
    });

    it('should apply contains filters case-insensitively', () => {
      const runs = [createRun({ annotations: { 'build.konflux-ci.dev/version': 'v1.2.3' } })];
      const filtered = applyPipelineRunClientFilters(runs, [
        { field: 'componentVersion', operator: 'contains', values: ['V1.2'] },
      ]);
      expect(filtered).toEqual(runs);
    });

    it('should read with the scoped style', () => {
      const runs = [
        createRun({
          labels: { [PipelineRunLabel.COMPONENT_VERSION]: 'v1' },
          annotations: { 'build.konflux-ci.dev/version': 'v2' },
        }),
      ];
      const filter: PipelineRunMetadataFilter[] = [
        { field: 'componentVersion', operator: 'in', values: ['v1'] },
      ];
      expect(applyPipelineRunClientFilters(runs, filter, 'legacy')).toEqual(runs);
      expect(applyPipelineRunClientFilters(runs, filter, 'konflux')).toEqual([]);
    });

    it('should prefer the konflux key without a style', () => {
      const runs = [
        createRun({
          labels: {
            [PipelineRunLabel.COMPONENT]: 'old',
            'build.konflux-ci.dev/component': 'new',
          },
        }),
      ];
      expect(
        applyPipelineRunClientFilters(runs, [
          { field: 'component', operator: 'in', values: ['new'] },
        ]),
      ).toEqual(runs);
      expect(
        applyPipelineRunClientFilters(runs, [
          { field: 'component', operator: 'in', values: ['old'] },
        ]),
      ).toEqual([]);
    });

    it('should treat empty values and empty filters as no-ops', () => {
      const runs = [createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'api' } })];
      expect(
        applyPipelineRunClientFilters(runs, [{ field: 'component', operator: 'in', values: [] }]),
      ).toEqual(runs);
      expect(applyPipelineRunClientFilters(runs, [])).toEqual(runs);
    });
  });

  describe('buildPipelineRunListQueryPlan', () => {
    it('should build a selector, CEL filter, and client filters from a query', () => {
      const plan = buildPipelineRunListQueryPlan({
        style: 'legacy',
        filters: [{ field: 'component', operator: 'in', values: ['api'] }],
      });
      expect(plan.selector).toEqual({
        matchExpressions: [{ key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['api'] }],
      });
      expect(plan.tektonResultsFilter).toContain(PipelineRunLabel.COMPONENT);
      expect(plan.clientFilters).toEqual([]);
    });

    it('should merge non-metadata selector extensions', () => {
      const plan = buildPipelineRunListQueryPlan(
        { style: 'legacy', filters: [{ field: 'component', operator: 'in', values: ['api'] }] },
        {
          filterByName: 'my-run',
          matchExpressions: [
            { key: PipelineRunLabel.APPLICATION, operator: 'In', values: ['app'] },
          ],
        },
      );
      expect(plan.selector).toEqual({
        filterByName: 'my-run',
        matchExpressions: [
          { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['api'] },
          { key: PipelineRunLabel.APPLICATION, operator: 'In', values: ['app'] },
        ],
      });
    });

    it('should omit matchExpressions when empty and dedupe client filters', () => {
      const plan = buildPipelineRunListQueryPlan({
        style: 'legacy',
        filters: [{ field: 'component', operator: 'contains', values: ['ap'] }],
      });
      expect(plan.selector).toEqual({});
      expect('matchExpressions' in plan.selector).toBe(false);
      expect(plan.clientFilters).toEqual([
        { field: 'component', operator: 'contains', values: ['ap'] },
      ]);
    });

    it('should reject mixed queries', () => {
      expect(() =>
        buildPipelineRunListQueryPlan({
          filters: [{ field: 'component', operator: 'in', values: ['api'] }],
        }),
      ).toThrow(/Mixed queries are not supported/);
    });
  });
});
