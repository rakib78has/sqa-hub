import { expect, type Page } from '@playwright/test';

export class BaseExtensionPage {
  readonly errors: string[] = [];

  constructor(
    public readonly page: Page,
    public readonly extensionId: string
  ) {
    this.page.on('pageerror', (err) => {
      this.errors.push(err.message);
    });
  }

  async openExtensionRoute(relativePath: string): Promise<void> {
    await this.page.goto(`chrome-extension://${this.extensionId}/${relativePath}`);
    await this.page.waitForLoadState('domcontentloaded');
  }

  async resetExtensionStorage(): Promise<void> {
    await this.page.evaluate(async () => {
      await chrome.storage.local.clear();
    });
    await this.page.reload();
  }

  async expectNoRuntimeErrors(): Promise<void> {
    expect(this.errors).toEqual([]);
  }
}
