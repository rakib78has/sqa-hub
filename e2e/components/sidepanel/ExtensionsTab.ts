import { expect, type Locator } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export class ExtensionsTab extends SidePanelTab {
  protected readonly tabId = 'extensions' as const;

  toggle(extensionName: string): Locator {
    return this.page.getByTestId(TID.extensions.toggle(extensionName));
  }

  async toggleExtension(extensionName: string): Promise<void> {
    await this.open();
    const toggle = this.toggle(extensionName);
    await expect(toggle).toBeVisible();
    await toggle.click();
  }
}
