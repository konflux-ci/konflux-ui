import { PipelineRunLabel } from '~/consts/pipelinerun';
import { ComponentModelV2 } from '~/models';
import { ComponentKind, ComponentSpecs, ComponentStatus } from '~/types/component';
import { PipelineRunKind } from '~/types/pipeline-run';
import { createK8sUtilMock } from '~/unit-test-utils';
import {
  getVersionOnboardingState,
  hasMergedPushBuildForVersion,
  needsMergeCheck,
  requestConfigPr,
  summarizeVersionsOnboarding,
  VersionOnboardingState,
} from '../version-onboarding-utils';

const k8sPatchResourceMock = createK8sUtilMock('K8sQueryPatchResource');

const baseComponent = (
  overrides: {
    spec?: Partial<ComponentSpecs>;
    status?: ComponentStatus;
  } = {},
): ComponentKind =>
  ({
    metadata: { name: 'my-component', namespace: 'my-ns' },
    spec: {
      componentName: 'my-component',
      application: 'my-app',
      source: { versions: [{ name: 'main', revision: 'main' }] },
      ...overrides.spec,
    },
    status: overrides.status ?? {},
  }) as ComponentKind;

describe('getVersionOnboardingState', () => {
  it('returns StatusUnavailable when there is no resolvable version name (e.g. a ComponentGroup row with no matching version)', () => {
    const component = baseComponent();
    expect(getVersionOnboardingState(component, undefined, false)).toEqual({
      state: VersionOnboardingState.StatusUnavailable,
    });
  });

  it('returns PendingOnboarding when the version has no status entry and no PR was requested', () => {
    const component = baseComponent();
    expect(getVersionOnboardingState(component, 'main', false)).toEqual({
      state: VersionOnboardingState.PendingOnboarding,
    });
  });

  it('returns ConfigPrRequested when a PR was requested for this version by name', () => {
    const component = baseComponent({
      spec: {
        source: { versions: [{ name: 'main', revision: 'main' }] },
        actions: { 'create-pipeline-configuration-pr': { version: 'main' } },
      },
    });
    expect(getVersionOnboardingState(component, 'main', false)).toEqual({
      state: VersionOnboardingState.ConfigPrRequested,
    });
  });

  it('returns ConfigPrRequested when all-versions was requested', () => {
    const component = baseComponent({
      spec: {
        source: { versions: [{ name: 'main', revision: 'main' }] },
        actions: { 'create-pipeline-configuration-pr': { 'all-versions': true } },
      },
    });
    expect(getVersionOnboardingState(component, 'main', false).state).toBe(
      VersionOnboardingState.ConfigPrRequested,
    );
  });

  it('returns SetupFailed when onboarding-status is failed, carrying message and last PR url', () => {
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'failed',
            message: 'boom',
            'configuration-merge-url': 'https://github.com/org/repo/pull/1',
          },
        ],
      },
    });
    expect(getVersionOnboardingState(component, 'main', false)).toEqual({
      state: VersionOnboardingState.SetupFailed,
      prUrl: 'https://github.com/org/repo/pull/1',
      message: 'boom',
    });
  });

  it('returns ConfigurationNotVerified when succeeded with no PR url (no-PR path)', () => {
    const component = baseComponent({
      status: { versions: [{ name: 'main', 'onboarding-status': 'succeeded' }] },
    });
    expect(getVersionOnboardingState(component, 'main', false)).toEqual({
      state: VersionOnboardingState.ConfigurationNotVerified,
    });
  });

  it('returns AwaitingPrMerge when succeeded with a PR url but no merged push build yet', () => {
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    expect(getVersionOnboardingState(component, 'main', false)).toEqual({
      state: VersionOnboardingState.AwaitingPrMerge,
      prUrl: 'https://github.com/org/repo/pull/2',
    });
  });

  it('returns Onboarded when succeeded with a PR url and a merged push build was observed', () => {
    const component = baseComponent({
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
        ],
      },
    });
    expect(getVersionOnboardingState(component, 'main', true)).toEqual({
      state: VersionOnboardingState.Onboarded,
      prUrl: 'https://github.com/org/repo/pull/2',
    });
  });

  it('returns StatusUnavailable when the version has a status entry with an unrecognized onboarding-status', () => {
    const component = baseComponent({
      status: { versions: [{ name: 'main', 'onboarding-status': 'weird' }] },
    });
    expect(getVersionOnboardingState(component, 'main', false)).toEqual({
      state: VersionOnboardingState.StatusUnavailable,
    });
  });
});

