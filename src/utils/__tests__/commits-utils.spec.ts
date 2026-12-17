import { mockSnapshot } from '../../__data__/mock-snapshots';
import {
  pipelineWithoutCommits,
  pipelineWithCommits,
  mockCommits,
} from '../../components/Commits/__data__/pipeline-with-commits';
import { Commit, PipelineRunKind } from '../../types';
import {
  createCommitObjectFromPLR,
  createRepoBranchURL,
  createRepoPullRequestURL,
  getCommitDisplayName,
  getCommitsFromPLRs,
  getCommitShortName,
  showPLRMessage,
  showPLRType,
  createCommitObjectFromSnapshot,
} from '../commits-utils';

describe('commit-utils', () => {
  describe('getCommitsFromPLRs', () => {
    it('Should return 8 commits with correct details', () => {
      const result = getCommitsFromPLRs(pipelineWithCommits);
      expect(result.length).toBe(8);
      expect(result[0].sha).toBe('commit777');
      expect(result[0].branch).toBeFalsy();
      expect(result[0].components[0]).toBe('manual-build-component');
      expect(result[0].user).toBe(undefined);
      expect(result[0].pipelineRuns).toHaveLength(1);
      expect(result[1].sha).toBe('commit123');
      expect(result[1].branch).toBe('branch_1');
      expect(result[1].components[0]).toBe('sample-component');
      expect(result[1].user).toBe('abhi');
      expect(result[1].pipelineRuns).toHaveLength(5);
      expect(result[result.length - 1].sha).toBe('commitabc');
      expect(result[result.length - 1].branch).toBe('branch_x');
      expect(result[result.length - 1].components.length).toBe(2);
      expect(result[result.length - 1].user).toBe('abhi');
      expect(result[result.length - 1].pipelineRuns).toHaveLength(2);
      expect(result[1].isPullRequest).toBe(true);
      expect(result[1].pullRequestNumber).toBe('11');
    });

    it('Should return 2 commits with correct details', () => {
      const result = getCommitsFromPLRs(pipelineWithCommits.slice(0, 4));
      expect(result.length).toBe(2);
      expect(result[0].sha).toBe('commit123');
      expect(result[0].branch).toBe('branch_1');
      expect(result[0].components[0]).toBe('sample-component');
      expect(result[0].user).toBe('abhi');
      expect(result[0].pipelineRuns).toHaveLength(1);
      expect(result[result.length - 1].sha).toBe('commit14rt');
      expect(result[result.length - 1].branch).toBe('branch_b');
      expect(result[result.length - 1].components[0]).toBe('go-3');
      expect(result[result.length - 1].user).toBe('abhi');
      expect(result[result.length - 1].pipelineRuns).toHaveLength(3);
      expect(result[result.length - 1].creationTime).toBe('2022-06-20T12:47:24Z');
    });

    it('Should return 0 commits', () => {
      const result = getCommitsFromPLRs(pipelineWithoutCommits);
      expect(result.length).toBe(0);
    });
  });

  describe('createCommitObjectFromPLR: create commit from plr', () => {
    it('should recognize a native GitLab merge request as a pull request', () => {
      const source = pipelineWithCommits[1];
      const commit = createCommitObjectFromPLR({
        ...source,
        metadata: {
          ...source.metadata,
          labels: {
            ...source.metadata.labels,
            'pipelinesascode.tekton.dev/event-type': 'Merge_Request',
          },
        },
      });
      expect(commit.isPullRequest).toBe(true);
    });

    it('Should return correct commit', () => {
      const result = createCommitObjectFromPLR(pipelineWithCommits[0]);
      expect(result).not.toBe(null);
      expect(result.sha).toBe('commit123');
      expect(result.branch).toBe('branch_1');
      expect(result.components[0]).toBe('sample-component');
      expect(result.user).toBe('abhi');
    });

    it('should put the konflux component name in commit.components', () => {
      const source = pipelineWithCommits[0];
      const { ...labels } = source.metadata?.labels ?? {};
      delete labels['appstudio.openshift.io/component'];
      const konfluxRun = {
        ...source,
        metadata: {
          ...source.metadata,
          labels: { ...labels, 'build.konflux-ci.dev/component': 'konflux-component' },
        },
      };
      const result = createCommitObjectFromPLR(konfluxRun, 'konflux');
      expect(result.components).toEqual(['konflux-component']);
    });

    it('Should return no commit', () => {
      const result = createCommitObjectFromPLR(pipelineWithoutCommits[0]);
      expect(result).toBe(null);
    });

    it('Should return isPullRequest true for pac based pipelinerun', () => {
      const result = createCommitObjectFromPLR(pipelineWithCommits[1]);
      expect(result.isPullRequest).toBe(true);
    });

    it('Should return pullRequestNumber true for pac based pipelinerun', () => {
      const result = createCommitObjectFromPLR(pipelineWithCommits[1]);
      expect(result.pullRequestNumber).toBe('11');
    });

    it('Should return isPullRequest false if the labels are missing', () => {
      const result = createCommitObjectFromPLR(pipelineWithCommits[3]);
      expect(result.isPullRequest).toBe(false);
      expect(result.pullRequestNumber).toBe('');
    });

    it('Should not return undefined value in the pullRequestNumber', () => {
      const missingPRnumberLabel = {
        ...pipelineWithCommits[1],
        metadata: {
          ...pipelineWithCommits[1].metadata,
          labels: {
            ...pipelineWithCommits[1].metadata.labels,
            'pipelinesascode.tekton.dev/pull-request': undefined,
          },
        },
      };
      const result = createCommitObjectFromPLR(missingPRnumberLabel);
      expect(result.isPullRequest).toBe(true);
      expect(result.pullRequestNumber).toBe('');
    });

    it('should fallback to pac.test pull-request label when pipelinesascode label is missing', () => {
      const plrWithTestLabel = {
        ...pipelineWithCommits[1],
        metadata: {
          ...pipelineWithCommits[1].metadata,
          labels: {
            ...pipelineWithCommits[1].metadata.labels,
            'pipelinesascode.tekton.dev/pull-request': undefined,
            'pac.test.appstudio.openshift.io/pull-request': '99',
          },
        },
      };
      const result = createCommitObjectFromPLR(plrWithTestLabel);
      expect(result.pullRequestNumber).toBe('99');
    });
  });

  describe('createCommitObjectFromSnapshot', () => {
    it('should recognize a native GitLab merge request as a pull request', () => {
      const source = mockSnapshot;
      const commit = createCommitObjectFromSnapshot({
        ...source,
        metadata: {
          ...source.metadata,
          labels: {
            ...source.metadata.labels,
            'pac.test.appstudio.openshift.io/event-type': 'Merge_Request',
          },
        },
      });
      expect(commit.isPullRequest).toBe(true);
    });

    it('Should return correct commit', () => {
      const result = createCommitObjectFromSnapshot(mockSnapshot);
      expect(result).not.toBe(null);
      expect(result.sha).toBe('abc123def4567890');
      expect(result.branch).toBe('main');
      expect(result.components[0]).toBe('frontend-component');
      expect(result.user).toBe('test-user');
      expect(result.repoURL).toBe('https://github.com/test-org/frontend-repo');
      expect(result.shaURL).toBe(
        'https://github.com/test-org/frontend-repo/commit/abc123def4567890',
      );
      expect(result.shaTitle).toBe('Add new feature');
      expect(result.gitProvider).toBe('github');
      expect(result.application).toBe('test-app');
    });

    it('Should return null if no sha is present', () => {
      const snapshotNoSha = {
        ...mockSnapshot,
        metadata: {
          ...mockSnapshot.metadata,
          labels: {
            ...mockSnapshot.metadata.labels,
            'pac.test.appstudio.openshift.io/sha': undefined,
          },
          annotations: {
            ...mockSnapshot.metadata.annotations,
            'pac.test.appstudio.openshift.io/sha': undefined,
          },
        },
      };
      const result = createCommitObjectFromSnapshot(snapshotNoSha);
      expect(result).toBe(null);
    });

    it('Should return isPullRequest true for pull_request event type', () => {
      const result = createCommitObjectFromSnapshot(mockSnapshot);
      expect(result.isPullRequest).toBe(true);
    });

    it('Should return pullRequestNumber for pull_request snapshot', () => {
      const result = createCommitObjectFromSnapshot(mockSnapshot);
      expect(result.pullRequestNumber).toBe('42');
    });

    it('Should return isPullRequest false if the event type label is missing', () => {
      const snapshotNoEventType = {
        ...mockSnapshot,
        metadata: { ...mockSnapshot.metadata, labels: { ...mockSnapshot.metadata.labels } },
      };
      delete snapshotNoEventType.metadata.labels['pac.test.appstudio.openshift.io/event-type'];
      const result = createCommitObjectFromSnapshot(snapshotNoEventType);
      expect(result.isPullRequest).toBe(false);
      expect(result.pullRequestNumber).toBe('42');
    });

    it('Should not return undefined value in the pullRequestNumber', () => {
      const snapshotMissingPR = {
        ...mockSnapshot,
        metadata: {
          ...mockSnapshot.metadata,
          labels: {
            ...mockSnapshot.metadata.labels,
            'pac.test.appstudio.openshift.io/pull-request': undefined,
          },
        },
      };
      const result = createCommitObjectFromSnapshot(snapshotMissingPR);
      expect(result.isPullRequest).toBe(true);
      expect(result.pullRequestNumber).toBe('');
    });

    it('should return undefined shaURL when repoURL is missing', () => {
      const snapshotNoRepoURL = {
        ...mockSnapshot,
        metadata: {
          ...mockSnapshot.metadata,
          annotations: {
            ...mockSnapshot.metadata.annotations,
            'pac.test.appstudio.openshift.io/sha-url': undefined,
            'pac.test.appstudio.openshift.io/repo-url': undefined,
          },
        },
      };
      const result = createCommitObjectFromSnapshot(snapshotNoRepoURL);
      expect(result.shaURL).toBeUndefined();
    });
  });

  describe('commit short name', () => {
    it('Should return correct displayName', () => {
      const displayName = getCommitDisplayName(mockCommits[0]);
      expect(displayName).toBe('comm012');
    });

    it('Should return correct short name', () => {
      const shortName = getCommitShortName(mockCommits[0].sha);
      expect(shortName).toBe('comm012');
    });
  });

  describe('showPLRType and Message', () => {
    it('Should return correct type for build', () => {
      const type = showPLRType(pipelineWithCommits[0]);
      expect(type).toBe('Build');
    });

    it('Should return correct type for release', () => {
      const type = showPLRType(pipelineWithCommits[1]);
      expect(type).toBe('Release');
    });

    it('Should return correct type for test', () => {
      const type = showPLRType(pipelineWithCommits[3]);
      expect(type).toBe('Integration test');
    });

    it('Should return correct message for build', () => {
      const message = showPLRMessage(pipelineWithCommits[0]);
      expect(message).toBe('Build deploying');
    });

    it('Should return correct message for release', () => {
      const message = showPLRMessage(pipelineWithCommits[1]);
      expect(message).toBe('Releasing');
    });

    it('Should return correct message for test', () => {
      const message = showPLRMessage(pipelineWithCommits[3]);
      expect(message).toBe('Testing');
    });
  });

  describe('create github branch/pull request link', () => {
    it('should return valid git url or null based on commit object', () => {
      expect(
        createRepoPullRequestURL({
          repoURL: 'https://github.com/a/b',
          pullRequestNumber: '23',
          gitProvider: 'github',
        } as Commit),
      ).toEqual('https://github.com/a/b/pull/23');
      expect(
        createRepoPullRequestURL({
          repoURL: 'https://github.com/a/b',
          pullRequestNumber: '23',
        } as Commit),
      ).toEqual('https://github.com/a/b/pull/23');
      expect(
        createRepoPullRequestURL({
          gitProvider: 'github',
          pullRequestNumber: '23',
          repoName: 'b',
          repoOrg: 'a',
        } as Commit),
      ).toEqual('https://github.com/a/b/pull/23');

      expect(
        createRepoPullRequestURL({
          gitProvider: 'github',
          repoName: 'b',
          repoOrg: 'a',
        } as Commit),
      ).toEqual(null);
    });

    it('should return GitLab merge request URL for gitlab provider', () => {
      expect(
        createRepoPullRequestURL({
          repoURL: 'https://gitlab.com/a/b',
          pullRequestNumber: '23',
          gitProvider: 'gitlab',
        } as Commit),
      ).toEqual('https://gitlab.com/a/b/-/merge_requests/23');
    });

    it('should return Bitbucket pull request URL for bitbucket provider', () => {
      expect(
        createRepoPullRequestURL({
          repoURL: 'https://bitbucket.org/a/b',
          pullRequestNumber: '10',
          gitProvider: 'bitbucket',
        } as Commit),
      ).toEqual('https://bitbucket.org/a/b/pull-requests/10');
    });

    it('should return valid git url or null based on commit object', () => {
      expect(
        createRepoBranchURL({
          repoURL: 'https://github.com/a/b',
          branch: 'main',
          gitProvider: 'github',
        } as Commit),
      ).toEqual('https://github.com/a/b/tree/main');
      expect(
        createRepoBranchURL({
          repoURL: 'https://github.com/a/b',
          branch: 'main',
        } as Commit),
      ).toEqual(null);
      expect(
        createRepoBranchURL({
          gitProvider: 'github',
          branch: 'main',
          repoName: 'b',
          repoOrg: 'a',
        } as Commit),
      ).toEqual('https://github.com/a/b/tree/main');

      expect(
        createRepoBranchURL({
          gitProvider: 'github',
          repoName: 'b',
          repoOrg: 'a',
        } as Commit),
      ).toEqual(null);
    });
  });

  describe('createCommitObjectFromPLR: renamed build annotations (KFLUXUI-1997)', () => {
    const konfluxAnnotations = {
      'build.konflux-ci.dev/commit_sha': 'commit999',
      'build.konflux-ci.dev/target_branch': 'branch_k',
      'build.konflux-ci.dev/repo': 'https://github.com/org/repo?rev=abc',
    };
    const konfluxOnlyRun = {
      apiVersion: 'tekton.dev/v1',
      kind: 'PipelineRun',
      metadata: {
        name: 'konflux-run',
        creationTimestamp: '2022-06-20T12:47:24Z',
        annotations: konfluxAnnotations,
      },
    } as unknown as PipelineRunKind;

    it('should resolve sha, branch and repoURL from konflux-only annotations', () => {
      const commit = createCommitObjectFromPLR(konfluxOnlyRun);
      expect(commit).not.toBeNull();
      expect(commit.sha).toBe('commit999');
      expect(commit.branch).toBe('branch_k');
      expect(commit.repoURL).toBe('https://github.com/org/repo');
    });

    it('should prefer the konflux commit_sha over the legacy one', () => {
      const dualKeyedRun = {
        ...konfluxOnlyRun,
        metadata: {
          ...konfluxOnlyRun.metadata,
          annotations: {
            ...konfluxAnnotations,
            'build.appstudio.redhat.com/commit_sha': 'legacy_sha',
          },
        },
      } as unknown as PipelineRunKind;
      const commit = createCommitObjectFromPLR(dualKeyedRun);
      expect(commit.sha).toBe('commit999');
    });
  });
});
