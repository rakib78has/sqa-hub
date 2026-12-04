import { expect, type Locator, type Page } from '@playwright/test';

export class ModuleToggleList {
  constructor(private readonly page: Page) {}

  async search(query: string): Promise<void> {
    await this.page.getByTestId('module-search-input').fill(query);
  }

  getToggle(moduleId: string): Locator {
    return this.page.getByTestId(`module-toggle-${moduleId}`);
  }

  async setModule(moduleId: string, desired: boolean): Promise<void> {
    const toggle = this.getToggle(moduleId);
    await expect(toggle).toBeVisible();
    const current = (await toggle.getAttribute('aria-checked')) === 'true';
    if (current !== desired) {
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-checked', String(desired));
    }
  }

  async applyPreset(presetId: 'api-mode' | 'ui-mode' | 'automation-mode' | 'off'): Promise<void> {
    await this.page.getByTestId(`preset-btn-${presetId}`).click();
  }
}
