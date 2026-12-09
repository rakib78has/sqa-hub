import { expect, type Locator, type Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

const R = TID.devtools.replay;

export class ReplayTab extends DevToolsTab {
  protected readonly tabId = 'replay' as const;

  readonly statusBadge: Locator;
  readonly responseBody: Locator;
  readonly burstResult: Locator;

  constructor(page: Page) {
    super(page);
    this.statusBadge = page.getByTestId(R.statusBadge);
    this.responseBody = page.getByTestId(R.responseBody);
    this.burstResult = page.getByTestId(R.burstResultBox);
  }

  private async setRequest(method: string, url: string): Promise<void> {
    await this.page.getByTestId(R.methodSelect).selectOption(method);
    await this.page.getByTestId(R.urlInput).fill(url);
  }

  async replay(method: string, url: string): Promise<void> {
    await this.open();
    await this.setRequest(method, url);
    await this.page.getByTestId(R.sendBtn).click();
    await expect(this.statusBadge).toBeVisible();
  }

  async runBurst(opts: { method: string; url: string; count: number; concurrency: number }): Promise<void> {
    await this.open();
    await this.setRequest(opts.method, opts.url);
    await this.page.getByTestId(R.burstCountInput).fill(String(opts.count));
    await this.page.getByTestId(R.burstConcurrencyInput).fill(String(opts.concurrency));
    await this.page.getByTestId(R.burstRunBtn).click();
  }
}
