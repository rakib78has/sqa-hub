import { test as base, chromium, type BrowserContext } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distPath = resolve(__dirname, '../../dist');
const dummyExtPath = resolve(__dirname, './dummy-ext');

export interface ExtensionFixtures {
  /** Fresh persistent Chromium profile with SQA Hub (dist/) + a dummy companion extension loaded. */
  context: BrowserContext;
  /** SQA Hub's runtime extension id, read from its MV3 service worker. */
  extensionId: string;
}

export const test = base.extend<ExtensionFixtures>({
  // Playwright requires an object pattern for fixtures without dependencies.
  context: async ({}, use) => {
    const userDataDir = mkdtempSync(join(tmpdir(), 'sqa-hub-e2e-'));
    const headed = process.env.SQA_E2E_HEADED === '1';
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: !headed,
      slowMo: headed ? 150 : 0,
      args: [
        `--disable-extensions-except=${distPath},${dummyExtPath}`,
        `--load-extension=${distPath},${dummyExtPath}`
      ]
    });

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    try {
      await use(context);
    } finally {
      await context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  },

  extensionId: async ({ context }, use) => {
    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 15_000 });
    }
    const id = sw.url().split('/')[2];
    if (!id) throw new Error('Failed to resolve SQA Hub extension ID');
    await use(id);
  }
});
