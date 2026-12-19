import { expect, type Locator, type Page } from '@playwright/test';
import { TID, type SideTab } from '@app/shared/testids';

/** Base for one sidepanel tab: knows its tab button and the shared `sp-toggle-*` module switches. */
export abstract class SidePanelTab {
  protected abstract readonly tabId: SideTab;

  constructor(protected readonly page: Page) {}

  get tabButton(): Locator {
    return this.page.getByTestId(TID.sidepanel.tab(this.tabId));
  }

  async open(): Promise<void> {
    await this.tabButton.click();
  }

  /** Quick module switch rendered inside sidepanel (`sp-toggle-<moduleId>`). */
  moduleToggle(moduleId: string): Locator {
    return this.page.getByTestId(TID.sidepanel.moduleToggle(moduleId));
  }

  async toggleModule(moduleId: string): Promise<void> {
    await this.moduleToggle(moduleId).click();
  }

  /** Sets a quick module switch to on/off, whatever it was. */
  async setModule(moduleId: string, desired: boolean): Promise<void> {
    const toggle = this.moduleToggle(moduleId);
    await expect(toggle).toBeVisible();
    if ((await toggle.getAttribute('aria-checked')) !== String(desired)) {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute('aria-checked', String(desired));
  }
}
