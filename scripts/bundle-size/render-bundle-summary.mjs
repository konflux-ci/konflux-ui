#!/usr/bin/env node
/**
 * Prints the bundle comparison log from a JSON report.
 * On GitHub Actions, also appends the job step summary.
 *
 * Usage: node scripts/bundle-size/render-bundle-summary.mjs bundle-size-delta.json
 */

import { appendFileSync, readFileSync } from 'node:fs';

import {
  DEFAULT_MAX_BYTES,
  formatBytes,
  formatMaxGrowth,
  formatSignedDelta,
} from './format-size.mjs';

const resultsPath = process.argv[2];
if (!resultsPath) {
  console.error(
    'Usage: node scripts/bundle-size/render-bundle-summary.mjs <bundle-size-delta.json>',
  );
  process.exit(1);
}

/** @typedef {{ name: string; baseSize: number | null; prSize: number | null; delta: number | null; sizeLimit?: number | null; reason?: string }} ChunkResult */
/** @typedef {{ baseSize: number; prSize: number; delta: number; passed?: boolean; reason?: string }} OverallResult */
/** @typedef {{ name: string; reason: string }} ConfigFailure */
/** @typedef {{ name: string; size: number; sizeLimit: number | null }} AbsoluteFailure */
/** @typedef {{ maxBytes?: number; passed?: boolean; overall?: OverallResult; chunks?: ChunkResult[]; configFailures?: ConfigFailure[]; absoluteFailures?: AbsoluteFailure[] }} BundleReport */

/** GitHub Actions job logs drop empty lines; a zero-width space keeps the gap. */
function ciLogGapLine() {
  return process.env.GITHUB_ACTIONS ? '\u200b' : '';
}

/** @param {number} deltaBytes */
function formatDeltaParenthetical(deltaBytes) {
  return `(${formatSignedDelta(deltaBytes)})`;
}

/** @param {BundleReport} report */
function failureNotes(report) {
  const notes = [];
  const configFailures = Array.isArray(report.configFailures) ? report.configFailures : [];
  const absoluteFailures = Array.isArray(report.absoluteFailures) ? report.absoluteFailures : [];
  const overall = report.overall;
  const maxBytes = typeof report.maxBytes === 'number' ? report.maxBytes : DEFAULT_MAX_BYTES;

  if (configFailures.length > 0) {
    notes.push(configFailures.map((failure) => `${failure.name}: ${failure.reason}`).join('; '));
  }
  if (overall?.reason) notes.push(overall.reason);
  if (absoluteFailures.length > 0) {
    notes.push(
      `absolute ceiling exceeded: ${absoluteFailures
        .map(
          (failure) =>
            `${failure.name} ${formatBytes(failure.size)} > ${failure.sizeLimit == null ? 'limit' : formatBytes(failure.sizeLimit)}`,
        )
        .join('; ')}`,
    );
  }
  if (overall && !overall.reason && overall.delta > maxBytes) {
    notes.push(
      `total growth ${formatDeltaParenthetical(overall.delta)} exceeds max ${formatMaxGrowth(maxBytes)} (base ${formatBytes(overall.baseSize)}, PR ${formatBytes(overall.prSize)})`,
    );
  }
  return notes;
}

/** @param {ConfigFailure[]} configFailures @param {AbsoluteFailure[]} absoluteFailures */
function formatFailureLines(configFailures, absoluteFailures) {
  const lines = [];
  if (configFailures.length > 0) {
    lines.push(ciLogGapLine(), 'config');
    for (const failure of configFailures) {
      lines.push(`${failure.name}: ${failure.reason}`);
    }
  }
  if (absoluteFailures.length > 0) {
    lines.push(ciLogGapLine(), 'absolute ceiling');
    for (const failure of absoluteFailures) {
      const limit = failure.sizeLimit == null ? '—' : formatBytes(failure.sizeLimit);
      lines.push(`${failure.name}: ${formatBytes(failure.size)} > ${limit}`);
    }
  }
  return lines;
}

/** @param {ChunkResult[]} chunks */
function formatSizeLimitLines(chunks) {
  const lines = [ciLogGapLine(), 'Bundle gzip size limit (per-chunk ceiling)', ciLogGapLine()];

  for (const chunk of chunks) {
    lines.push(chunk.name);
    lines.push(`Size limit  : ${chunk.sizeLimit == null ? '—' : formatBytes(chunk.sizeLimit)}`);
    lines.push(`This branch : ${chunk.prSize == null ? '—' : formatBytes(chunk.prSize)}`);
    lines.push(ciLogGapLine());
  }

  lines.push('overall (all chunks)');
  const incomplete = chunks.some((chunk) => chunk.prSize == null || chunk.sizeLimit == null);
  if (incomplete) {
    lines.push('Size limit  : —');
    lines.push('This branch : —');
  } else {
    let prSize = 0;
    let limitSize = 0;
    for (const chunk of chunks) {
      prSize += chunk.prSize ?? 0;
      limitSize += chunk.sizeLimit ?? 0;
    }
    lines.push(`Size limit  : ${formatBytes(limitSize)}`);
    lines.push(
      `This branch : ${formatBytes(prSize)}${prSize > limitSize ? ` ${formatDeltaParenthetical(prSize - limitSize)} over` : ''}`,
    );
  }

  return lines;
}

