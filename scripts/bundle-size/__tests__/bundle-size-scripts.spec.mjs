import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const compareScript = fileURLToPath(new URL('../compare-bundle-delta.mjs', import.meta.url));
const formatScript = fileURLToPath(new URL('../format-size-limit-comment.mjs', import.meta.url));
const summaryScript = fileURLToPath(new URL('../render-bundle-summary.mjs', import.meta.url));

/** @param {string} script @param {string[]} args */
function run(script, args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

/** @param {unknown} value */
function writeJson(dir, name, value) {
  const path = join(dir, name);
  writeFileSync(path, typeof value === 'string' ? value : `${JSON.stringify(value)}\n`);
  return path;
}

/** @param {string} name @param {number} size */
function check(name, size) {
  return { name, size, passed: true, sizeLimit: 100000 };
}

test('2048 bytes of total growth passes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', [check('main', 1000)]);
  const pr = writeJson(dir, 'pr.json', [check('main', 3048)]);
  const result = run(compareScript, [base, pr, '--max-bytes', '2048']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /"passed": true/);
  assert.doesNotMatch(result.stdout, /Bundle gzip comparison/);
});

test('2049 bytes of total growth fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', [check('main', 1000)]);
  const pr = writeJson(dir, 'pr.json', [check('main', 3049)]);
  const output = join(dir, 'report.json');
  const result = run(compareScript, [base, pr, '--max-bytes', '2048', '--output', output]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.doesNotMatch(result.stderr, /exceeds max/);
  const report = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(report.passed, false);
  assert.equal(report.overall.passed, false);
  assert.equal(report.overall.delta, 2049);
  assert.equal(report.overall.reason, undefined);
  const summary = join(dir, 'summary.md');
  const rendered = spawnSync(process.execPath, [summaryScript, output], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
  });
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.match(rendered.stdout, /exceeds max/);
  assert.doesNotMatch(rendered.stderr, /exceeds max/);
  assert.match(
    rendered.stdout,
    /Bundle gzip size limit[\s\S]*\nFailed\ntotal growth [^\n]+exceeds max[^\n]*\n?$/,
  );
  assert.match(readFileSync(summary, 'utf8'), /### Bundle size \(limit exceeded\)/);
});

test('a chunk over its absolute ceiling fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', [check('main', 1000)]);
  const pr = writeJson(dir, 'pr.json', [
    { name: 'main', size: 1000, passed: true, sizeLimit: 500 },
  ]);
  const output = join(dir, 'report.json');
  const result = run(compareScript, [base, pr, '--max-bytes', '2048', '--output', output]);
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout, /absolute ceiling exceeded/);
  const report = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(report.passed, false);
  assert.equal(report.overall.passed, true);
  assert.deepEqual(report.absoluteFailures, [{ name: 'main', size: 1000, sizeLimit: 500 }]);
  const rendered = run(summaryScript, [output]);
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.match(rendered.stdout, /absolute ceiling exceeded/);
  const summary = join(dir, 'summary.md');
  const summarized = spawnSync(process.execPath, [summaryScript, output], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
  });
  assert.equal(summarized.status, 0, summarized.stderr);
  const summaryText = readFileSync(summary, 'utf8');
  assert.match(summaryText, /✅ \(\+0 B\)/);
  assert.doesNotMatch(summaryText, /❌ \(\+0 B\)/);
});

test('a chunk missing from one output fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', [check('main', 1000)]);
  const pr = writeJson(dir, 'pr.json', [check('main', 1000), check('vendor', 1000)]);
  const config = writeJson(dir, 'config.json', [
    { name: 'main', path: 'dist/main.*.js', limit: '10 kB' },
    { name: 'vendor', path: 'dist/vendor.*.js', limit: '10 kB' },
  ]);
  const result = run(compareScript, [base, pr, '--config', config, '--max-bytes', '2048']);
  assert.equal(result.status, 1);
  assert.match(`${result.stdout}\n${result.stderr}`, /cannot compute total/);
});

test('a removed expected check fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const sizes = [check('main', 1000), check('vendor', 1000)];
  const baseSizes = writeJson(dir, 'base.json', sizes);
  const prSizes = writeJson(dir, 'pr.json', sizes);
  const baseConfig = writeJson(dir, 'base-config.json', [
    { name: 'main', path: 'dist/main.*.js', limit: '10 kB' },
    { name: 'vendor', path: 'dist/vendor.*.js', limit: '10 kB' },
  ]);
  const prConfig = writeJson(dir, 'pr-config.json', [
    { name: 'main', path: 'dist/main.*.js', limit: '10 kB' },
  ]);
  const compareConfig = writeJson(dir, 'compare.json', [
    { name: 'main', path: 'dist/main.*.js', limit: '10 kB' },
    { name: 'vendor', path: 'dist/vendor.*.js', limit: '10 kB' },
  ]);
  const result = run(compareScript, [
    baseSizes,
    prSizes,
    '--config',
    compareConfig,
    '--base-config',
    baseConfig,
    '--pr-config',
    prConfig,
    '--max-bytes',
    '2048',
  ]);
  assert.equal(result.status, 1);
  assert.match(`${result.stdout}\n${result.stderr}`, /removed or renamed/);
});

test('duplicate names fail', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const checks = [check('main', 1000), check('main', 1000)];
  const base = writeJson(dir, 'base.json', checks);
  const pr = writeJson(dir, 'pr.json', checks);
  const result = run(compareScript, [base, pr, '--max-bytes', '2048']);
  assert.equal(result.status, 1);
  assert.match(`${result.stdout}\n${result.stderr}`, /duplicated/);
});

