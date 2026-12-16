#!/usr/bin/env node
/**
 * Records a Full HD (1920x1080) demo of AI chat feedback.
 *
 * Usage:
 *   node scripts/record-ai-chat-feedback-demo.mjs --mode whole-chat --out docs/demos/KFLUXUI-1958-4
 *   node scripts/record-ai-chat-feedback-demo.mjs --mode per-message --out docs/demos/KFLUXUI-1958-3
 */

import { copyFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const WIDTH = 1920;
const HEIGHT = 1080;
const ORIGIN = 'https://localhost:8080';

const detectChrome = () => {
  const home = process.env.HOME || '';
  const candidates = [
    process.env.CHROME_PATH,
    `${home}/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
    `${home}/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Chrome/Chromium not found. Set CHROME_PATH.');
};

const args = process.argv.slice(2);
const mode = args[args.indexOf('--mode') + 1];
const outDir = args[args.indexOf('--out') + 1];

if (!mode || !outDir || !['whole-chat', 'per-message'].includes(mode)) {
  process.stderr.write(
    'Usage: node scripts/record-ai-chat-feedback-demo.mjs --mode <whole-chat|per-message> --out <dir>\n',
  );
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const chromePath = detectChrome();
const videoDir = path.join(outDir, '.playwright-video');
mkdirSync(videoDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: [`--window-size=${WIDTH},${HEIGHT}`, '--force-device-scale-factor=1'],
});

const context = await browser.newContext({
  ignoreHTTPSErrors: true,
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 1,
  recordVideo: {
    dir: videoDir,
    size: { width: WIDTH, height: HEIGHT },
  },
});

const page = await context.newPage();
page.setDefaultTimeout(60_000);

await page.addInitScript(() => {
  window.localStorage.setItem('__ff_overrides__', JSON.stringify({ 'ai-chat': true }));
  window.localStorage.setItem(
    '__ff_conditions__',
    JSON.stringify({
      isAnalyticsEnabled: false,
      isKueueAvailable: true,
      isStagingCluster: true,
      isKubearchiveEnabled: true,
      isLightspeedAvailable: true,
      isKiteServiceEnabled: true,
    }),
  );
});

const sleep = (ms) => page.waitForTimeout(ms);

const openChat = async () => {
  await page.goto(`${ORIGIN}/ns`, { waitUntil: 'networkidle' });
  const toggle = page.getByRole('button', { name: 'Open Konflux AI assistant' });
  await toggle.waitFor({ state: 'visible', timeout: 90_000 });
  await toggle.click();
  await page.getByPlaceholder('Ask about your Konflux resources...').waitFor({ state: 'visible' });
};

const startFreshChat = async () => {
  const history = page.getByRole('button', { name: 'Chat history drawer' });
  if (!(await history.isVisible().catch(() => false))) {
    return;
  }
  await history.click();
  await sleep(500);
  const newChat = page.getByRole('button', { name: /new (chat|conversation)/i }).first();
  if (await newChat.isVisible().catch(() => false)) {
    await newChat.click();
    await sleep(800);
    return;
  }
  await page.keyboard.press('Escape');
};

const sendMessage = async (text) => {
  const input = page.getByPlaceholder('Ask about your Konflux resources...');
  await input.click();
  await input.fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
};

try {
  process.stderr.write(`Recording ${mode} demo at ${WIDTH}x${HEIGHT}...\n`);
  await openChat();
  await startFreshChat();
  await sleep(700);

  if (mode === 'whole-chat') {
    await sendMessage('What is Konflux in one sentence?');
    await page.getByText('How was this chat?').waitFor({ state: 'visible', timeout: 90_000 });
    await sleep(1200);

    await page.getByRole('button', { name: 'Bad response' }).click();
    await page.getByRole('heading', { name: /why didn't you like this chat/i }).waitFor();
    await sleep(900);
    await page.getByPlaceholder('Tell us what went wrong (optional)').fill('Could be shorter');
    await sleep(600);
    await page.getByRole('button', { name: 'Submit' }).click();
    await page.getByText('Thanks for your feedback').waitFor({ state: 'visible' });
    await sleep(2500);
  } else {
    await sendMessage('What is Konflux in one sentence?');
    await page.getByRole('button', { name: 'Good response' }).first().waitFor({
      state: 'visible',
      timeout: 90_000,
    });
    await sleep(1000);

    await sendMessage('Name one Konflux resource type.');
    await page.getByRole('button', { name: 'Good response' }).nth(1).waitFor({
      state: 'visible',
      timeout: 90_000,
    });
    await sleep(1400);

    await page.getByRole('button', { name: 'Bad response' }).nth(1).click();
    await page.getByRole('heading', { name: /why didn't you like this answer/i }).waitFor();
    await sleep(900);
    await page.getByPlaceholder('Tell us what went wrong (optional)').fill('Could be shorter');
    await sleep(600);
    await page.getByRole('button', { name: 'Submit' }).click();
    await page.getByText('Thanks for your feedback').waitFor({ state: 'visible' });
    await sleep(1600);

    await page.getByRole('button', { name: 'Good response' }).first().click();
    await sleep(2500);
  }
} catch (error) {
  process.stderr.write(`Recording failed: ${error}\n`);
  await page.screenshot({ path: path.join(outDir, `record-failure-${mode}.png`), fullPage: true });
  await context.close();
  await browser.close();
  process.exit(1);
}

const video = page.video();
await context.close();
await browser.close();

if (!video) {
  process.stderr.write('No video was recorded.\n');
  process.exit(1);
}

const videoPath = await video.path();
const targetName =
  mode === 'whole-chat' ? 'whole-chat-feedback-demo.webm' : 'per-message-feedback-demo.webm';
const target = path.join(outDir, targetName);
try {
  renameSync(videoPath, target);
} catch {
  copyFileSync(videoPath, target);
}
process.stdout.write(`${target}\n`);
