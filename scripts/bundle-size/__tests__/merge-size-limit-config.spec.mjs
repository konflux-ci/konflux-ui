import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const mergeScript = fileURLToPath(new URL('../merge-size-limit-config.mjs', import.meta.url));

/** @param {string} dir @param {string} name @param {unknown} value */
function writeJson(dir, name, value) {
  const path = join(dir, name);
  writeFileSync(path, typeof value === 'string' ? value : `${JSON.stringify(value)}\n`);
  return path;
}

/** @param {unknown} baseValue @param {unknown} prValue */
function merge(baseValue, prValue) {
  const dir = mkdtempSync(join(tmpdir(), 'merge-size-limit-'));
  const base = writeJson(dir, 'base.json', baseValue);
  const pr = writeJson(dir, 'pr.json', prValue);
  const output = join(dir, 'out.json');
  const result = spawnSync(process.execPath, [mergeScript, base, pr, output], {
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stderr: result.stderr,
    merged: result.status === 0 ? JSON.parse(readFileSync(output, 'utf8')) : undefined,
  };
}

test('keeps a check that exists only on the base config', () => {
  const { status, stderr, merged } = merge(
    [{ name: 'vendor', path: 'dist/vendor.*.js', limit: '700 kB', gzip: true }],
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB', gzip: true }],
  );
  assert.equal(status, 0, stderr);
  assert.equal(merged[0].name, 'vendor');
  assert.equal(merged[0].path, 'dist/vendor.*.js');
  assert.equal(merged[0].limit, '700 kB');
  assert.equal(merged[0].gzip, true);
});

test('includes a check that exists only on the PR config', () => {
  const { status, stderr, merged } = merge(
    [{ name: 'vendor', path: 'dist/vendor.*.js', limit: '700 kB' }],
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB' }],
  );
  assert.equal(status, 0, stderr);
  assert.deepEqual(
    merged.map((entry) => entry.name),
    ['vendor', 'main'],
  );
  assert.equal(merged[1].path, 'dist/main.*.js');
  assert.equal(merged[1].limit, '290 kB');
});

test('unions path patterns for the same check name', () => {
  const { status, stderr, merged } = merge(
    [
      {
        name: 'route-chunks',
        path: ['dist/release-monitor.*.js', 'dist/[0-9]*.js'],
        limit: '40 kB',
      },
    ],
    [
      {
        name: 'route-chunks',
        path: ['dist/[0-9]*.js', 'dist/namespace-list.*.js'],
        limit: '40 kB',
      },
    ],
  );
  assert.equal(status, 0, stderr);
  assert.deepEqual(merged[0].path, [
    'dist/release-monitor.*.js',
    'dist/[0-9]*.js',
    'dist/namespace-list.*.js',
  ]);
});

test('uses the PR limit when both configs set one', () => {
  const { status, stderr, merged } = merge(
    [{ name: 'main', path: 'dist/main.*.js', limit: '282 kB' }],
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB' }],
  );
  assert.equal(status, 0, stderr);
  assert.equal(merged[0].limit, '290 kB');
});

test('falls back to the base limit when the PR omits it', () => {
  const { status, stderr, merged } = merge(
    [{ name: 'main', path: 'dist/main.*.js', limit: '282 kB' }],
    [{ name: 'main', path: 'dist/main.*.js' }],
  );
  assert.equal(status, 0, stderr);
  assert.equal(merged[0].limit, '282 kB');
});

test('keeps the base gzip value ahead of the PR value', () => {
  const baseWins = merge(
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB', gzip: false }],
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB', gzip: true }],
  );
  assert.equal(baseWins.status, 0, baseWins.stderr);
  assert.equal(baseWins.merged[0].gzip, false);

  const prFallback = merge(
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB' }],
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB', gzip: true }],
  );
  assert.equal(prFallback.status, 0, prFallback.stderr);
  assert.equal(prFallback.merged[0].gzip, true);
});

test('rejects duplicate check names', () => {
  const duplicatedBase = merge(
    [
      { name: 'main', path: 'dist/main.*.js', limit: '290 kB' },
      { name: 'main', path: 'dist/other.*.js', limit: '10 kB' },
    ],
    [{ name: 'vendor', path: 'dist/vendor.*.js', limit: '700 kB' }],
  );
  assert.equal(duplicatedBase.status, 1);
  assert.match(duplicatedBase.stderr, /base \.size-limit\.json: duplicate check "main"/);

  const duplicatedPr = merge(
    [{ name: 'vendor', path: 'dist/vendor.*.js', limit: '700 kB' }],
    [
      { name: 'main', path: 'dist/main.*.js', limit: '290 kB' },
      { name: 'main', path: 'dist/other.*.js', limit: '10 kB' },
    ],
  );
  assert.equal(duplicatedPr.status, 1);
  assert.match(duplicatedPr.stderr, /PR \.size-limit\.json: duplicate check "main"/);
});

test('rejects invalid entries', () => {
  const missingName = merge(
    [{ path: 'dist/main.*.js', limit: '290 kB' }],
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB' }],
  );
  assert.equal(missingName.status, 1);
  assert.match(missingName.stderr, /each check needs a name/);

  const missingPath = merge(
    [{ name: 'main', limit: '290 kB' }],
    [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB' }],
  );
  assert.equal(missingPath.status, 1);
  assert.match(missingPath.stderr, /needs a path/);

  const noLimit = merge(
    [{ name: 'main', path: 'dist/main.*.js' }],
    [{ name: 'main', path: 'dist/main.*.js' }],
  );
  assert.equal(noLimit.status, 1);
  assert.match(noLimit.stderr, /no limit/);

  const malformed = merge('{', [{ name: 'main', path: 'dist/main.*.js', limit: '290 kB' }]);
  assert.equal(malformed.status, 2);
  assert.match(malformed.stderr, /Failed to parse/);
});
