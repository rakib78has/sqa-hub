import { expect } from '@playwright/test';
import { BaseExtensionPage } from './BaseExtensionPage';
import { ModuleToggleList } from '../components/ModuleToggleList';

export class SidePanelPage extends BaseExtensionPage {
  readonly toggles = new ModuleToggleList(this.page);

  async open(): Promise<void> {
    await this.openExtensionRoute('src/pages/sidepanel/sidepanel.html');
  }

  async switchTab(
    tab:
      | 'tools'
      | 'env'
      | 'visual-auto'
      | 'security-qa'
      | 'phase3-qa'
      | 'phase4-data-auto'
      | 'phase4-layout-toolbox'
      | 'phase5-qa'
      | 'integrations'
      | 'modules'
      | 'custom'
      | 'extensions'
      | 'sync'
  ): Promise<void> {
    await this.page.getByTestId(`sidepanel-tab-${tab}`).click();
  }

  async runAutofill(mode: 'valid' | 'bd' | 'edge'): Promise<void> {
    await this.switchTab('tools');
    await this.page.getByTestId(`autofill-${mode}-btn`).click();
  }

  async runPageAudit(): Promise<void> {
    await this.switchTab('tools');
    await this.page.getByTestId('run-page-audit-btn').click();
    await expect(this.page.getByTestId('audit-results-box')).toBeVisible();
  }

  async addCustomRule(rule: {
    name: string;
    type: 'css' | 'js';
    matches: string;
    code: string;
  }): Promise<void> {
    await this.switchTab('custom');
    await this.page.getByTestId('custom-rule-name-input').fill(rule.name);
    await this.page.getByTestId('custom-rule-type-select').selectOption(rule.type);
    await this.page.getByTestId('custom-rule-matches-input').fill(rule.matches);
    await this.page.getByTestId('custom-rule-code-input').fill(rule.code);
    await this.page.getByTestId('custom-rule-save-btn').click();
    await expect(this.page.getByTestId(`custom-rule-row-${rule.name}`)).toBeVisible();
  }

  async toggleCustomRule(name: string): Promise<void> {
    await this.page.getByTestId(`custom-rule-toggle-${name}`).click();
  }

  async exportConfigViaClipboard(): Promise<string> {
    await this.switchTab('sync');
    await this.page.getByTestId('export-copy-btn').click();
    return this.page.evaluate(() => navigator.clipboard.readText());
  }

  async importConfigJson(rawJson: string): Promise<void> {
    await this.switchTab('sync');
    await this.page.getByTestId('import-json-textarea').fill(rawJson);
    await this.page.getByTestId('import-apply-btn').click();
  }

  async toggleExternalExtension(name: string): Promise<void> {
    await this.switchTab('extensions');
    const toggle = this.page.getByTestId(`ext-toggle-${name}`);
    await expect(toggle).toBeVisible();
    await toggle.click();
  }
}
