#!/usr/bin/env node
/**
 * Reads bundle delta report JSON and prints a PR comment body (markdown)
 * when the comparison failed. A passing report prints nothing.
 * Usage: node scripts/bundle-size/format-size-limit-comment.mjs bundle-size-delta.json
 */

import { readFileSync } from 'node:fs';

import {
  DEFAULT_MAX_BYTES,
  formatBytes,
  formatMaxGrowth,
  formatSignedDelta,
} from './format-size.mjs';

const resultsPath = process.argv[2];
if (!resultsPath) {
  console.error(
    'Usage: node scripts/bundle-size/format-size-limit-comment.mjs <bundle-size-delta.json>',
  );
  process.exit(1);
}

const docsUrl = 'https://github.com/konflux-ci/konflux-ui/blob/main/docs/bundle-size-budgets.md';

const raw = readFileSync(resultsPath, 'utf8').trim();
/** @type {{
 *   maxBytes?: number;
 *   passed?: boolean;
 *   overall?: { baseSize: number; prSize: number; delta: number; passed?: boolean; reason?: string };
 *   chunks?: { name: string; baseSize: number | null; prSize: number | null; delta: number | null; sizeLimit?: number | null; reason?: string }[];
 *   absoluteFailures?: { name?: string; size?: number; sizeLimit?: number | null }[];
 * }} */
let report;
try {
  report = JSON.parse(raw);
} catch {
  console.error('Expected bundle-size-delta JSON object');
  process.exit(1);
}

if (report.passed === true) {
  process.exit(0);
}

const maxBytes = report.maxBytes ?? DEFAULT_MAX_BYTES;
const chunks = Array.isArray(report.chunks) ? report.chunks : [];
const overall = report.overall;
/** @type {{ name?: string; reason?: string }[]} */
const configFailures = Array.isArray(report.configFailures) ? report.configFailures : [];
const missingChunks = chunks.filter((chunk) => chunk.delta === null);
const reason = overall?.reason ?? '';
const incomplete =
  missingChunks.length > 0 ||
  configFailures.length > 0 ||
  /cannot compute total|missing on base|missing on PR|removed or renamed|duplicated/.test(reason);
/** @type {{ name?: string; size?: number; sizeLimit?: number | null }[]} */
const absoluteFailures = Array.isArray(report.absoluteFailures) ? report.absoluteFailures : [];
const growthExceeded = typeof overall?.delta === 'number' && overall.delta > maxBytes;
const ceilingExceeded = absoluteFailures.length > 0;
const budgetHeading = ceilingExceeded
  ? growthExceeded
    ? '### Bundle size budget exceeded'
    : '### Bundle size ceiling exceeded'
  : '### Bundle size growth limit exceeded';
const budgetIntro =
  ceilingExceeded && !growthExceeded
    ? `A chunk is over its gzip ceiling. Total gzip growth is within **${formatMaxGrowth(maxBytes)}**.`
    : ceilingExceeded
      ? `A chunk is over its gzip ceiling, and total gzip size grew by more than **${formatMaxGrowth(maxBytes)}** compared to the PR base branch.`
      : `Total gzip size across all measured chunks may grow by at most **${formatMaxGrowth(maxBytes)}** compared to the PR base branch.`;

const measuredBreakdown = chunks
  .filter((chunk) => chunk.delta !== null)
  .map((chunk) => {
    const deltaLabel = formatSignedDelta(chunk.delta);
    return `- **\`${chunk.name}\`**: ${deltaLabel} vs base (base **${formatBytes(chunk.baseSize)}**, PR **${formatBytes(chunk.prSize)}**)`;
  })
  .join('\n');

const missingBreakdown = missingChunks
  .map((chunk) => `- **\`${chunk.name}\`**: ${chunk.reason ?? 'missing from base or PR output'}`)
  .join('\n');

const sizeLimitLines = chunks
  .filter((chunk) => typeof chunk.sizeLimit === 'number')
  .map((chunk) => {
    const sizeLabel = chunk.prSize == null ? '—' : formatBytes(chunk.prSize);
    return `- **\`${chunk.name}\`**: limit **${formatBytes(chunk.sizeLimit)}** / this branch **${sizeLabel}**`;
  });

const sizeLimitSection =
  sizeLimitLines.length > 0 ? ['**Per-chunk ceilings:**', '', ...sizeLimitLines, ''] : [];

const configBreakdown = configFailures
  .map((failure) => `- **\`${failure.name ?? 'unknown'}\`**: ${failure.reason ?? 'invalid check'}`)
  .join('\n');

const absoluteBreakdown = absoluteFailures
  .map(
    (failure) =>
      `- **\`${failure.name ?? 'unknown'}\`**: ${formatBytes(failure.size)} > ${failure.sizeLimit == null ? '—' : formatBytes(failure.sizeLimit)}`,
  )
  .join('\n');

const overallSection =
  overall?.reason != null
    ? `- **Overall**: ${overall.reason}`
    : overall
      ? `- **Overall**: ${formatSignedDelta(overall.delta)} vs base (base **${formatBytes(overall.baseSize)}**, PR **${formatBytes(overall.prSize)}**); limit **${formatMaxGrowth(maxBytes)}** total across all chunks`
      : '_Overall totals missing from report — see JSON below._';

const details = [
  '<details><summary>bundle size delta report</summary>',
  '',
  '```json',
  JSON.stringify(report, null, 2),
  '```',
  '',
  '</details>',
  '',
  `See [docs/bundle-size-budgets.md](${docsUrl}) for how chunks are measured.`,
];

const body = incomplete
  ? [
      '<!-- size-limit-budget -->',
      '### Bundle size comparison incomplete',
      '',
      missingChunks.length > 0
        ? 'Totals cannot be computed because at least one expected chunk is missing from the base or PR measurement.'
        : 'The chunk list does not match, so this run is not a bundle growth result.',
      '',
      overallSection,
      '',
      '**Missing chunks:**',
      '',
      missingBreakdown.length > 0 ? missingBreakdown : '_No missing chunks._',
      ...(configBreakdown.length > 0 ? ['', '**Config:**', '', configBreakdown] : []),
      ...(absoluteBreakdown.length > 0 ? ['', '**Absolute ceiling:**', '', absoluteBreakdown] : []),
      '',
      ...sizeLimitSection,
      ...details,
    ].join('\n')
  : [
      '<!-- size-limit-budget -->',
      budgetHeading,
      '',
      budgetIntro,
      '',
      overallSection,
      '',
      '**Per-chunk breakdown:**',
      '',
      measuredBreakdown.length > 0 ? measuredBreakdown : '_No comparable chunks in report._',
      '',
      ...sizeLimitSection,
      'Shrink the change or request a one-off exception with maintainers.',
      '',
      ...details,
    ].join('\n');

process.stdout.write(body);
