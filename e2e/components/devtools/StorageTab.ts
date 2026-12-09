import { expect } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

export class StorageTab extends DevToolsTab {
  protected readonly tabId = 'storage' as const;

  /** Pastes a JWT and returns the decoded panel text. */
  async decodeJwt(token: string): Promise<string> {
    await this.open();
    await this.page.getByTestId(TID.devtools.storage.jwtInput).fill(token);
    const out = this.page.getByTestId(TID.devtools.storage.jwtDecodedOutput);
    await expect(out).toBeVisible();
    return (await out.textContent()) ?? '';
  }
}
