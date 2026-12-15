import { PipelineRunLabel } from '~/consts/pipelinerun';
import { PipelineRunKind } from '~/types';
import {
  applyPipelineRunClientFilters,
  buildPipelineRunListQueryPlan,
  getPipelineRunMetadata,
  inferPipelineRunMetadataStyle,
  pipelineRunMatchesMetadataFilters,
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

    it('should read the scenario label in both styles', () => {
      // shared-domain label: one key serves both models
      const run = createRun({ labels: { [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 's1' } });
      expect(getPipelineRunMetadata(run, 'scenario')).toBe('s1');
      expect(getPipelineRunMetadata(run, 'scenario', 'legacy')).toBe('s1');
      expect(getPipelineRunMetadata(run, 'scenario', 'konflux')).toBe('s1');
    });

    it('should read the renamed commit_sha annotation in both styles', () => {
      const konfluxOnly = createRun({
        annotations: { 'build.konflux-ci.dev/commit_sha': 'abc123' },
      });
      expect(getPipelineRunMetadata(konfluxOnly, 'commitSha')).toBe('abc123');
      expect(getPipelineRunMetadata(konfluxOnly, 'commitSha', 'konflux')).toBe('abc123');
      expect(getPipelineRunMetadata(konfluxOnly, 'commitSha', 'legacy')).toBeUndefined();

      const legacyOnly = createRun({
        annotations: { [PipelineRunLabel.COMMIT_ANNOTATION]: 'abc123' },
      });
      expect(getPipelineRunMetadata(legacyOnly, 'commitSha')).toBe('abc123');
      expect(getPipelineRunMetadata(legacyOnly, 'commitSha', 'legacy')).toBe('abc123');
    });

    it('should prefer the konflux commit_sha when both annotations exist', () => {
      const run = createRun({
        annotations: {
          [PipelineRunLabel.COMMIT_ANNOTATION]: 'old',
          'build.konflux-ci.dev/commit_sha': 'new',
        },
      });
      expect(getPipelineRunMetadata(run, 'commitSha')).toBe('new');
    });

    it('should read the renamed target_branch annotation in both styles', () => {
      const konfluxOnly = createRun({
        annotations: { 'build.konflux-ci.dev/target_branch': 'main' },
      });
      expect(getPipelineRunMetadata(konfluxOnly, 'targetBranch')).toBe('main');

      const legacyOnly = createRun({
        annotations: { [PipelineRunLabel.COMMIT_BRANCH_ANNOTATION]: 'main' },
      });
      expect(getPipelineRunMetadata(legacyOnly, 'targetBranch')).toBe('main');
      expect(getPipelineRunMetadata(legacyOnly, 'targetBranch', 'legacy')).toBe('main');
    });

    it('should read the renamed repo annotation in both styles', () => {
      const konfluxOnly = createRun({
        annotations: { 'build.konflux-ci.dev/repo': 'https://github.com/org/repo' },
      });
      expect(getPipelineRunMetadata(konfluxOnly, 'repo')).toBe('https://github.com/org/repo');

      const legacyOnly = createRun({
        annotations: {
          [PipelineRunLabel.BUILD_SERVICE_REPO_ANNOTATION]: 'https://github.com/org/repo',
        },
      });
      expect(getPipelineRunMetadata(legacyOnly, 'repo')).toBe('https://github.com/org/repo');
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

  describe('inferPipelineRunMetadataStyle', () => {
    it('should infer konflux from any konflux binding', () => {
      const runs = [
        createRun({ labels: { 'build.konflux-ci.dev/component': 'api' } }),
        createRun({ labels: { 'pipelines.konflux-ci.dev/type': 'build' } }),
        createRun({ annotations: { 'build.konflux-ci.dev/version': 'v1' } }),
        createRun({ annotations: { 'build.konflux-ci.dev/commit_sha': 'abc123' } }),
        createRun({ annotations: { 'build.konflux-ci.dev/repo': 'https://github.com/org/repo' } }),
      ];
      runs.forEach((run) => expect(inferPipelineRunMetadataStyle(run)).toBe('konflux'));
    });

    it('should infer legacy from a legacy-only commit_sha annotation', () => {
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ annotations: { [PipelineRunLabel.COMMIT_ANNOTATION]: 'abc123' } }),
        ),
      ).toBe('legacy');
    });

    it('should infer legacy when only legacy bindings exist', () => {
      const runs = [
        createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'api' } }),
        createRun({
          labels: {
            [PipelineRunLabel.COMPONENT]: 'api',
            [PipelineRunLabel.PIPELINE_TYPE]: 'build',
          },
        }),
        createRun({ labels: { [PipelineRunLabel.COMPONENT_VERSION]: 'v1' } }),
      ];
      runs.forEach((run) => expect(inferPipelineRunMetadataStyle(run)).toBe('legacy'));
    });

    it('should not infer konflux from shared-key fields like the scenario label', () => {
      // both models stamp the same scenario label; it cannot discriminate
      // style — a legacy test run carrying only it must stay legacy
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ labels: { [PipelineRunLabel.TEST_SERVICE_SCENARIO]: 's1' } }),
        ),
      ).toBe('legacy');
    });

    it('should infer konflux when both styles are keyed', () => {
      const run = createRun({
        labels: {
          [PipelineRunLabel.COMPONENT]: 'old',
          'build.konflux-ci.dev/component': 'new',
        },
      });
      expect(inferPipelineRunMetadataStyle(run)).toBe('konflux');
    });

    it('should default to legacy for a run without metadata bindings', () => {
      expect(inferPipelineRunMetadataStyle(createRun({}))).toBe('legacy');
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
          // single-value in-filters emit matchLabels (Equals), not In expressions
          { matchLabels: { 'build.konflux-ci.dev/component': 'api' } },
        ],
        clientFilters: [{ field: 'componentVersion', operator: 'in', values: ['v1'] }],
      });
    });

    it('should emit matchLabels for equals-filters on label bindings', () => {
      const plan = toPipelineRunK8sQueryPlan({
        style: 'konflux',
        filters: [
          { field: 'component', operator: 'equals', value: 'api' },
          { field: 'pipelineType', operator: 'equals', value: 'build' },
        ],
      });
      expect(plan).toEqual({
        selectors: [
          {
            matchLabels: {
              'build.konflux-ci.dev/component': 'api',
              'pipelines.konflux-ci.dev/type': 'build',
            },
          },
        ],
        clientFilters: [],
      });
    });

    it('should keep equals-filters on annotation bindings as client filters', () => {
      const plan = toPipelineRunK8sQueryPlan({
        style: 'konflux',
        filters: [{ field: 'componentVersion', operator: 'equals', value: 'v1' }],
      });
      expect(plan.selectors).toEqual([]);
      expect(plan.clientFilters).toEqual([
        { field: 'componentVersion', operator: 'equals', value: 'v1' },
      ]);
    });

    it('should treat an empty equals value as a no-op', () => {
      const plan = toPipelineRunK8sQueryPlan({
        style: 'konflux',
        filters: [{ field: 'component', operator: 'equals', value: '' }],
      });
      expect(plan.selectors).toEqual([]);
      expect(plan.clientFilters).toEqual([]);
    });

    it('should use In expressions for multi-value in-filters', () => {
      const plan = toPipelineRunK8sQueryPlan({
        style: 'legacy',
        filters: [{ field: 'component', operator: 'in', values: ['api', 'web'] }],
      });
      expect(plan.selectors).toEqual([
        {
          matchExpressions: [
            { key: PipelineRunLabel.COMPONENT, operator: 'In', values: ['api', 'web'] },
          ],
        },
      ]);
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
          matchLabels: {
            [PipelineRunLabel.COMPONENT]: 'api',
            [PipelineRunLabel.COMPONENT_VERSION]: 'v1',
          },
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
        { matchLabels: { 'build.konflux-ci.dev/component': 'api' } },
        {
          matchLabels: { [PipelineRunLabel.COMPONENT]: 'api' },
          matchExpressions: [{ key: 'build.konflux-ci.dev/component', operator: 'DoesNotExist' }],
        },
      ]);
      expect(plan.clientFilters).toEqual([
        { field: 'pipelineType', operator: 'in', values: ['build'] },
      ]);
    });

    it('should put equals-filters on per-style selectors for mixed queries', () => {
      const plan = toPipelineRunK8sQueryPlan({
        filters: [{ field: 'component', operator: 'equals', value: 'api' }],
      });
      expect(plan.selectors).toEqual([
        { matchLabels: { 'build.konflux-ci.dev/component': 'api' } },
        {
          matchLabels: { [PipelineRunLabel.COMPONENT]: 'api' },
          matchExpressions: [{ key: 'build.konflux-ci.dev/component', operator: 'DoesNotExist' }],
        },
      ]);
      expect(plan.clientFilters).toEqual([]);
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

    it('should emit EQ for equals-filters', () => {
      const plan = toPipelineRunTektonResultsFilter({
        style: 'konflux',
        filters: [{ field: 'pipelineType', operator: 'equals', value: 'build' }],
      });
      expect(plan.cel).toBe('data.metadata.labels["pipelines.konflux-ci.dev/type"] == "build"');
      expect(plan.cel).not.toContain('IN');
    });

    it('should emit OR-ed EQ for equals-filters on mixed queries', () => {
      const plan = toPipelineRunTektonResultsFilter({
        filters: [{ field: 'component', operator: 'equals', value: 'api' }],
      });
      expect(plan.cel).toBe(
        `(data.metadata.labels["build.konflux-ci.dev/component"] == "api" || ` +
          `(!data.metadata.labels.contains("build.konflux-ci.dev/component") && ` +
          `data.metadata.labels["${PipelineRunLabel.COMPONENT}"] == "api"))`,
      );
      expect(plan.clientFilters).toEqual([]);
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

    it('should escape line breaks in CEL values', () => {
      const plan = toPipelineRunTektonResultsFilter({
        filters: [{ field: 'component', operator: 'in', values: ['a\nb\rc'] }],
      });
      expect(plan.cel).toContain('== "a\\nb\\rc"');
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

    it('should apply equals-filters exactly', () => {
      const runs = [
        createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'api' } }),
        createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'web' } }),
      ];
      const filtered = applyPipelineRunClientFilters(runs, [
        { field: 'component', operator: 'equals', value: 'api' },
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

    it('should treat an empty equals value as a no-op', () => {
      const runs = [createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'api' } }), createRun({})];
      expect(
        applyPipelineRunClientFilters(runs, [
          { field: 'component', operator: 'equals', value: '' },
        ]),
      ).toEqual(runs);
    });
  });

  describe('pipelineRunMatchesMetadataFilters', () => {
    it('should apply equals-filters exactly', () => {
      const run = createRun({ labels: { 'build.konflux-ci.dev/component': 'api' } });
      expect(
        pipelineRunMatchesMetadataFilters(run, [
          { field: 'component', operator: 'equals', value: 'api' },
        ]),
      ).toBe(true);
      expect(
        pipelineRunMatchesMetadataFilters(run, [
          { field: 'component', operator: 'equals', value: 'web' },
        ]),
      ).toBe(false);
    });

    it('should treat an empty equals value as a no-op', () => {
      const run = createRun({ labels: { 'build.konflux-ci.dev/component': 'api' } });
      expect(
        pipelineRunMatchesMetadataFilters(run, [
          { field: 'component', operator: 'equals', value: '' },
        ]),
      ).toBe(true);
    });
  });

  describe('buildPipelineRunListQueryPlan', () => {
    it('should build a selector, CEL filter, and client filters from a query', () => {
      const plan = buildPipelineRunListQueryPlan({
        style: 'legacy',
        filters: [{ field: 'component', operator: 'in', values: ['api'] }],
      });
      expect(plan.selector).toEqual({
        matchLabels: { [PipelineRunLabel.COMPONENT]: 'api' },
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
        matchLabels: { [PipelineRunLabel.COMPONENT]: 'api' },
        matchExpressions: [{ key: PipelineRunLabel.APPLICATION, operator: 'In', values: ['app'] }],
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

  describe('inferPipelineRunMetadataStyle', () => {
    it('should infer konflux when the field itself carries a konflux binding', () => {
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ labels: { 'build.konflux-ci.dev/component': 'api' } }),
          'component',
        ),
      ).toBe('konflux');
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ labels: { 'pipelines.konflux-ci.dev/type': 'build' } }),
          'pipelineType',
        ),
      ).toBe('konflux');
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ annotations: { 'build.konflux-ci.dev/version': 'v1' } }),
          'componentVersion',
        ),
      ).toBe('konflux');
    });

    it('should infer legacy for a field whose konflux binding is absent (split-key runs)', () => {
      // a transition run can carry a new key for one field and a legacy key
      // for another (ADR 0001 §5) — the style must follow the queried field
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ labels: { 'pipelines.konflux-ci.dev/type': 'build' } }),
          'component',
        ),
      ).toBe('legacy');
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ labels: { 'build.konflux-ci.dev/component': 'api' } }),
          'pipelineType',
        ),
      ).toBe('legacy');
    });

    it('should infer konflux for dual-labelled runs', () => {
      expect(
        inferPipelineRunMetadataStyle(
          createRun({
            labels: {
              [PipelineRunLabel.COMPONENT]: 'api',
              'build.konflux-ci.dev/component': 'api',
            },
          }),
          'component',
        ),
      ).toBe('konflux');
    });

    it('should infer legacy for legacy-only and undefined runs', () => {
      expect(
        inferPipelineRunMetadataStyle(
          createRun({ labels: { [PipelineRunLabel.COMPONENT]: 'api' } }),
          'component',
        ),
      ).toBe('legacy');
      expect(inferPipelineRunMetadataStyle(undefined, 'component')).toBe('legacy');
      expect(inferPipelineRunMetadataStyle(createRun({}), 'component')).toBe('legacy');
    });
  });
});
