import { expect } from '@playwright/test';
import { BaseExtensionPage } from './BaseExtensionPage';

export class DevToolsPanelPage extends BaseExtensionPage {
  async open(): Promise<void> {
    await this.openExtensionRoute('src/pages/devtools/panel.html');
  }

  async switchSubTab(
    tab:
      | 'network'
      | 'mocks'
      | 'replay'
      | 'storage'
      | 'realtime'
      | 'contracts'
      | 'chaos'
      | 'security-fuzz'
      | 'ws-mock'
      | 'error-triage'
      | 'console'
  ): Promise<void> {
    await this.page.getByTestId(`dt-tab-${tab}`).click();
  }

  async addApiMock(rule: {
    name: string;
    method: 'ALL' | 'GET' | 'POST';
    urlPattern: string;
    statusCode: number;
    delayMs: number;
    body: string;
  }): Promise<void> {
    await this.switchSubTab('mocks');
    await this.page.getByTestId('mock-name-input').fill(rule.name);
    await this.page.getByTestId('mock-method-select').selectOption(rule.method);
    await this.page.getByTestId('mock-url-input').fill(rule.urlPattern);
    await this.page.getByTestId('mock-status-input').fill(String(rule.statusCode));
    await this.page.getByTestId('mock-delay-input').fill(String(rule.delayMs));
    await this.page.getByTestId('mock-body-input').fill(rule.body);
    await this.page.getByTestId('mock-save-btn').click();
    await expect(this.page.getByTestId(`mock-row-${rule.name}`)).toBeVisible();
  }

  async toggleMock(name: string): Promise<void> {
    await this.switchSubTab('mocks');
    const toggle = this.page.getByTestId(`mock-toggle-${name}`);
    const before = (await toggle.getAttribute('aria-checked')) ?? 'false';
    await toggle.click();
    await expect(toggle).not.toHaveAttribute('aria-checked', before);
  }

  async replayRequest(method: string, url: string): Promise<void> {
    await this.switchSubTab('replay');
    await this.page.getByTestId('replay-method-select').selectOption(method);
    await this.page.getByTestId('replay-url-input').fill(url);
    await this.page.getByTestId('replay-send-btn').click();
    await expect(this.page.getByTestId('replay-status-badge')).toBeVisible();
  }

  async decodeJwt(token: string): Promise<string> {
    await this.switchSubTab('storage');
    await this.page.getByTestId('jwt-input').fill(token);
    const out = this.page.getByTestId('jwt-decoded-output');
    await expect(out).toBeVisible();
    return (await out.textContent()) ?? '';
  }
}