/** @param {BundleReport} report */
function formatCiReport(report) {
  const chunks = Array.isArray(report.chunks) ? report.chunks : [];
  const overall = report.overall ?? { baseSize: 0, prSize: 0, delta: 0 };
  const maxBytes = typeof report.maxBytes === 'number' ? report.maxBytes : DEFAULT_MAX_BYTES;
  const configFailures = Array.isArray(report.configFailures) ? report.configFailures : [];
  const absoluteFailures = Array.isArray(report.absoluteFailures) ? report.absoluteFailures : [];
  const notes = failureNotes(report);
  const lines = [
    'Bundle gzip comparison (vs PR base branch)',
    `Max allowed total growth (all chunks): ${formatMaxGrowth(maxBytes)}`,
    ciLogGapLine(),
  ];

  for (const chunk of chunks) {
    lines.push(chunk.name);
    if (chunk.delta === null) {
      lines.push('Base branch : —');
      lines.push(`This branch : — ${chunk.reason ?? ''}`.trimEnd());
    } else {
      lines.push(`Base branch : ${formatBytes(chunk.baseSize ?? 0)}`);
      lines.push(
        `This branch : ${formatBytes(chunk.prSize ?? 0)} ${formatDeltaParenthetical(chunk.delta)}`,
      );
    }
    lines.push(ciLogGapLine());
  }

  lines.push('overall (all chunks)');
  const incomplete = chunks.some((chunk) => chunk.delta === null);
  if (incomplete) {
    lines.push('Base branch : —');
    lines.push(`This branch : — ${overall.reason ?? ''}`.trimEnd());
  } else {
    lines.push(`Base branch : ${formatBytes(overall.baseSize)}`);
    lines.push(
      `This branch : ${formatBytes(overall.prSize)} ${formatDeltaParenthetical(overall.delta)}`,
    );
  }

  lines.push(
    ...formatSizeLimitLines(chunks),
    ...formatFailureLines(configFailures, absoluteFailures),
  );
  // Same stream as the report. GitHub Actions shows stderr out of order with stdout.
  if (notes.length > 0) {
    lines.push(ciLogGapLine(), 'Failed');
    lines.push(...notes);
  }
  return lines.join('\n').trimEnd();
}

/** @param {BundleReport} report */
function formatStepSummaryMarkdown(report) {
  const chunks = Array.isArray(report.chunks) ? report.chunks : [];
  const overall = report.overall ?? { baseSize: 0, prSize: 0, delta: 0 };
  const maxBytes = typeof report.maxBytes === 'number' ? report.maxBytes : DEFAULT_MAX_BYTES;
  const passed = report.passed === true;
  const configFailures = Array.isArray(report.configFailures) ? report.configFailures : [];
  const absoluteFailures = Array.isArray(report.absoluteFailures) ? report.absoluteFailures : [];
  const title = passed ? '### Bundle size (within limit)' : '### Bundle size (limit exceeded)';
  const rows = chunks
    .map((chunk) => {
      if (chunk.delta === null) {
        return `| ${chunk.name} | — | — | ${chunk.reason ?? 'n/a'} |`;
      }
      return `| ${chunk.name} | ${formatBytes(chunk.baseSize ?? 0)} | ${formatBytes(chunk.prSize ?? 0)} | ${formatDeltaParenthetical(chunk.delta)} |`;
    })
    .join('\n');

  const growthPassed = !overall.reason && overall.delta <= maxBytes;
  const overallStatus = growthPassed ? '✅' : '❌';
  const incomplete = chunks.some((chunk) => chunk.delta === null);
  const overallRow = incomplete
    ? `| **Overall** | — | — | ${overall.reason ?? 'n/a'} |`
    : `| **Overall** | ${formatBytes(overall.baseSize)} | ${formatBytes(overall.prSize)} | ${overallStatus} ${formatDeltaParenthetical(overall.delta)} |`;

  const sizeLimitIncomplete = chunks.some(
    (chunk) => chunk.prSize == null || chunk.sizeLimit == null,
  );
  let sizeLimitOverallRow;
  if (sizeLimitIncomplete) {
    sizeLimitOverallRow = '| **Overall** | — | — |';
  } else {
    let prTotal = 0;
    let limitTotal = 0;
    for (const chunk of chunks) {
      prTotal += chunk.prSize ?? 0;
      limitTotal += chunk.sizeLimit ?? 0;
    }
    const sizeStatus = prTotal > limitTotal ? '❌' : '✅';
    sizeLimitOverallRow = `| **Overall** | ${formatBytes(limitTotal)} | ${sizeStatus} ${formatBytes(prTotal)} |`;
  }

  return [
    title,
    '',
    `Max total growth (sum of all chunks): **${formatMaxGrowth(maxBytes)}**`,
    '',
    '| Chunk | Base branch | This branch | Change |',
    '| --- | --- | --- | --- |',
    rows,
    overallRow,
    '',
    '### Bundle gzip size limit (per-chunk ceiling)',
    '',
    '| Chunk | Limit | This branch |',
    '| --- | --- | --- |',
    ...chunks.map(
      (chunk) =>
        `| ${chunk.name} | ${chunk.sizeLimit == null ? '—' : formatBytes(chunk.sizeLimit)} | ${chunk.prSize == null ? '—' : formatBytes(chunk.prSize)} |`,
    ),
    sizeLimitOverallRow,
    ...formatFailureLines(configFailures, absoluteFailures),
    '',
  ].join('\n');
}

const raw = readFileSync(resultsPath, 'utf8').trim();
/** @type {BundleReport} */
let report;
try {
  report = JSON.parse(raw);
  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    throw new Error('expected JSON object');
  }
} catch {
  console.error('Expected bundle-size-delta JSON object');
  process.exit(1);
}

console.log(formatCiReport(report));

const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (summaryPath) {
  appendFileSync(summaryPath, `${formatStepSummaryMarkdown(report)}\n`);
}
