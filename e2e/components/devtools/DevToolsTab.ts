import type { Locator, Page } from '@playwright/test';
import { TID, type DevToolsSubTab } from '@app/shared/testids';

/** Base for one DevTools panel sub-tab. */
export abstract class DevToolsTab {
  protected abstract readonly tabId: DevToolsSubTab;

  constructor(protected readonly page: Page) {}

  get tabButton(): Locator {
    return this.page.getByTestId(TID.devtools.tab(this.tabId));
  }

  async open(): Promise<void> {
    await this.tabButton.click();
  }

  /** DevTools module switch (`dt-toggle-<id>`). */
  async toggleModule(id: string): Promise<void> {
    await this.page.getByTestId(TID.devtools.moduleToggle(id)).click();
  }
}