describe('needsMergeCheck', () => {
  it('returns false when there is no version status', () => {
    expect(needsMergeCheck(undefined)).toBe(false);
  });

  it('returns true when succeeded with a PR url (the ambiguous case)', () => {
    expect(
      needsMergeCheck({
        name: 'main',
        'onboarding-status': 'succeeded',
        'configuration-merge-url': 'https://github.com/org/repo/pull/1',
      }),
    ).toBe(true);
  });

  it('returns false when succeeded but there is no PR url (no-PR path)', () => {
    expect(needsMergeCheck({ name: 'main', 'onboarding-status': 'succeeded' })).toBe(false);
  });

  it('returns false when there is a PR url but onboarding-status is not succeeded', () => {
    expect(
      needsMergeCheck({
        name: 'main',
        'onboarding-status': 'failed',
        'configuration-merge-url': 'https://github.com/org/repo/pull/1',
      }),
    ).toBe(false);
  });

  it('returns false when onboarding-status is missing entirely', () => {
    expect(
      needsMergeCheck({
        name: 'main',
        'configuration-merge-url': 'https://github.com/org/repo/pull/1',
      }),
    ).toBe(false);
  });
});

describe('requestConfigPr', () => {
  beforeEach(() => jest.clearAllMocks());

  it('patches create-pipeline-configuration-pr.versions with just this version when none was queued', () => {
    const component = baseComponent({ spec: { actions: {} } });
    void requestConfigPr(component, 'main');

    expect(k8sPatchResourceMock).toHaveBeenCalledWith({
      model: ComponentModelV2,
      queryOptions: { name: component.metadata?.name, ns: component.metadata?.namespace },
      patches: [
        {
          op: 'add',
          path: '/spec/actions/create-pipeline-configuration-pr',
          value: { versions: ['main'] },
        },
      ],
    });
  });

  it('adds an actions parent op first when the component has no spec.actions yet', () => {
    const component = baseComponent();
    void requestConfigPr(component, 'main');

    expect(k8sPatchResourceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        patches: [
          { op: 'add', path: '/spec/actions', value: {} },
          {
            op: 'add',
            path: '/spec/actions/create-pipeline-configuration-pr',
            value: { versions: ['main'] },
          },
        ],
      }),
    );
  });

  it('preserves a version already queued for a different version', () => {
    const component = baseComponent({
      spec: {
        source: { versions: [{ name: 'main', revision: 'main' }] },
        actions: { 'create-pipeline-configuration-pr': { versions: ['release-9.0'] } },
      },
    });
    void requestConfigPr(component, 'main');

    expect(k8sPatchResourceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        patches: [expect.objectContaining({ value: { versions: ['release-9.0', 'main'] } })],
      }),
    );
  });

  it('does not duplicate a version that is already queued', () => {
    const component = baseComponent({
      spec: {
        source: { versions: [{ name: 'main', revision: 'main' }] },
        actions: { 'create-pipeline-configuration-pr': { versions: ['main'] } },
      },
    });
    void requestConfigPr(component, 'main');

    expect(k8sPatchResourceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        patches: [expect.objectContaining({ value: { versions: ['main'] } })],
      }),
    );
  });

  it('folds in a legacy singular version field if present', () => {
    const component = baseComponent({
      spec: {
        source: { versions: [{ name: 'main', revision: 'main' }] },
        actions: { 'create-pipeline-configuration-pr': { version: 'release-9.0' } },
      },
    });
    void requestConfigPr(component, 'main');

    expect(k8sPatchResourceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        patches: [expect.objectContaining({ value: { versions: ['release-9.0', 'main'] } })],
      }),
    );
  });

  it('keeps an existing all-versions request instead of narrowing it to named versions', () => {
    const component = baseComponent({
      spec: {
        source: { versions: [{ name: 'main', revision: 'main' }] },
        actions: { 'create-pipeline-configuration-pr': { 'all-versions': true } },
      },
    });
    void requestConfigPr(component, 'main');

    expect(k8sPatchResourceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        patches: [expect.objectContaining({ value: { 'all-versions': true } })],
      }),
    );
  });
});

