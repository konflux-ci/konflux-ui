#!/usr/bin/env node
/**
 * Compare this worktree's production bundle with a base commit.
 * The base commit is built in a separate git worktree.
 *
 * Usage: node scripts/bundle-size/compare.mjs [--base <ref>] [--max-bytes <n>]
 */

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const mergedConfigName = '.size-limit.local.json';

class CommandError extends Error {
  /** @param {number} exitCode */
  constructor(exitCode) {
    super('command failed');
    this.exitCode = exitCode;
  }
}

/** @param {string} cwd @param {string} command @param {string[]} args @param {{ allowFailure?: boolean }} [options] */
function run(cwd, command, args, options = {}) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env: process.env });
  if (result.error) {
    console.error(result.error.message);
    throw new CommandError(1);
  }
  if (!options.allowFailure && result.status !== 0) {
    throw new CommandError(result.status ?? 1);
  }
  return result;
}

/** @param {string} cwd @param {string[]} args */
function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: process.env });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || '');
    throw new CommandError(result.status ?? 1);
  }
  return result.stdout.trim();
}

function repoRoot() {
  return git(process.cwd(), ['rev-parse', '--show-toplevel']);
}

function parseArgs(argv) {
  /** @type {{ base?: string; maxBytes?: string }} */
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base') {
      const value = argv[++i];
      if (!value) {
        console.error('--base requires a git ref');
        throw new CommandError(2);
      }
      options.base = value;
    } else if (arg === '--max-bytes') {
      const value = argv[++i];
      if (!value || !Number.isFinite(Number(value)) || Number(value) < 0) {
        console.error('--max-bytes must be a non-negative number');
        throw new CommandError(2);
      }
      options.maxBytes = value;
    } else {
      console.error(`Unknown option: ${arg}`);
      throw new CommandError(2);
    }
  }
  return options;
}

/** @param {string} root @param {string | undefined} requested */
function resolveBaseRef(root, requested) {
  if (requested) return requested;
  if (process.env.BASE_SHA) {
    const check = spawnSync(
      'git',
      ['rev-parse', '--verify', '--quiet', `${process.env.BASE_SHA}^{commit}`],
      { cwd: root, encoding: 'utf8', env: process.env },
    );
    if (check.status !== 0) {
      console.error(
        `Base commit ${process.env.BASE_SHA} is not in this repository. Fetch it before comparing.`,
      );
      throw new CommandError(2);
    }
    return process.env.BASE_SHA;
  }
  run(root, 'git', ['fetch', 'origin', 'main']);
  return 'origin/main';
}

/** @param {string} cwd @param {string} outputPath */
function measure(cwd, outputPath) {
  rmSync(join(cwd, 'dist'), { recursive: true, force: true });
  run(cwd, 'yarn', ['build']);
  const measured = spawnSync('yarn', ['size-limit', '--config', mergedConfigName, '--json'], {
    cwd,
    encoding: 'utf8',
    env: process.env,
  });
  if (measured.error) {
    console.error(measured.error.message);
    throw new CommandError(1);
  }
  const stdout = measured.stdout ?? '';
  const start = stdout.indexOf('[');
  if (start === -1) {
    process.stderr.write(measured.stderr ?? '');
    throw new CommandError(measured.status || 1);
  }
  writeFileSync(outputPath, `${stdout.slice(start).trim()}\n`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor < 24) {
    console.error(`Node.js 24 is required. This process is Node.js ${process.versions.node}.`);
    throw new CommandError(2);
  }
  const root = repoRoot();
  const maxBytes = options.maxBytes ?? process.env.BUNDLE_MAX_GROWTH_BYTES ?? '2048';
  if (!Number.isFinite(Number(maxBytes)) || Number(maxBytes) < 0) {
    console.error('BUNDLE_MAX_GROWTH_BYTES must be a non-negative number');
    throw new CommandError(2);
  }
  const baseRef = resolveBaseRef(root, options.base);
  const scratchOwned = process.env.RUNNER_TEMP === undefined;
  const scratch = process.env.RUNNER_TEMP ?? mkdtempSync(join(tmpdir(), 'konflux-bundle-out-'));
  mkdirSync(scratch, { recursive: true });
  const parent = mkdtempSync(join(tmpdir(), 'konflux-bundle-base-'));
  const worktree = join(parent, 'repo');
  const mergedConfig = join(root, mergedConfigName);
  const deltaPath = join(root, 'bundle-size-delta.json');
  let worktreeReady = false;

  console.log(`Comparing this worktree with ${baseRef}`);
  try {
    rmSync(deltaPath, { force: true });
    git(root, ['worktree', 'add', '--detach', worktree, baseRef]);
    worktreeReady = true;
    run(root, 'node', [
      join(scriptsDir, 'merge-size-limit-config.mjs'),
      join(worktree, '.size-limit.json'),
      join(root, '.size-limit.json'),
      mergedConfig,
    ]);
    copyFileSync(mergedConfig, join(worktree, mergedConfigName));

    const prJson = join(scratch, 'pr-size-limit.json');
    const baseJson = join(scratch, 'base-size-limit.json');
    measure(root, prJson);
    run(worktree, 'yarn', ['install', '--immutable']);
    measure(worktree, baseJson);

    const compared = run(
      root,
      'node',
      [
        join(scriptsDir, 'compare-bundle-delta.mjs'),
        baseJson,
        prJson,
        '--config',
        mergedConfig,
        '--base-config',
        join(worktree, '.size-limit.json'),
        '--pr-config',
        join(root, '.size-limit.json'),
        '--max-bytes',
        maxBytes,
        '--output',
        deltaPath,
      ],
      { allowFailure: true },
    );
    if (existsSync(deltaPath)) {
      run(root, 'node', [join(scriptsDir, 'render-bundle-summary.mjs'), deltaPath]);
      run(root, 'node', [join(scriptsDir, 'format-size-limit-comment.mjs'), deltaPath]);
    }
    if (compared.status !== 0) throw new CommandError(compared.status ?? 1);
  } finally {
    try {
      if (worktreeReady) {
        spawnSync('git', ['worktree', 'remove', '--force', worktree], {
          cwd: root,
          stdio: 'ignore',
        });
      }
      rmSync(parent, { recursive: true, force: true });
      if (scratchOwned) rmSync(scratch, { recursive: true, force: true });
      spawnSync('git', ['worktree', 'prune'], { cwd: root, stdio: 'ignore' });
      rmSync(mergedConfig, { force: true });
    } catch (cleanupError) {
      console.error(cleanupError instanceof Error ? cleanupError.message : cleanupError);
    }
  }
}

try {
  main();
} catch (error) {
  if (error instanceof CommandError) process.exit(error.exitCode);
  throw error;
}
