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
  const requestedUsers = new Set(
    (pullRequest.requested_reviewers ?? []).map((user) => user.login.toLowerCase()),
  );
  const requestedTeams = new Set(
    (pullRequest.requested_teams ?? []).map((team) => team.slug.toLowerCase()),
  );
  const fallbackRequested = requestedTeams.has(fallbackTeam.toLowerCase());

  console.log(`PR #${prNumber} files: ${filenames.length}`);

  if (!matched) {
    console.log(
      fallbackRequested
        ? `Fallback team already requested: ${fallbackTeam}`
        : `Requesting fallback team: ${fallbackTeam}`,
    );
    if (fallbackRequested) {
      return;
    }
    await githubApi(`/repos/${owner}/${repo}/pulls/${prNumber}/requested_reviewers`, {
      method: 'POST',
      body: JSON.stringify({ team_reviewers: [fallbackTeam] }),
    });
    return;
  }

  const reviewersToRequest = [...reviewers].filter((login) => {
    const key = login.toLowerCase();
    return key !== author && !requestedUsers.has(key);
  });

  console.log(`Requesting reviewers: ${reviewersToRequest.join(', ') || 'none'}`);

  if (reviewersToRequest.length > 0) {
    await githubApi(`/repos/${owner}/${repo}/pulls/${prNumber}/requested_reviewers`, {
      method: 'POST',
      body: JSON.stringify({ reviewers: reviewersToRequest }),
    });
  }

  if (fallbackRequested) {
    console.log(`Removing fallback team: ${fallbackTeam}`);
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