const mockPipelineRun = (overrides: Partial<PipelineRunKind> = {}): PipelineRunKind =>
  ({
    metadata: {
      name: 'a-build',
      creationTimestamp: '2026-01-02T00:00:00Z',
      labels: {},
      annotations: {
        [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human',
        'build.konflux-ci.dev/version': 'main',
      },
      ...overrides.metadata,
    },
  }) as PipelineRunKind;

describe('hasMergedPushBuildForVersion', () => {
  it('returns true for a non-bot push build matching the version by annotation', () => {
    expect(
      hasMergedPushBuildForVersion([mockPipelineRun()], 'main', undefined, 'konflux-staging'),
    ).toBe(true);
  });

  it('does not match a run carrying the version only as a label', () => {
    const plr = mockPipelineRun({
      metadata: {
        name: 'label-build',
        creationTimestamp: '2026-01-02T00:00:00Z',
        labels: { 'build.konflux-ci.dev/version': 'main' },
        annotations: { [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human' },
      },
    });
    expect(hasMergedPushBuildForVersion([plr], 'main', undefined, 'konflux-staging')).toBe(false);
  });

  it('matches the version via annotation when there is no label', () => {
    const plr = mockPipelineRun({
      metadata: {
        name: 'a-build',
        creationTimestamp: '2026-01-02T00:00:00Z',
        labels: {},
        annotations: {
          [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human',
          'build.konflux-ci.dev/version': 'main',
        },
      },
    });
    expect(hasMergedPushBuildForVersion([plr], 'main', undefined, 'konflux-staging')).toBe(true);
  });

  it('ignores a push build triggered by the PaC bot', () => {
    const plr = mockPipelineRun({
      metadata: {
        name: 'bot-build',
        creationTimestamp: '2026-01-02T00:00:00Z',
        labels: {},
        annotations: {
          [PipelineRunLabel.COMMIT_USER_LABEL]: 'konflux-staging[bot]',
          'build.konflux-ci.dev/version': 'main',
        },
      },
    });
    expect(hasMergedPushBuildForVersion([plr], 'main', undefined, 'konflux-staging')).toBe(false);
  });

  it('ignores a push build for a different version', () => {
    const plr = mockPipelineRun({
      metadata: {
        name: 'other-build',
        creationTimestamp: '2026-01-02T00:00:00Z',
        labels: {},
        annotations: {
          [PipelineRunLabel.COMMIT_USER_LABEL]: 'a-human',
          'build.konflux-ci.dev/version': 'other-branch',
        },
      },
    });
    expect(hasMergedPushBuildForVersion([plr], 'main', undefined, 'konflux-staging')).toBe(false);
  });

  it('ignores a push build that happened before onboarding time', () => {
    const plr = mockPipelineRun({ metadata: { creationTimestamp: '2020-01-01T00:00:00Z' } });
    expect(
      hasMergedPushBuildForVersion([plr], 'main', '2026-01-01T00:00:00Z', 'konflux-staging'),
    ).toBe(false);
  });
});

describe('summarizeVersionsOnboarding', () => {
  it('counts a component with no declared versions as 0/0', () => {
    const component = baseComponent({ spec: { source: { versions: [] } } });
    expect(summarizeVersionsOnboarding(component, () => false)).toEqual({
      total: 0,
      onboardedCount: 0,
      secondaryCounts: {},
    });
  });

  it('counts every version once by its display state', () => {
    const component = baseComponent({
      spec: {
        source: {
          versions: [
            { name: 'main', revision: 'main' },
            { name: 'release-9.0', revision: 'release-9.0' },
            { name: 'release-9.1', revision: 'release-9.1' },
          ],
        },
      },
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/1',
          },
          {
            name: 'release-9.0',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/2',
          },
          // release-9.1 has no status entry -> PendingOnboarding
        ],
      },
    });

    // only 'main' has merge evidence; release-9.0 stays AwaitingPrMerge
    const summary = summarizeVersionsOnboarding(component, (versionName) => versionName === 'main');

    expect(summary).toEqual({
      total: 3,
      onboardedCount: 1,
      secondaryCounts: {
        [VersionOnboardingState.AwaitingPrMerge]: 1,
        [VersionOnboardingState.PendingOnboarding]: 1,
      },
    });
  });

  it('reports every version onboarded when all merge evidence is present', () => {
    const component = baseComponent({
      spec: { source: { versions: [{ name: 'main', revision: 'main' }] } },
      status: {
        versions: [
          {
            name: 'main',
            'onboarding-status': 'succeeded',
            'configuration-merge-url': 'https://github.com/org/repo/pull/1',
          },
        ],
      },
    });

    expect(summarizeVersionsOnboarding(component, () => true)).toEqual({
      total: 1,
      onboardedCount: 1,
      secondaryCounts: {},
    });
  });
});
