import { expect, type Locator, type Page } from '@playwright/test';
import { TID } from '@app/shared/testids';

export type PresetId = 'api-mode' | 'ui-mode' | 'automation-mode' | 'off';

/** Module list with search, per-module switch and preset buttons (popup + sidepanel "modules" tab). */
export class ModuleToggleList {
  readonly searchInput: Locator;

  constructor(private readonly page: Page) {
    this.searchInput = page.getByTestId(TID.modules.searchInput);
  }

  toggle(moduleId: string): Locator {
    return this.page.getByTestId(TID.modules.toggle(moduleId));
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query);
  }

  async setModule(moduleId: string, desired: boolean): Promise<void> {
    const toggle = this.toggle(moduleId);
    await expect(toggle).toBeVisible();
    const current = (await toggle.getAttribute('aria-checked')) === 'true';
    if (current !== desired) {
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-checked', String(desired));
    }
  }

  /** Sidepanel only: limits a module to the site the panel targets ("Scope: Domain (host)"). */
  async limitToCurrentSite(moduleId: string): Promise<void> {
    const scope = this.page.getByTestId(TID.modules.scope(moduleId));
    await expect(scope).toBeVisible();
    if (!(await scope.textContent())?.includes('Domain')) {
      await scope.click();
    }
    await expect(scope).toContainText('Domain');
  }

  async applyPreset(presetId: PresetId): Promise<void> {
    await this.page.getByTestId(TID.modules.preset(presetId)).click();
  }

  async expectModuleOn(moduleId: string, on = true): Promise<void> {
    await expect(this.toggle(moduleId)).toHaveAttribute('aria-checked', String(on));
  }
}
