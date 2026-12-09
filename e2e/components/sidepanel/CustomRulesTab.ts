import { expect, type Locator } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export interface CustomRuleInput {
  name: string;
  type: 'css' | 'js';
  matches: string;
  code: string;
}

export class CustomRulesTab extends SidePanelTab {
  protected readonly tabId = 'custom' as const;

  row(name: string): Locator {
    return this.page.getByTestId(TID.sidepanel.custom.row(name));
  }

  async addRule(rule: CustomRuleInput): Promise<void> {
    const c = TID.sidepanel.custom;
    await this.open();
    await this.page.getByTestId(c.nameInput).fill(rule.name);
    await this.page.getByTestId(c.typeSelect).selectOption(rule.type);
    await this.page.getByTestId(c.matchesInput).fill(rule.matches);
    await this.page.getByTestId(c.codeInput).fill(rule.code);
    await this.page.getByTestId(c.saveBtn).click();
    await expect(this.row(rule.name)).toBeVisible();
  }

  async toggleRule(name: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.custom.toggle(name)).click();
  }
}
