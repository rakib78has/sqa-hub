import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export class EnvTab extends SidePanelTab {
  protected readonly tabId = 'env' as const;

  readonly qrCode: Locator;

  constructor(page: Page) {
    super(page);
    this.qrCode = page.getByTestId(TID.sidepanel.env.qrContainer).locator('svg');
  }

  async addTarget(label: string, url: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.env.labelInput).fill(label);
    await this.page.getByTestId(TID.sidepanel.env.urlInput).fill(url);
    await this.page.getByTestId(TID.sidepanel.env.addBtn).click();
  }

  async switchTo(label: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.env.switchBtn(label)).click();
  }

  async resetSite(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.env.siteResetBtn).click();
  }
}
