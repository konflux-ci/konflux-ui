/**
 * Request reviewers from .github/review-domains.json.
 *
 * Env: GITHUB_TOKEN, GITHUB_REPOSITORY (owner/repo), PR_NUMBER
 */
import { readFileSync } from 'node:fs';

const token = process.env.GITHUB_TOKEN;
const repository = process.env.GITHUB_REPOSITORY;
const prNumber = process.env.PR_NUMBER;

if (!token || !repository || !prNumber) {
  console.error('GITHUB_TOKEN, GITHUB_REPOSITORY, and PR_NUMBER are required.');
  process.exit(1);
}

const [owner, repo] = repository.split('/');
const config = JSON.parse(readFileSync('.github/review-domains.json', 'utf8'));
const fallbackTeam = config.fallbackTeam.split('/').pop();
const domains = config.domains.map((domain) => ({
  reviewers: domain.reviewers,
  patterns: domain.patterns.map((pattern) => new RegExp(pattern)),
}));

async function githubApi(path, options = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
  });
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`GitHub API ${path}: ${response.status} ${text}`);
  }
  return body;
}

async function listPullRequestFiles() {
  const filenames = [];
  let page = 1;
  while (true) {
    const batch = await githubApi(
      `/repos/${owner}/${repo}/pulls/${prNumber}/files?per_page=100&page=${page}`,
    );
    filenames.push(...batch.map((file) => file.filename));
    if (batch.length < 100) {
      break;
    }
    page += 1;
  }
  return filenames;
}

function reviewersForFiles(filenames) {
  const reviewers = new Set();
  let matched = false;

  for (const domain of domains) {
    const hit = filenames.some((filename) =>
      domain.patterns.some((pattern) => pattern.test(filename)),
    );
    if (!hit) {
      continue;
    }
    matched = true;
    for (const username of domain.reviewers) {
      reviewers.add(username);
    }
  }

  return { reviewers, matched };
}

async function main() {
  const filenames = await listPullRequestFiles();
  const { reviewers, matched } = reviewersForFiles(filenames);
  const pullRequest = await githubApi(`/repos/${owner}/${repo}/pulls/${prNumber}`);
  const author = pullRequest.user?.login?.toLowerCase();

  // requested_reviewers: usernames already requested on this PR(eg from last push). Each entry's login is the username.
  const requestedUsers = new Set(
    (pullRequest.requested_reviewers ?? []).map((user) => user.login.toLowerCase()),
  );

  // requested_teams: teams already requested on this PR(eg from last push). slug is the team name, without the org.
  const requestedTeams = new Set(
    (pullRequest.requested_teams ?? []).map((team) => team.slug.toLowerCase()),
  );
  
  // fallbackTeam is the slug from review-domains.json, for example konflux-ui-reviewers.
  const fallbackRequested = requestedTeams.has(fallbackTeam.toLowerCase());

  // Case 1: domain usernames except the PR author. Empty means the author is the only
  // domain reviewer, so no one else from the domain can be requested.
  const eligibleReviewers = [...reviewers].filter((login) => login.toLowerCase() !== author);
  // Case 2: case 1 minus usernames already in requested_reviewers. Empty means those
  // reviewers were requested on an earlier push, not that the domain has no reviewers.
  const reviewersToRequest = eligibleReviewers.filter(
    (login) => !requestedUsers.has(login.toLowerCase()),
  );

  console.log(`PR #${prNumber} files: ${filenames.length}`);

  // Request the fallback team only for no domain match, or for case 1. Case 2 must not
  // request the team again on top of reviewers who are already assigned.
  if (!matched || eligibleReviewers.length === 0) {
    console.log(
      fallbackRequested
        ? `Fallback team already requested: ${fallbackTeam}`
        : `Requesting fallback team: ${fallbackTeam}`,
    );
    if (fallbackRequested) {
      return;
    }
    // POST /requested_reviewers with team_reviewers asks GitHub to request that team.
    await githubApi(`/repos/${owner}/${repo}/pulls/${prNumber}/requested_reviewers`, {
      method: 'POST',
      body: JSON.stringify({ team_reviewers: [fallbackTeam] }),
    });
    return;
  }

  console.log(`Requesting reviewers: ${reviewersToRequest.join(', ') || 'none'}`);

  if (reviewersToRequest.length > 0) {
    // reviewers is the list of GitHub usernames to request. This is not the requested_reviewers field above.
    await githubApi(`/repos/${owner}/${repo}/pulls/${prNumber}/requested_reviewers`, {
      method: 'POST',
      body: JSON.stringify({ reviewers: reviewersToRequest }),
    });
  }

  if (fallbackRequested) {
    console.log(`Removing fallback team: ${fallbackTeam}`);
    // DELETE /requested_reviewers with team_reviewers removes that team from the PR.
    await githubApi(`/repos/${owner}/${repo}/pulls/${prNumber}/requested_reviewers`, {
      method: 'DELETE',
      body: JSON.stringify({ team_reviewers: [fallbackTeam] }),
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
