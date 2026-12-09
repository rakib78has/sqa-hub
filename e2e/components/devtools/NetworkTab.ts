import type { Download } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

export class NetworkTab extends DevToolsTab {
  protected readonly tabId = 'network' as const;

  async exportHar(): Promise<Download> {
    const download = this.page.waitForEvent('download');
    await this.page.getByTestId(TID.devtools.exportHarBtn).click();
    return download;
  }
}
