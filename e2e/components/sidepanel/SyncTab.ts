import { TID } from '@app/shared/testids';
import { readClipboard } from '@e2e/utils/clipboard';
import { SidePanelTab } from './SidePanelTab';

export class SyncTab extends SidePanelTab {
  protected readonly tabId = 'sync' as const;

  /** Clicks "copy" and returns the exported JSON from the clipboard. */
  async exportViaClipboard(): Promise<string> {
    await this.open();
    await this.page.getByTestId(TID.sidepanel.sync.exportCopyBtn).click();
    return readClipboard(this.page);
  }

  async importJson(rawJson: string): Promise<void> {
    await this.open();
    await this.page.getByTestId(TID.sidepanel.sync.importTextarea).fill(rawJson);
    await this.page.getByTestId(TID.sidepanel.sync.importApplyBtn).click();
  }
}
