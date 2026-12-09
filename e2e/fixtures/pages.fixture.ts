import { AnnotatorPage } from '@e2e/pages/extension/AnnotatorPage';
import { DevToolsPanelPage } from '@e2e/pages/extension/DevToolsPanelPage';
import { PopupPage } from '@e2e/pages/extension/PopupPage';
import { RecorderPage } from '@e2e/pages/extension/RecorderPage';
import { SidePanelPage } from '@e2e/pages/extension/SidePanelPage';
import { QaSandboxPage } from '@e2e/pages/sandbox/QaSandboxPage';
import { test as extensionTest } from './extension.fixture';

export interface PageFixtures {
  /** Sandbox site, opened in the first tab so it is the "active tab" the extension acts on. */
  sandboxPage: QaSandboxPage;
  popupPage: PopupPage;
  sidePanelPage: SidePanelPage;
  devtoolsPanelPage: DevToolsPanelPage;
  annotatorPage: AnnotatorPage;
  recorderPage: RecorderPage;
}

export const test = extensionTest.extend<PageFixtures>({
  sandboxPage: async ({ context }, use) => {
    const page = context.pages()[0] ?? (await context.newPage());
    const sandbox = new QaSandboxPage(page);
    await sandbox.goto();
    await use(sandbox);
  },

  popupPage: async ({ context, extensionId }, use) => {
    await use(new PopupPage(await context.newPage(), extensionId));
  },

  sidePanelPage: async ({ context, extensionId }, use) => {
    await use(new SidePanelPage(await context.newPage(), extensionId));
  },

  devtoolsPanelPage: async ({ context, extensionId }, use) => {
    await use(new DevToolsPanelPage(await context.newPage(), extensionId));
  },

  annotatorPage: async ({ context, extensionId }, use) => {
    await use(new AnnotatorPage(await context.newPage(), extensionId));
  },

  recorderPage: async ({ context, extensionId }, use) => {
    await use(new RecorderPage(await context.newPage(), extensionId));
  }
});
