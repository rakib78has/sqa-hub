import { test as base, chromium, type BrowserContext } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PopupPage } from '../pages/PopupPage';
import { SidePanelPage } from '../pages/SidePanelPage';
import { DevToolsPanelPage } from '../pages/DevToolsPanelPage';
import { AnnotatorPage } from '../pages/AnnotatorPage';
import { QaSandboxPage } from '../pages/QaSandboxPage';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distPath = resolve(__dirname, '../../dist');
const dummyExtPath = resolve(__dirname, './dummy-ext');

export interface ExtensionFixtures {
  context: BrowserContext;
  extensionId: string;
  popupPage: PopupPage;
  sidePanelPage: SidePanelPage;
  devtoolsPanelPage: DevToolsPanelPage;
  annotatorPage: AnnotatorPage;
  sandboxPage: QaSandboxPage;
}

export const test = base.extend<ExtensionFixtures>({
  // eslint-disable-next-line no-empty-pattern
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
  },

  sandboxPage: async ({ context }, use) => {
    const page = context.pages()[0] ?? (await context.newPage());
    const sandbox = new QaSandboxPage(page);
    await sandbox.goto();
    await use(sandbox);
  },

  popupPage: async ({ context, extensionId }, use) => {
    const page = await context.newPage();
    await use(new PopupPage(page, extensionId));
  },

  sidePanelPage: async ({ context, extensionId }, use) => {
    const page = await context.newPage();
    await use(new SidePanelPage(page, extensionId));
  },

  devtoolsPanelPage: async ({ context, extensionId }, use) => {
    const page = await context.newPage();
    await use(new DevToolsPanelPage(page, extensionId));
  },

  annotatorPage: async ({ context, extensionId }, use) => {
    const page = await context.newPage();
    await use(new AnnotatorPage(page, extensionId));
  }
});

export { expect } from '@playwright/test';
