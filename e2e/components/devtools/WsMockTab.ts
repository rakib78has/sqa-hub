import { expect, type Locator } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

const W = TID.devtools.wsMock;

export class WsMockTab extends DevToolsTab {
  protected readonly tabId = 'ws-mock' as const;

  row(urlPattern: string): Locator {
    return this.page.getByTestId(W.row(urlPattern));
  }

  async addRule(rule: { urlPattern: string; trigger: string; reply: string }): Promise<void> {
    await this.page.getByTestId(W.urlInput).fill(rule.urlPattern);
    await this.page.getByTestId(W.triggerInput).fill(rule.trigger);
    await this.page.getByTestId(W.replyInput).fill(rule.reply);
    await this.page.getByTestId(W.saveBtn).click();
    await expect(this.row(rule.urlPattern)).toBeVisible();
  }
}
