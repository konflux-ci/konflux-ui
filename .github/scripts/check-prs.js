/**
 * PR Report Script
 *
 * Analyzes open pull requests in konflux-ui and posts a Slack summary.
 *
 * CATEGORIES:
 * 1. Open > 1 week — non-draft PRs open 7–13 days (count + GitHub filter link)
 * 2. Needs Review (> 2 weeks) — non-draft PRs open 14–59 days (count + non-approved filter link)
 * 3. Stale (> 2 months) — non-draft PRs open 60+ days (count + GitHub filter link)
 * 4. Requested Reviews — outstanding requested_reviewers, grouped by person
 *    (GitHub drops someone from that list once they submit any review)
 * 5. Drafts — open draft PRs (count + owners filter link)
 *
 * BOT HANDLING:
 * - red-hat-konflux[bot] PRs are excluded entirely
 * - fullsend-ai-coder[bot] is treated like a regular author
 * - Noise bots are ignored when collecting requested reviewers
 *
 * ENV:
 * - GITHUB_TOKEN (required)
 * - PR_REPORT_SLACK_WEBHOOK_URL (required unless TEST_MODE=true)
 * - TEST_MODE=true — log the message instead of posting to Slack
 */

import { Octokit } from '@octokit/rest';
import dayjs from 'dayjs';

const REPO_OWNER = 'konflux-ci';
const REPO_NAME = 'konflux-ui';

const ONE_WEEK_DAYS = 7;
const TWO_WEEKS_DAYS = 14;
const TWO_MONTHS_DAYS = 60;

const FULLSEND_BOT_LOGIN = 'fullsend-ai-coder[bot]';
const KONFLUX_BOT_LOGIN = 'red-hat-konflux[bot]';

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const PR_REPORT_SLACK_WEBHOOK_URL = process.env.PR_REPORT_SLACK_WEBHOOK_URL;
const TEST_MODE = process.env.TEST_MODE === 'true';

if (!GITHUB_TOKEN) throw new Error('GITHUB_TOKEN is not set');
if (!TEST_MODE && !PR_REPORT_SLACK_WEBHOOK_URL) {
  throw new Error('Set the PR_REPORT_SLACK_WEBHOOK_URL or TEST_MODE=true.');
}

const octokit = new Octokit({ auth: GITHUB_TOKEN });

const prLabel = (count) => (count === 1 ? 'PR' : 'PRs');

const prSlackLink = (number) =>
  `<https://github.com/${REPO_OWNER}/${REPO_NAME}/pull/${number}|#${number}>`;

/** Leading indent for per-person lines (NBSP — Slack strips regular spaces). */
const LINE_INDENT = '\u00A0\u00A0\u00A0\u00A0';

/**
 * Groups items by `author`, sorts PRs by number, people by count desc then name.
 *
 * @param {Array<{number: number, author: string}>} prs
 */
const groupPRsByPerson = (prs) => {
  const byPerson = new Map();
  for (const pr of prs) {
    const list = byPerson.get(pr.author);
    if (list) list.push(pr);
    else byPerson.set(pr.author, [pr]);
  }

  return [...byPerson.entries()]
    .map(([author, personPRs]) => ({
      author,
      prs: [...personPRs].sort((a, b) => a.number - b.number),
    }))
    .sort(
      (a, b) =>
        b.prs.length - a.prs.length || a.author.toLowerCase().localeCompare(b.author.toLowerCase()),
    );
};

/**
 * @param {string} emoji
 * @param {string} name
 * @param {Array<{number: number, author: string}>} prs
 */
const formatPerPersonSection = (emoji, name, prs) => {
  let section = `${emoji} *${name}:*\n`;
  for (const { author, prs: personPRs } of groupPRsByPerson(prs)) {
    const links = personPRs.map((p) => prSlackLink(p.number)).join(', ');
    const countSuffix = personPRs.length > 1 ? ` (${personPRs.length})` : '';
    section += `${LINE_INDENT}• *${author}*${countSuffix}: ${links}\n`;
  }
  return `${section}\n`;
};

/**
 * @param {string} emoji
 * @param {string} name
 * @param {Array<{number: number, author: string}>} prs
 * @param {string} filterLink
 */
const formatFilterLinkSection = (emoji, name, prs, filterLink) => {
  const uniqueOwners = [...new Set(prs.map((p) => p.author))].sort((a, b) =>
    a.toLowerCase().localeCompare(b.toLowerCase()),
  );
  return `${emoji} *${name}:* <${filterLink}|${prs.length} ${prLabel(prs.length)} (${uniqueOwners.join(', ')})>\n`;
};

const getPRs = (params = {}) =>
  octokit.paginate(octokit.pulls.list, {
    owner: REPO_OWNER,
    repo: REPO_NAME,
    state: 'open',
    per_page: 100,
    ...params,
  });

/** @param {object | null | undefined} user */
const isNoiseBot = (user) => {
  if (!user?.login) return false;
  const login = user.login.toLowerCase();
  return (
    [
      'codecov',
      'coderabbitai',
      'dependabot',
      'github-actions',
      'fullsend-ai-review',
      'red-hat-konflux',
    ].includes(login) ||
    (user.type === 'Bot' && login !== FULLSEND_BOT_LOGIN)
  );
};

