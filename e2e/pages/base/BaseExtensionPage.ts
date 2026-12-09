import { expect, type Page } from '@playwright/test';
import type { HubState } from '@app/shared/types/module';
import { readHubState } from '@e2e/utils/storage';

/** Common behaviour for every chrome-extension:// page (popup, sidepanel, devtools, annotator, recorder). */
export abstract class BaseExtensionPage {
  readonly errors: string[] = [];

  constructor(
    public readonly page: Page,
    public readonly extensionId: string
  ) {
    this.page.on('pageerror', (err) => {
      this.errors.push(err.message);
    });
  }

  /** Path of this page inside the built extension, e.g. `src/pages/popup/popup.html`. */
  protected abstract readonly route: string;

  async open(): Promise<void> {
    await this.page.goto(`chrome-extension://${this.extensionId}/${this.route}`);
    await this.page.waitForLoadState('domcontentloaded');
  }

  async bringToFront(): Promise<void> {
    await this.page.bringToFront();
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  async resetExtensionStorage(): Promise<void> {
    await this.page.evaluate(async () => {
      await chrome.storage.local.clear();
    });
    await this.page.reload();
  }

  /** Persisted hub state from chrome.storage.local. */
  async hubState(): Promise<HubState | undefined> {
    return readHubState(this.page);
  }

  async expectNoRuntimeErrors(): Promise<void> {
    expect(this.errors).toEqual([]);
  }
}
