import { Commit } from '~/types';
import { IntegrationTestScenarioKind } from '~/types/coreBuildService';
import { isITSApplicableToCommit } from '../its-context-utils';

const createMockITS = (
  contextNames?: string[],
): IntegrationTestScenarioKind =>
  ({
    metadata: { name: 'test-its', namespace: 'test-ns' },
    spec: {
      application: 'test-app',
      contexts: contextNames?.map((name) => ({ name, description: '' })),
    },
  }) as IntegrationTestScenarioKind;

const createMockCommit = (isPullRequest: boolean): Commit =>
  ({
    metadata: { uid: 'abc123', name: 'abc123' },
    sha: 'abc123',
    shaURL: '',
    components: ['comp-1'],
    user: 'test-user',
    branch: 'main',
    pipelineRuns: [],
    application: 'test-app',
    isPullRequest,
  }) as Commit;

describe('isITSApplicableToCommit', () => {
  describe('with no contexts configured', () => {
    it('should be applicable to pull request commits', () => {
      const its = createMockITS(undefined);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(undefined);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });

    it('should be applicable when contexts is an empty array', () => {
      const its = createMockITS([]);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });

  describe('with application context', () => {
    it('should be applicable to pull request commits', () => {
      const its = createMockITS(['application']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(['application']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });

  describe('with disabled context only', () => {
    it('should not be applicable to any commit', () => {
      const its = createMockITS(['disabled']);
      expect(isITSApplicableToCommit(its, createMockCommit(true))).toBe(false);
      expect(isITSApplicableToCommit(its, createMockCommit(false))).toBe(false);
    });
  });

  describe('with pull_request context', () => {
    it('should be applicable to pull request commits', () => {
      const its = createMockITS(['pull_request']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });

    it('should not be applicable to push commits', () => {
      const its = createMockITS(['pull_request']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(false);
    });
  });

  describe('with push context', () => {
    it('should not be applicable to pull request commits', () => {
      const its = createMockITS(['push']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(false);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(['push']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });

  describe('with push and group contexts (no pull_request)', () => {
    it('should not be applicable to pull request commits', () => {
      const its = createMockITS(['push', 'group']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(false);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(['push', 'group']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });

  describe('with group context only', () => {
    it('should not be applicable to pull request commits', () => {
      const its = createMockITS(['group']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(false);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(['group']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });

  describe('with component context only', () => {
    it('should not be applicable to pull request commits', () => {
      const its = createMockITS(['component']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(false);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(['component']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });

  describe('with override context only', () => {
    it('should not be applicable to pull request commits', () => {
      const its = createMockITS(['override']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(false);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(['override']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });

  describe('with both pull_request and push contexts', () => {
    it('should be applicable to pull request commits', () => {
      const its = createMockITS(['pull_request', 'push']);
      const commit = createMockCommit(true);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });

    it('should be applicable to push commits', () => {
      const its = createMockITS(['pull_request', 'push']);
      const commit = createMockCommit(false);
      expect(isITSApplicableToCommit(its, commit)).toBe(true);
    });
  });
});