/** @param {object} pr */
const isKonfluxBotPR = (pr) => pr.user?.login?.toLowerCase() === KONFLUX_BOT_LOGIN;

const runPrReport = async () => {
  try {
    const prs = await getPRs();
    const now = dayjs();

    const draftPRs = [];
    const openOneToTwoWeeks = [];
    const needsReview = [];
    const requestedReviews = [];
    const stalePRs = [];

    for (const pr of prs) {
      if (isKonfluxBotPR(pr)) continue;

      const daysOpen = now.diff(dayjs(pr.created_at), 'day');
      const prInfo = { number: pr.number, author: pr.user.login };

      if (pr.draft) {
        draftPRs.push(prInfo);
        continue;
      }

      for (const reviewer of pr.requested_reviewers || []) {
        if (!isNoiseBot(reviewer)) {
          requestedReviews.push({ number: pr.number, author: reviewer.login });
        }
      }

      if (daysOpen >= ONE_WEEK_DAYS && daysOpen < TWO_WEEKS_DAYS) {
        openOneToTwoWeeks.push(prInfo);
      } else if (daysOpen >= TWO_WEEKS_DAYS && daysOpen < TWO_MONTHS_DAYS) {
        needsReview.push(prInfo);
      } else if (daysOpen >= TWO_MONTHS_DAYS) {
        stalePRs.push(prInfo);
      }
    }

    const today = now.format('MMM D, YYYY');
    const openPRsUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/pulls?q=is:open`;
    const selfPRsUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/issues?q=is:open+is:pr+author:@me`;
    const oneWeekAgo = now.subtract(ONE_WEEK_DAYS, 'day').format('YYYY-MM-DD');
    const twoWeeksAgo = now.subtract(TWO_WEEKS_DAYS, 'day').format('YYYY-MM-DD');
    const needsReviewCreatedStart = now.subtract(TWO_MONTHS_DAYS - 1, 'day').format('YYYY-MM-DD');
    const twoMonthsAgo = now.subtract(TWO_MONTHS_DAYS, 'day').format('YYYY-MM-DD');
    const openOneWeekCreatedStart = now.subtract(TWO_WEEKS_DAYS - 1, 'day').format('YYYY-MM-DD');

    const reportableOpenCount = prs.filter((pr) => !isKonfluxBotPR(pr)).length;

    let message = `:bar_chart: *Konflux-UI PR Report — ${today}*\n\n*Open ${prLabel(reportableOpenCount)}:* ${reportableOpenCount} (<${openPRsUrl}|View all>, <${selfPRsUrl}|View my PRs>)\n\n`;

    message += `:github-1: *Needs Review:*\n`;

    if (openOneToTwoWeeks.length) {
      const openOneWeekUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/pulls?q=is:open+draft:false+created:${openOneWeekCreatedStart}..${oneWeekAgo}`;
      message += `${LINE_INDENT}• *Open > 1 week:* ${openOneToTwoWeeks.length} ${prLabel(openOneToTwoWeeks.length)} (<${openOneWeekUrl}|see all>) :warning:\n`;
    }

    if (needsReview.length) {
      const needsReviewFilterUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/pulls?q=is:open+draft:false+-review:approved+created:${needsReviewCreatedStart}..${twoWeeksAgo}`;
      message += `${LINE_INDENT}• *Open > 2 weeks:* ${needsReview.length} ${prLabel(needsReview.length)} (<${needsReviewFilterUrl}|see all>) :alert-siren:\n`;
    }

    if (stalePRs.length) {
      const staleUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/pulls?q=is:open+draft:false+created:%3C${twoMonthsAgo}`;
      message += `:alarm_clock: *Stale PRs (> 2 months old):* ${stalePRs.length} ${prLabel(stalePRs.length)} (<${staleUrl}|see all>)\n`;
    }

    if (requestedReviews.length) {
      message += formatPerPersonSection(':handshake:', 'Requested Reviews', requestedReviews);
    }

    if (draftPRs.length) {
      message += formatFilterLinkSection(
        ':pencil2:',
        'Drafts',
        draftPRs,
        `https://github.com/${REPO_OWNER}/${REPO_NAME}/pulls?q=is:open+is:draft`,
      );
    }

    if (!reportableOpenCount) {
      message += `✨ All PRs are in good shape!\n`;
    }

    if (TEST_MODE) {
      console.log('--- TEST_MODE: Slack message (not sent) ---');
      console.log(message);
      console.log('--- End of test output ---');
      return;
    }

    const response = await fetch(PR_REPORT_SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: message,
        unfurl_links: false,
        unfurl_media: false,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Slack webhook responded with ${response.status}: ${text}`);
    }
    console.log('✅ PR report sent to Slack successfully!');
  } catch (err) {
    console.error('❌ Error checking PRs:', err);
    process.exit(1);
  }
};

runPrReport().catch((err) => {
  console.error('❌ Error checking PRs:', err);
  process.exit(1);
});