test('malformed JSON fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', '{');
  const pr = writeJson(dir, 'pr.json', [check('main', 1000)]);
  const result = run(compareScript, [base, pr]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Failed to parse/);
});

test('an invalid size-limit entry fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', [{ name: 'main' }]);
  const pr = writeJson(dir, 'pr.json', [check('main', 1000)]);
  const result = run(compareScript, [base, pr]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /numeric size/);
});

test('formatter describes growth that exceeded the limit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const report = writeJson(dir, 'report.json', {
    maxBytes: 2048,
    passed: false,
    overall: { baseSize: 1000, prSize: 4000, delta: 3000, passed: false },
    chunks: [{ name: 'main', baseSize: 1000, prSize: 4000, delta: 3000, sizeLimit: 282000 }],
    configFailures: [],
    absoluteFailures: [],
  });
  const result = run(formatScript, [report]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /### Bundle size growth limit exceeded/);
  assert.match(result.stdout, /Per-chunk ceilings/);
  assert.match(result.stdout, /282 kB/);
  assert.match(result.stdout, /Per-chunk breakdown/);
  assert.match(result.stdout, /Shrink the change/);
  assert.doesNotMatch(result.stdout, /comparison incomplete/);
});

test('formatter describes a ceiling-only failure', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const report = writeJson(dir, 'report.json', {
    maxBytes: 2048,
    passed: false,
    overall: {
      baseSize: 1000,
      prSize: 1000,
      delta: 0,
      passed: false,
      reason: 'absolute ceiling exceeded: main 1 kB > 500 B',
    },
    chunks: [{ name: 'main', baseSize: 1000, prSize: 1000, delta: 0, sizeLimit: 500 }],
    configFailures: [],
    absoluteFailures: [{ name: 'main', size: 1000, sizeLimit: 500 }],
  });
  const result = run(formatScript, [report]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /### Bundle size ceiling exceeded/);
  assert.match(result.stdout, /within \*\*2 kB\*\*/);
  assert.doesNotMatch(result.stdout, /Bundle size growth limit exceeded/);
  assert.doesNotMatch(result.stdout, /comparison incomplete/);
});

test('formatter describes an incomplete comparison', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const report = writeJson(dir, 'report.json', {
    maxBytes: 2048,
    passed: false,
    overall: {
      baseSize: 0,
      prSize: 0,
      delta: 0,
      passed: false,
      reason: 'cannot compute total: 1 chunk(s) missing from base or PR output',
    },
    chunks: [
      { name: 'main', baseSize: 1000, prSize: 1000, delta: 0 },
      { name: 'vendor', baseSize: null, prSize: 2000, delta: null, reason: 'missing on base' },
    ],
    configFailures: [],
  });
  const result = run(formatScript, [report]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /### Bundle size comparison incomplete/);
  assert.match(result.stdout, /Totals cannot be computed/);
  assert.match(result.stdout, /vendor/);
  assert.match(result.stdout, /missing on base/);
  assert.doesNotMatch(result.stdout, /Shrink the change/);
  assert.doesNotMatch(result.stdout, /growth limit exceeded/);
  assert.doesNotMatch(result.stdout, /Absolute ceiling/);
});

test('formatter names a ceiling breach in an incomplete comparison', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const report = writeJson(dir, 'report.json', {
    maxBytes: 2048,
    passed: false,
    overall: { baseSize: 0, prSize: 0, delta: 0, passed: false },
    chunks: [{ name: 'main', baseSize: 1000, prSize: 1000, delta: 0 }],
    configFailures: [{ name: 'vendor', reason: 'removed or renamed' }],
    absoluteFailures: [{ name: 'main', size: 1000, sizeLimit: 500 }],
  });
  const result = run(formatScript, [report]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /### Bundle size comparison incomplete/);
  assert.match(result.stdout, /\*\*Absolute ceiling:\*\*\n\n- \*\*`main`\*\*: 1 kB > 500 B/);
  assert.doesNotMatch(result.stdout, /Per-chunk ceilings/);
});

test('a failed comparison adds a comment', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', [check('main', 1000)]);
  const pr = writeJson(dir, 'pr.json', [check('main', 3049)]);
  const output = join(dir, 'report.json');
  const compared = run(compareScript, [base, pr, '--max-bytes', '2048', '--output', output]);
  assert.equal(compared.status, 1);
  const report = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(report.passed, false);

  const comment = run(formatScript, [output]);
  assert.equal(comment.status, 0, comment.stderr);
  assert.match(comment.stdout, /<!-- size-limit-budget -->/);
  assert.match(comment.stdout, /Shrink the change or request a one-off exception with maintainers/);
});

test('a passing comparison prints no comment', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
  const base = writeJson(dir, 'base.json', [check('main', 2000)]);
  const pr = writeJson(dir, 'pr.json', [check('main', 1000)]);
  const output = join(dir, 'report.json');
  const compared = run(compareScript, [base, pr, '--max-bytes', '2048', '--output', output]);
  assert.equal(compared.status, 0, compared.stderr);
  const report = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(report.passed, true);
  assert.ok(report.overall.delta < 0);

  const comment = run(formatScript, [output]);
  assert.equal(comment.status, 0, comment.stderr);
  assert.equal(comment.stdout, '');
});
