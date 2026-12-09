import { expect, type Locator } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

export interface ApiMockInput {
  name: string;
  method: 'ALL' | 'GET' | 'POST';
  urlPattern: string;
  statusCode: number;
  delayMs: number;
  body: string;
}

const M = TID.devtools.mocks;

export class MocksTab extends DevToolsTab {
  protected readonly tabId = 'mocks' as const;

  row(name: string): Locator {
    return this.page.getByTestId(M.row(name));
  }

  toggle(name: string): Locator {
    return this.page.getByTestId(M.toggle(name));
  }

  async addMock(rule: ApiMockInput): Promise<void> {
    await this.open();
    await this.page.getByTestId(M.nameInput).fill(rule.name);
    await this.page.getByTestId(M.methodSelect).selectOption(rule.method);
    await this.page.getByTestId(M.urlInput).fill(rule.urlPattern);
    await this.page.getByTestId(M.statusInput).fill(String(rule.statusCode));
    await this.page.getByTestId(M.delayInput).fill(String(rule.delayMs));
    await this.page.getByTestId(M.bodyInput).fill(rule.body);
    await this.page.getByTestId(M.saveBtn).click();
    await expect(this.row(rule.name)).toBeVisible();
  }

  /** Flips the mock switch and waits until aria-checked actually changed. */
  async toggleMock(name: string): Promise<void> {
    await this.open();
    const toggle = this.toggle(name);
    const before = (await toggle.getAttribute('aria-checked')) ?? 'false';
    await toggle.click();
    await expect(toggle).not.toHaveAttribute('aria-checked', before);
  }
}
